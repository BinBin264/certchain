// ============================================================================
// CONSTANTS — Hằng số dùng chung cho toàn smart contract
// ----------------------------------------------------------------------------
// Gồm 2 nhóm:
//   1) Seed dùng để derive địa chỉ PDA (Program Derived Address)
//   2) Giới hạn độ dài các trường String (cần biết trước để tính space account)
// ============================================================================

// --- Seed cho PDA ---------------------------------------------------------
// PDA = địa chỉ account được derive từ seed + program_id, không có private key.
// Mỗi loại account dùng 1 seed prefix riêng để tránh collision.

pub const ISSUER_CONFIG_SEED: &[u8] = b"issuer_config";  // PDA của tổ chức
pub const CERTIFICATE_SEED: &[u8] = b"certificate";       // PDA của chứng chỉ

// --- Giới hạn độ dài String ----------------------------------------------
// On-chain phải khai báo TRƯỚC kích thước account → cần biết max length.
// Vượt quá sẽ bị reject ngay tại require!() trong handler.

// certificate_id dùng làm seed PDA → bị giới hạn cứng 32 bytes của Solana.
pub const MAX_CERTIFICATE_ID_LENGTH: usize = 32;

pub const MAX_CERTIFICATE_HASH_LENGTH: usize = 64;   // SHA-256 hex = 64 ký tự
pub const MAX_METADATA_URI_LENGTH: usize = 256;      // đủ chứa URL dài
pub const MAX_CANDIDATE_REF_LENGTH: usize = 64;      // mã học viên
pub const MAX_REVOKE_REASON_LENGTH: usize = 200;     // lý do thu hồi
pub const MAX_ISSUER_NAME_LENGTH: usize = 100;       // tên tổ chức
pub const MAX_ISSUER_CODE_LENGTH: usize = 32;        // mã viết tắt tổ chức
