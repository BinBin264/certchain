/**
 * [lib/api] chứa hàm gọi API hoặc mock data.
 *
 * Quy ước:
 * - Không viết JSX/UI trong folder này.
 * - Hàm ở đây nhận payload type từ `src/types`.
 * - Hook query/mutation sẽ gọi lại các hàm ở đây.
 *
 * Lợi ích:
 * - Chuyển mock -> BE thật rất nhanh.
 * - Tránh duplicate call API ở nhiều component.
 */
export const API_LAYER_PURPOSE = {
  folder: "src/lib/api",
  rule: "Mỗi domain nên có 1 file riêng: certificates.ts, auth.ts, verify.ts...",
} as const

