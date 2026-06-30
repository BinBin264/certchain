/**
 * [types] chịu trách nhiệm mô tả shape dữ liệu trong FE.
 *
 * Tại sao cần:
 * - Tránh gọi API sai field/sai kiểu.
 * - Dễ refactor vì đổi 1 type sẽ hiện lỗi ở đúng nơi dùng.
 * - Dùng chung cho lib/api, hooks và components.
 *
 * Cách dùng nhanh:
 * 1) Tạo interface request/response ở đây.
 * 2) Import type đó vào `lib/api/*`.
 * 3) Hook query/mutation và component dùng lại cùng type.
 */
export const TYPES_LAYER_PURPOSE = {
  folder: "src/types",
  rule: "Chỉ chứa type/interface/schema, không viết UI hay call API.",
} as const

