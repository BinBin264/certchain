// ============================================================================
// REVOKE_CERTIFICATE — Thu hồi 1 chứng chỉ đã phát hành
// ----------------------------------------------------------------------------
// KHÔNG xóa account, chỉ flip `revoked: false → true` (1 chiều, không undo).
// Cert đã revoke vẫn còn on-chain để ai verify cũng thấy "đã thu hồi".
//
// Khi nào gọi: org phát hiện gian lận, học viên gian lận thi, hết hạn, ...
// Ai gọi: chỉ ví authority của chính org đã phát hành cert đó.
// ============================================================================

use anchor_lang::prelude::*;

use crate::constants::{CERTIFICATE_SEED, ISSUER_CONFIG_SEED, MAX_REVOKE_REASON_LENGTH};
use crate::errors::CertRegistryError;
use crate::state::{CertificateRecord, IssuerConfig};

#[derive(Accounts)]
pub struct RevokeCertificate<'info> {
    // Issuer config — verify ví sign tx là authority hợp lệ
    #[account(
        seeds = [ISSUER_CONFIG_SEED, issuer_config.authority.as_ref()],
        bump = issuer_config.bump,
        has_one = authority @ CertRegistryError::Unauthorized
    )]
    pub issuer_config: Account<'info, IssuerConfig>,

    // Certificate cần revoke — mut vì sẽ update field revoked.
    // Verify PDA seed gồm certificate_id của chính account đó → tránh
    // truyền nhầm cert của org khác.
    #[account(
        mut,
        seeds = [
            CERTIFICATE_SEED,
            issuer_config.key().as_ref(),
            certificate_record.certificate_id.as_bytes()
        ],
        bump = certificate_record.bump
    )]
    pub certificate_record: Account<'info, CertificateRecord>,

    // Không cần mut vì không trừ tiền (chỉ update data, không tạo account mới)
    pub authority: Signer<'info>,
}

pub fn revoke_certificate_handler(
    ctx: Context<RevokeCertificate>,
    revoked_at: i64,
    revoke_reason: String,
) -> Result<()> {
    // Validate input cơ bản
    require!(revoked_at > 0, CertRegistryError::InvalidInput);
    require!(
        !revoke_reason.trim().is_empty(),
        CertRegistryError::InvalidInput
    );
    require!(
        revoke_reason.len() <= MAX_REVOKE_REASON_LENGTH,
        CertRegistryError::RevokeReasonTooLong
    );

    let certificate_record = &mut ctx.accounts.certificate_record;

    // Đảm bảo CHƯA bị revoke trước đó (chống gọi 2 lần liên tiếp)
    require!(
        !certificate_record.revoked,
        CertRegistryError::CertificateAlreadyRevoked
    );

    // Flip state: false → true (vĩnh viễn không quay lại false được vì
    // require!() ở trên sẽ chặn lần gọi tiếp theo)
    certificate_record.revoked = true;
    certificate_record.revoked_at = Some(revoked_at);
    certificate_record.revoke_reason = Some(revoke_reason);

    Ok(())
}
