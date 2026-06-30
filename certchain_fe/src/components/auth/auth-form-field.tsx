import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface AuthFormFieldProps {
  id: string
  label: string
  type?: string
  value: string
  placeholder?: string
  autoComplete?: string
  error?: string
  onChange: (value: string) => void
}

/**
 * Reusable field cho các form auth.
 *
 * Mục đích:
 * - Đồng bộ UI field giữa login/register.
 * - Tập trung xử lý error state, focus state, label style.
 */
export function AuthFormField({
  id,
  label,
  type = "text",
  value,
  placeholder,
  autoComplete,
  error,
  onChange,
}: AuthFormFieldProps) {
  const hasError = Boolean(error)

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-slate-700">
        {label}
      </label>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-invalid={hasError}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-11 rounded-xl border-slate-200 bg-white text-slate-900 placeholder:text-slate-400",
          "focus-visible:ring-2 focus-visible:ring-[#173E86]/30 focus-visible:border-[#173E86]",
          hasError &&
            "border-red-400 bg-red-50/40 focus-visible:border-red-500 focus-visible:ring-red-200"
        )}
      />
      {hasError ? (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
