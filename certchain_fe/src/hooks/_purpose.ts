/**
 * [hooks] là lớp trung gian giữa UI và data layer.
 *
 * Gợi ý tổ chức:
 * - `hooks/query`: dành cho đọc dữ liệu (GET).
 * - `hooks/mutation`: dành cho ghi dữ liệu (POST/PUT/PATCH/DELETE).
 *
 * Nhờ tách hooks:
 * - Page/component gọn hơn.
 * - Business data-flow rõ ràng.
 * - Dễ tái sử dụng cùng 1 logic ở nhiều màn hình.
 */
export const HOOK_LAYER_PURPOSE = {
  folder: "src/hooks",
  queryFolder: "src/hooks/query",
  mutationFolder: "src/hooks/mutation",
} as const

