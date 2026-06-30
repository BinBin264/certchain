// ============================================================================
// CERT_REGISTRY — Entry point của smart contract
// ----------------------------------------------------------------------------
// File này khai báo 4 instruction (API) mà client (BE/FE) có thể gọi.
// Mỗi instruction chỉ là wrapper mỏng, gọi xuống handler trong instructions/.
// ============================================================================

use anchor_lang::prelude::*;

// Khai báo các module con của program
pub mod constants;     // hằng số (seed PDA, max length)
pub mod errors;        // các mã lỗi custom (Unauthorized, AlreadyExists, ...)
pub mod instructions;  // 4 file logic xử lý: initialize / issue / revoke / update
pub mod state;         // 2 struct dữ liệu on-chain: IssuerConfig, CertificateRecord

use instructions::*;

// Program ID — địa chỉ duy nhất của smart contract trên Solana.
// Khi deploy lên devnet/mainnet, phải sinh keypair mới và update giá trị này.
declare_id!("9rxjfThnqgj1hy74ZxjG3eyJv3npoYv7dbz283wzAKqf");

#[program]
pub mod cert_registry {
    use super::*;

    // [1] Đăng ký 1 tổ chức cấp chứng chỉ mới (chạy 1 lần cho mỗi org).
    //     Tạo IssuerConfig PDA gắn với ví của org.
    pub fn initialize_issuer(
        ctx: Context<InitializeIssuer>,
        issuer_name: String,
        issuer_code: String,
    ) -> Result<()> {
        instructions::initialize_issuer::initialize_issuer_handler(ctx, issuer_name, issuer_code)
    }

    // [2] Phát hành 1 chứng chỉ mới — đẩy hash + metadata lên blockchain.
    //     Đây là instruction chính, tạo CertificateRecord PDA mới.
    pub fn issue_certificate(
        ctx: Context<IssueCertificate>,
        certificate_id: String,
        certificate_hash: String,
        metadata_uri: String,
        candidate_ref: String,
        issued_at: i64,
    ) -> Result<()> {
        instructions::issue_certificate::issue_certificate_handler(
            ctx,
            certificate_id,
            certificate_hash,
            metadata_uri,
            candidate_ref,
            issued_at,
        )
    }

    // [3] Thu hồi chứng chỉ — set revoked = true (chỉ 1 chiều, không undo được).
    pub fn revoke_certificate(
        ctx: Context<RevokeCertificate>,
        revoked_at: i64,
        revoke_reason: String,
    ) -> Result<()> {
        instructions::revoke_certificate::revoke_certificate_handler(ctx, revoked_at, revoke_reason)
    }

    // [4] Đổi metadata_uri — dùng khi đổi domain / chuyển storage off-chain.
    //     Hash on-chain vẫn không đổi → vẫn verify được nội dung gốc.
    pub fn update_metadata_uri(
        ctx: Context<UpdateMetadataUri>,
        metadata_uri: String,
    ) -> Result<()> {
        instructions::update_metadata_uri::update_metadata_uri_handler(ctx, metadata_uri)
    }
}
