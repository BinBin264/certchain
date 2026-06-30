// ============================================================================
// CERTIFICATE_RECORD — Account đại diện cho 1 chứng chỉ trên blockchain
// ----------------------------------------------------------------------------
// PDA seed: ["certificate", issuer_config_pubkey, certificate_id]
// → Mỗi org không phát hành trùng certificate_id (đảm bảo unique trong scope).
// → Tạo bởi issue_certificate, sau đó có thể update qua revoke / update_uri.
// ============================================================================

use anchor_lang::prelude::*;

use crate::constants::{
    MAX_CANDIDATE_REF_LENGTH, MAX_CERTIFICATE_HASH_LENGTH, MAX_CERTIFICATE_ID_LENGTH,
    MAX_METADATA_URI_LENGTH, MAX_REVOKE_REASON_LENGTH,
};

#[account]
pub struct CertificateRecord {
    // Tham chiếu tới IssuerConfig đã phát hành cert này (không phải ví user).
    pub issuer: Pubkey,

    // --- Các field SET 1 LẦN, không bao giờ đổi (vĩnh viễn on-chain) -------
    pub certificate_id: String,    // ID chứng chỉ, vd "CC-2026-0001"
    pub certificate_hash: String,  // SHA-256 nội dung → bảo vệ chống thay đổi
    pub candidate_ref: String,     // mã học viên / người được cấp
    pub issued_at: i64,            // timestamp ngày cấp

    // --- Field có thể UPDATE qua update_metadata_uri -----------------------
    pub metadata_uri: String,      // link tới chi tiết off-chain (PDF, JSON)

    // --- Field có thể UPDATE 1 chiều qua revoke_certificate ----------------
    pub revoked: bool,                     // false → true (không undo)
    pub revoked_at: Option<i64>,           // None → Some(timestamp)
    pub revoke_reason: Option<String>,     // None → Some(lý do)

    pub bump: u8,                  // bump seed của PDA
}

impl CertificateRecord {
    // Tổng space của account, tính trước max-size cho mọi String.
    //   8                              = discriminator
    //   32                             = Pubkey issuer
    //   4 + MAX_CERTIFICATE_ID_LEN     = certificate_id
    //   4 + MAX_CERTIFICATE_HASH_LEN   = certificate_hash
    //   4 + MAX_METADATA_URI_LEN       = metadata_uri
    //   4 + MAX_CANDIDATE_REF_LEN      = candidate_ref
    //   8                              = i64 issued_at
    //   1                              = bool revoked
    //   1 + 8                          = Option<i64>  (1 byte tag + 8 byte data)
    //   1 + 4 + MAX_REVOKE_REASON_LEN  = Option<String>
    //   1                              = u8 bump
    pub const INIT_SPACE: usize = 8
        + 32
        + 4
        + MAX_CERTIFICATE_ID_LENGTH
        + 4
        + MAX_CERTIFICATE_HASH_LENGTH
        + 4
        + MAX_METADATA_URI_LENGTH
        + 4
        + MAX_CANDIDATE_REF_LENGTH
        + 8
        + 1
        + 1
        + 8
        + 1
        + 4
        + MAX_REVOKE_REASON_LENGTH
        + 1;
}
