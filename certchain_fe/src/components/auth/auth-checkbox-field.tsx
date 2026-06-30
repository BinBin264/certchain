import type { ReactNode } from "react"

interface AuthCheckboxFieldProps {
  id: string
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  error?: string
}

/**
 * Reusable checkbox field cho auth forms.
 *
 * Dùng cho:
 * - Remember me
 * - Terms acceptance
 */
export function AuthCheckboxField({
  id,
  label,
  checked,
  onChange,
  error,
}: AuthCheckboxFieldProps) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2 text-sm text-slate-600">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#173E86] focus:ring-[#173E86]/30"
        />
        <span>{label}</span>
      </label>
      {error ? (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
