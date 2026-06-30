/**
 * Query key tập trung để tránh viết sai key ở nhiều nơi.
 */
export const certificateQueryKeys = {
  all: ["certificates"] as const,
  list: () => [...certificateQueryKeys.all, "list"] as const,
  detail: (id: string) => [...certificateQueryKeys.all, "detail", id] as const,
  verify: (input: { certificateId?: string; hash?: string }) =>
    [...certificateQueryKeys.all, "verify", input.certificateId ?? "", input.hash ?? ""] as const,
}
