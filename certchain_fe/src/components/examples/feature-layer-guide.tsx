import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

/**
 * Component mẫu để giải thích trách nhiệm từng layer.
 *
 * Bạn có thể import component này vào bất kỳ page nào để đọc nhanh guideline.
 */
export function FeatureLayerGuide() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Feature Layer Guide</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        <p>
          <strong>types:</strong> định nghĩa shape dữ liệu request/response.
        </p>
        <p>
          <strong>lib/api:</strong> chỉ gọi API hoặc mock data, không viết JSX.
        </p>
        <p>
          <strong>hooks/query:</strong> dùng cho read data + cache react-query.
        </p>
        <p>
          <strong>hooks/mutation:</strong> dùng cho create/update/delete + invalidate cache.
        </p>
        <p>
          <strong>components:</strong> chỉ nhận props và render UI, không chứa business call phức tạp.
        </p>
      </CardContent>
    </Card>
  )
}
