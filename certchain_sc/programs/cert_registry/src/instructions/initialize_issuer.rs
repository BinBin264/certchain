// ============================================================================
// INITIALIZE_ISSUER — Đăng ký 1 tổ chức cấp chứng chỉ mới lên blockchain
// ----------------------------------------------------------------------------
// Khi nào gọi: chạy 1 LẦN DUY NHẤT cho mỗi org, ngay khi org onboard.
// Tác dụng: tạo IssuerConfig PDA gắn với ví của org → từ giờ ví này được
//           phép gọi issue/revoke/update cho cert thuộc org.
// Ai gọi: ví của chính org (signer = payer = authority).
// ============================================================================

use anchor_lang::prelude::*;

use crate::constants::{ISSUER_CONFIG_SEED, MAX_ISSUER_CODE_LENGTH, MAX_ISSUER_NAME_LENGTH};
use crate::errors::CertRegistryError;
use crate::state::IssuerConfig;

// Khai báo các account cần truyền vào instruction này.
#[derive(Accounts)]
#[instruction(issuer_name: String, issuer_code: String)]
pub struct InitializeIssuer<'info> {
    // Account IssuerConfig sẽ được TẠO MỚI bởi instruction này.
    //   init     → Anchor tự gọi system_program để cấp account
    //   payer    → ví của authority trả tiền rent
    //   space    → kích thước cố định lấy từ IssuerConfig::INIT_SPACE
    //   seeds    → ["issuer_config", authority_pubkey] đảm bảo unique theo ví
    //   bump     → Anchor tự tìm bump phù hợp và truyền vào ctx.bumps
    #[account(
        init,
        payer = authority,
        space = IssuerConfig::INIT_SPACE,
        seeds = [ISSUER_CONFIG_SEED, authority.key().as_ref()],
        bump
    )]
    pub issuer_config: Account<'info, IssuerConfig>,

    // Ví của tổ chức — phải sign tx + trả phí. mut vì balance bị trừ rent.
    #[account(mut)]
    pub authority: Signer<'info>,

    // System Program của Solana — bắt buộc khi tạo account mới.
    pub system_program: Program<'info, System>,
}

pub fn initialize_issuer_handler(
    ctx: Context<InitializeIssuer>,
    issuer_name: String,
    issuer_code: String,
) -> Result<()> {
    // --- Validate input ---------------------------------------------------
    // require!() = nếu sai thì abort tx và trả về mã lỗi tương ứng.
    require!(
        !issuer_name.trim().is_empty(),
        CertRegistryError::InvalidInput
    );
    require!(
        !issuer_code.trim().is_empty(),
        CertRegistryError::InvalidInput
    );
    require!(
        issuer_name.len() <= MAX_ISSUER_NAME_LENGTH,
        CertRegistryError::IssuerNameTooLong
    );
    require!(
        issuer_code.len() <= MAX_ISSUER_CODE_LENGTH,
        CertRegistryError::IssuerCodeTooLong
    );

    // --- Ghi data lên account vừa tạo ------------------------------------
    let issuer_config = &mut ctx.accounts.issuer_config;
    issuer_config.authority = ctx.accounts.authority.key();   // gắn ví owner
    issuer_config.issuer_name = issuer_name;
    issuer_config.issuer_code = issuer_code;
    issuer_config.created_at = Clock::get()?.unix_timestamp;  // lấy giờ on-chain
    issuer_config.bump = ctx.bumps.issuer_config;             // lưu bump để dùng sau

    Ok(())
}
