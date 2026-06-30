/**
 * [components] là tầng hiển thị (presentation layer).
 *
 * Quy ước:
 * - Nhận dữ liệu qua props.
 * - Hạn chế call API trực tiếp trong component UI thuần.
 * - Component lớn thì tách thành nhiều component nhỏ.
 */
export const COMPONENT_LAYER_PURPOSE = {
  folder: "src/components",
  rule: "UI clean, dễ tái dùng, ít business logic.",
} as const
