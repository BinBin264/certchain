// ============================================================================
// ERRORS — Các mã lỗi custom mà smart contract có thể trả về
// ----------------------------------------------------------------------------
// Khi require!() trong handler fail, một trong các lỗi này sẽ được trả về.
// BE/FE bắt được lỗi qua errorCode → hiển thị message phù hợp cho user.
// ============================================================================

use anchor_lang::prelude::*;

#[error_code]
pub enum CertRegistryError {
    // Lỗi phân quyền: ví sign tx không phải authority của issuer
    #[msg("Caller is not authorized to perform this action.")]
    Unauthorized,

    // Lỗi nghiệp vụ: cố phát hành cert có ID đã tồn tại
    #[msg("Certificate already exists.")]
    CertificateAlreadyExists,

    // Lỗi nghiệp vụ: cố thu hồi cert đã bị thu hồi rồi
    #[msg("Certificate is already revoked.")]
    CertificateAlreadyRevoked,

    // Input rỗng hoặc không hợp lệ (vd issued_at <= 0)
    #[msg("Invalid input.")]
    InvalidInput,

    // Các lỗi vượt giới hạn độ dài (xem constants.rs)
    #[msg("Metadata URI is too long.")]
    MetadataTooLong,
    #[msg("Certificate hash is too long.")]
    HashTooLong,
    #[msg("Certificate ID is too long.")]
    CertificateIdTooLong,
    #[msg("Candidate reference is too long.")]
    CandidateRefTooLong,
    #[msg("Revoke reason is too long.")]
    RevokeReasonTooLong,
    #[msg("Issuer name is too long.")]
    IssuerNameTooLong,
    #[msg("Issuer code is too long.")]
    IssuerCodeTooLong,
}
