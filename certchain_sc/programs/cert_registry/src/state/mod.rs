// Module gom các struct dữ liệu on-chain.
// Re-export tất cả để các file khác chỉ cần `use crate::state::...`

pub mod certificate_record;
pub mod issuer_config;

pub use certificate_record::*;
pub use issuer_config::*;
