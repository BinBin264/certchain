// ============================================================================
// UPDATE_METADATA_URI — Đổi link metadata off-chain của 1 chứng chỉ
// ----------------------------------------------------------------------------
// Vì sao cần update? metadata_uri chỉ là LINK trỏ tới nội dung off-chain
// (vd https://certchain.app/cert/CC-2026-0001.json). Khi:
//   - đổi domain (.app → .io)
//   - chuyển storage (S3 → IPFS)
//   - file cũ mất, restore link mới
// → cần update URI để cert vẫn truy cập được.
//
// AN TOÀN: certificate_hash KHÔNG đổi → người verify check hash của nội dung
// tải về với hash on-chain → nếu org đổi cả nội dung thì hash sẽ lệch → fail.
// ============================================================================

use anchor_lang::prelude::*;

use crate::constants::{CERTIFICATE_SEED, ISSUER_CONFIG_SEED, MAX_METADATA_URI_LENGTH};
use crate::errors::CertRegistryError;
use crate::state::{CertificateRecord, IssuerConfig};

#[derive(Accounts)]
pub struct UpdateMetadataUri<'info> {
    // Verify ví sign là authority hợp lệ của issuer
    #[account(
        seeds = [ISSUER_CONFIG_SEED, issuer_config.authority.as_ref()],
        bump = issuer_config.bump,
        has_one = authority @ CertRegistryError::Unauthorized
    )]
    pub issuer_config: Account<'info, IssuerConfig>,

    // Certificate cần update — mut vì sẽ ghi field metadata_uri mới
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

    pub authority: Signer<'info>,
}

pub fn update_metadata_uri_handler(
    ctx: Context<UpdateMetadataUri>,
    metadata_uri: String,
) -> Result<()> {
    // Validate URI mới
    require!(
        !metadata_uri.trim().is_empty(),
        CertRegistryError::InvalidInput
    );
    require!(
        metadata_uri.len() <= MAX_METADATA_URI_LENGTH,
        CertRegistryError::MetadataTooLong
    );

    // Ghi đè metadata_uri (các field khác như hash, issued_at, ... không đổi)
    ctx.accounts.certificate_record.metadata_uri = metadata_uri;

    Ok(())
}
