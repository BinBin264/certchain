/**
 * [hooks/query] là nơi bọc useQuery cho từng nghiệp vụ.
 *
 * Vì sao cần:
 * - Page/component không cần biết query key hay API function cụ thể.
 * - Dễ tái sử dụng cùng 1 query ở nhiều màn hình.
 * - Dễ quản lý cache/react-query behavior.
 */
export const QUERY_LAYER_PURPOSE = {
  folder: "src/hooks/query",
  rule: "Mỗi hook query chỉ làm 1 việc: list/detail/verify...",
} as const
