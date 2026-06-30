// ============================================================================
// ISSUER_CONFIG — Account đại diện cho 1 tổ chức cấp chứng chỉ
// ----------------------------------------------------------------------------
// PDA seed: ["issuer_config", authority_pubkey]
// → Mỗi ví Solana chỉ tạo được DUY NHẤT 1 IssuerConfig (1-1 mapping).
// → Tạo 1 lần khi org onboard, không xóa, không tạo lại.
// ============================================================================

use anchor_lang::prelude::*;

use crate::constants::{MAX_ISSUER_CODE_LENGTH, MAX_ISSUER_NAME_LENGTH};

#[account]
pub struct IssuerConfig {
    // Ví của tổ chức — chỉ ví này mới được phát hành/thu hồi cert.
    // Dùng cho check `has_one = authority` ở các instruction sau.
    pub authority: Pubkey,

    pub issuer_name: String,   // tên tổ chức, vd "ABC Training Center"
    pub issuer_code: String,   // mã ngắn, vd "ABC-CTR"
    pub created_at: i64,       // timestamp tạo (unix seconds)
    pub bump: u8,              // bump seed của PDA, lưu lại để verify nhanh
}

impl IssuerConfig {
    // Tổng số byte cần cấp khi tạo account.
    // Solana yêu cầu khai báo TRƯỚC để tính rent đúng.
    //   8                       = discriminator (Anchor tự thêm)
    //   32                      = Pubkey
    //   4 + MAX_ISSUER_NAME_LEN = String (4 byte length prefix + bytes)
    //   4 + MAX_ISSUER_CODE_LEN = String
    //   8                       = i64 created_at
    //   1                       = u8 bump
    pub const INIT_SPACE: usize =
        8 + 32 + 4 + MAX_ISSUER_NAME_LENGTH + 4 + MAX_ISSUER_CODE_LENGTH + 8 + 1;
}
