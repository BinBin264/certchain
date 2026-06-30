/**
 * [hooks/mutation] là nơi bọc useMutation cho action create/update/delete.
 *
 * Vì sao cần:
 * - Gom logic invalidate cache vào 1 chỗ.
 * - Page chỉ gọi `mutate(...)`, code sạch hơn.
 * - Dễ thêm toast/logging/retry sau này.
 */
export const MUTATION_LAYER_PURPOSE = {
  folder: "src/hooks/mutation",
  rule: "Mutation xong phải xử lý cache (invalidate/setQueryData).",
} as const
