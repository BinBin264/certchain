// ============================================================================
// ISSUE_CERTIFICATE — Phát hành 1 chứng chỉ mới lên blockchain
// ----------------------------------------------------------------------------
// Đây là instruction QUAN TRỌNG NHẤT — đẩy hash + metadata cert lên on-chain.
// Tạo CertificateRecord PDA mới, không thể tạo trùng cert_id cho 1 issuer.
//
// Khác biệt với pattern Anchor thường:
//   Code KHÔNG dùng `init` của Anchor mà tự tạo account thủ công bằng
//   invoke_signed. Lý do: nếu dùng `init`, Anchor báo lỗi sinh sẵn
//   "account already in use" khi cert_id trùng — không thân thiện.
//   Cách thủ công cho phép trả lỗi rõ ràng `CertificateAlreadyExists`.
// ============================================================================

use anchor_lang::prelude::*;
use anchor_lang::solana_program::{program::invoke_signed, system_instruction};

use crate::constants::{
    CERTIFICATE_SEED, ISSUER_CONFIG_SEED, MAX_CANDIDATE_REF_LENGTH, MAX_CERTIFICATE_HASH_LENGTH,
    MAX_CERTIFICATE_ID_LENGTH, MAX_METADATA_URI_LENGTH,
};
use crate::errors::CertRegistryError;
use crate::state::{CertificateRecord, IssuerConfig};

#[derive(Accounts)]
pub struct IssueCertificate<'info> {
    // IssuerConfig (đã tồn tại, không tạo mới).
    //   seeds + bump   → verify đúng PDA của issuer_config.authority
    //   has_one        → CHECT QUAN TRỌNG: ví sign tx phải == authority
    //                    → ngăn ví khác giả mạo phát hành cert thay org
    #[account(
        seeds = [ISSUER_CONFIG_SEED, issuer_config.authority.as_ref()],
        bump = issuer_config.bump,
        has_one = authority @ CertRegistryError::Unauthorized
    )]
    pub issuer_config: Account<'info, IssuerConfig>,

    // CertificateRecord — sẽ được tạo thủ công trong handler.
    // UncheckedAccount vì chưa init, sẽ tự verify PDA + empty trong handler.
    #[account(mut)]
    /// CHECK: PDA, owner, và init đều validate thủ công bên dưới để có thể
    /// trả về CertificateAlreadyExists khi cố issue trùng cert_id.
    pub certificate_record: UncheckedAccount<'info>,

    // Ví của tổ chức — sign tx + trả phí rent cho account mới.
    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn issue_certificate_handler(
    ctx: Context<IssueCertificate>,
    certificate_id: String,
    certificate_hash: String,
    metadata_uri: String,
    candidate_ref: String,
    issued_at: i64,
) -> Result<()> {
    // [1] Validate tất cả input (rỗng, vượt độ dài, timestamp âm)
    validate_issue_input(
        &certificate_id,
        &certificate_hash,
        &metadata_uri,
        &candidate_ref,
        issued_at,
    )?;

    // [2] Tính địa chỉ PDA mong đợi cho cert mới
    //     Seed: ["certificate", issuer_config, certificate_id]
    let issuer_config_key = ctx.accounts.issuer_config.key();
    let (expected_pda, bump) = Pubkey::find_program_address(
        &[
            CERTIFICATE_SEED,
            issuer_config_key.as_ref(),
            certificate_id.as_bytes(),
        ],
        ctx.program_id,
    );

    // [3] Đảm bảo client truyền đúng account khớp với PDA tính được
    require_keys_eq!(
        ctx.accounts.certificate_record.key(),
        expected_pda,
        CertRegistryError::InvalidInput
    );

    // [4] CHECK CHƯA TỒN TẠI: nếu account đã có data → đã từng issue rồi
    //     → trả lỗi rõ ràng để BE/FE biết đây là duplicate
    require!(
        ctx.accounts
            .certificate_record
            .to_account_info()
            .data_is_empty(),
        CertRegistryError::CertificateAlreadyExists
    );

    // [5] Tạo account on-chain THỦ CÔNG (vì không dùng `init` của Anchor)
    let space = CertificateRecord::INIT_SPACE;
    let lamports = Rent::get()?.minimum_balance(space);  // tính rent cần đặt cọc

    // signer_seeds = chứng minh program có quyền tạo PDA này (PDA không có private key)
    let signer_seeds: &[&[u8]] = &[
        CERTIFICATE_SEED,
        issuer_config_key.as_ref(),
        certificate_id.as_bytes(),
        &[bump],
    ];

    // Tạo CPI instruction: gọi system_program::create_account
    //   from   = authority (trả tiền rent)
    //   to     = certificate_record PDA
    //   owner  = program_id (chỉ smart contract này được sửa data sau này)
    let create_account_ix = system_instruction::create_account(
        &ctx.accounts.authority.key(),
        &ctx.accounts.certificate_record.key(),
        lamports,
        space as u64,
        ctx.program_id,
    );

    // invoke_signed = gọi CPI VỚI signature của PDA (vì PDA không có key thật)
    invoke_signed(
        &create_account_ix,
        &[
            ctx.accounts.authority.to_account_info(),
            ctx.accounts.certificate_record.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
        ],
        &[signer_seeds],
    )?;

    // [6] Build object data và GHI vào account vừa tạo
    let certificate_record = CertificateRecord {
        issuer: issuer_config_key,
        certificate_id,
        certificate_hash,
        metadata_uri,
        candidate_ref,
        issued_at,
        revoked: false,        // mặc định chưa thu hồi
        revoked_at: None,
        revoke_reason: None,
        bump,
    };

    // Serialize Borsh và ghi vào memory của account
    let certificate_record_info = ctx.accounts.certificate_record.to_account_info();
    let mut account_data = certificate_record_info.try_borrow_mut_data()?;
    let mut writer = &mut account_data[..];
    certificate_record.try_serialize(&mut writer)?;

    Ok(())
}

// Helper validate input — tách riêng để handler ngắn gọn, dễ đọc.
fn validate_issue_input(
    certificate_id: &str,
    certificate_hash: &str,
    metadata_uri: &str,
    candidate_ref: &str,
    issued_at: i64,
) -> Result<()> {
    // Không cho phép field rỗng (chỉ có whitespace)
    require!(
        !certificate_id.trim().is_empty(),
        CertRegistryError::InvalidInput
    );
    require!(
        !certificate_hash.trim().is_empty(),
        CertRegistryError::InvalidInput
    );
    require!(
        !metadata_uri.trim().is_empty(),
        CertRegistryError::InvalidInput
    );
    require!(
        !candidate_ref.trim().is_empty(),
        CertRegistryError::InvalidInput
    );
    // Timestamp phải dương (chống truyền 0 hoặc số âm)
    require!(issued_at > 0, CertRegistryError::InvalidInput);

    // Check độ dài để fit vào account space đã cấp
    require!(
        certificate_id.len() <= MAX_CERTIFICATE_ID_LENGTH,
        CertRegistryError::CertificateIdTooLong
    );
    require!(
        certificate_hash.len() <= MAX_CERTIFICATE_HASH_LENGTH,
        CertRegistryError::HashTooLong
    );
    require!(
        metadata_uri.len() <= MAX_METADATA_URI_LENGTH,
        CertRegistryError::MetadataTooLong
    );
    require!(
        candidate_ref.len() <= MAX_CANDIDATE_REF_LENGTH,
        CertRegistryError::CandidateRefTooLong
    );

    Ok(())
}
