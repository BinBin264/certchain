"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { Loader2, RefreshCw, Send } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { certificateQueryKeys } from "@/hooks/query"
import { useQueryCertificateDetail } from "@/hooks/query/useQueryCertificateDetail"
import {
  runCertificateOcr,
  saveCertificateOcrReview,
  submitCertificateForApproval,
} from "@/lib/api/certificates"
import { notifyError, notifySuccess } from "@/lib/notify"

type Fingerprint = {
  canonicalString?: string
  hash?: string
  hashSha256?: string
  normalizedText?: string
  reviewedText?: string
  previewText?: string
  source?: string
}

type ReviewFields = {
  candidateFullName: string
  candidateCode: string
  certificateName: string
  certificateCode: string
  issuerName: string
  issueDate: string
  expiryDate: string
  score: string
  notes: string
}

const TOEIC_LISTENING_ABILITIES = [
  "Can infer gist, purpose and basic context based on information that is explicitly stated in short spoken texts",
  "Can infer gist, purpose and basic context based on information that is explicitly stated in extended spoken texts",
  "Can understand details in short spoken texts",
  "Can understand details in extended spoken texts",
]

const TOEIC_READING_ABILITIES = [
  "Can make inferences based on information in written texts",
  "Can locate and understand specific information in written texts",
  "Can connect information across multiple sentences in a single written text and across texts",
  "Can understand vocabulary in written texts",
  "Can understand grammar in written texts",
]

function asFingerprint(value: unknown): Fingerprint {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  return value as Fingerprint
}

function formatDate(value?: string | null) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return value
  return date.toISOString().split("T")[0]
}

function parseReviewNotes(notes: string): Record<string, unknown> {
  if (!notes.trim()) return {}
  try {
    const parsed = JSON.parse(notes) as unknown
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function readReviewNote(notes: Record<string, unknown>, key: string) {
  const value = notes[key]
  if (value === null || value === undefined) return ""
  return String(value)
}

function readToeicAbilityRows(notes: Record<string, unknown>, section: "listening" | "reading") {
  const labels = section === "listening" ? TOEIC_LISTENING_ABILITIES : TOEIC_READING_ABILITIES
  const abilitiesRoot =
    notes.toeic_abilities && typeof notes.toeic_abilities === "object" && !Array.isArray(notes.toeic_abilities)
      ? notes.toeic_abilities as Record<string, unknown>
      : {}
  const rows = Array.isArray(abilitiesRoot[section]) ? abilitiesRoot[section] as Array<unknown> : []

  return labels.map((ability, index) => {
    const row = rows[index]
    const record = row && typeof row === "object" && !Array.isArray(row) ? row as Record<string, unknown> : {}
    const percent = record.percent_correct ?? record.percentCorrect ?? record.percent
    return {
      ability,
      percent: percent === null || percent === undefined ? "" : String(percent),
    }
  })
}

function normalizeFullText(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase().replace(/\s+/g, " "))
    .filter(Boolean)
    .join("\n")
}

async function sha256(text: string) {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

export function OCRReviewPage({ certificateId }: { certificateId: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const detailQuery = useQueryCertificateDetail(certificateId)
  const detail = detailQuery.data
  const extracted = asFingerprint(detail?.ocr?.extractedData)
  const reviewed = asFingerprint(detail?.ocr?.reviewedData)

  const initialText = useMemo(() => {
    return (
      reviewed.canonicalString ||
      reviewed.reviewedText ||
      extracted.canonicalString ||
      extracted.normalizedText ||
      detail?.ocr?.rawText ||
      ""
    )
  }, [
    detail?.ocr?.rawText,
    extracted.canonicalString,
    extracted.normalizedText,
    reviewed.canonicalString,
    reviewed.reviewedText,
  ])

  const [canonicalText, setCanonicalText] = useState("")
  const [fields, setFields] = useState<ReviewFields>({
    candidateFullName: "",
    candidateCode: "",
    certificateName: "",
    certificateCode: "",
    issuerName: "",
    issueDate: "",
    expiryDate: "",
    score: "",
    notes: "",
  })
  const [hash, setHash] = useState("")
  const [isRunningOcr, setIsRunningOcr] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const reviewNotes = useMemo(() => parseReviewNotes(fields.notes), [fields.notes])
  const isToeic =
    String(reviewNotes.certificate_type ?? "").toUpperCase() === "TOEIC" ||
    String(detail?.certificateName ?? "").toUpperCase().includes("TOEIC")

  function updateReviewNote(key: string, value: string) {
    setFields((prev) => {
      const current = parseReviewNotes(prev.notes)
      const nextValue = value.trim()
      const numericValue = nextValue === "" ? undefined : Number(nextValue)
      const next = {
        ...current,
        certificate_type: current.certificate_type || "TOEIC",
        [key]: nextValue === "" ? undefined : Number.isFinite(numericValue) ? numericValue : nextValue,
      }
      return { ...prev, notes: JSON.stringify(next, null, 2) }
    })
  }

  function updateToeicAbility(section: "listening" | "reading", index: number, value: string) {
    setFields((prev) => {
      const current = parseReviewNotes(prev.notes)
      const labels = section === "listening" ? TOEIC_LISTENING_ABILITIES : TOEIC_READING_ABILITIES
      const root =
        current.toeic_abilities && typeof current.toeic_abilities === "object" && !Array.isArray(current.toeic_abilities)
          ? current.toeic_abilities as Record<string, unknown>
          : {}
      const existingRows = Array.isArray(root[section]) ? root[section] as Array<unknown> : []
      const nextRows = labels.map((ability, rowIndex) => {
        const row = existingRows[rowIndex]
        const record = row && typeof row === "object" && !Array.isArray(row) ? row as Record<string, unknown> : {}
        const currentPercent = record.percent_correct ?? record.percentCorrect ?? record.percent ?? null
        return {
          ability,
          percent_correct: currentPercent,
        }
      })
      const nextValue = value.trim()
      const parsedValue = nextValue === "" ? null : Number(nextValue)
      nextRows[index] = {
        ability: labels[index],
        percent_correct: nextValue === "" ? null : Number.isFinite(parsedValue) ? parsedValue : nextValue,
      }

      return {
        ...prev,
        notes: JSON.stringify(
          {
            ...current,
            certificate_type: "TOEIC",
            toeic_abilities: {
              ...root,
              [section]: nextRows,
            },
          },
          null,
          2
        ),
      }
    })
  }

  useEffect(() => {
    setCanonicalText(initialText)
  }, [initialText])

  useEffect(() => {
    if (!detail) return
    setFields({
      candidateFullName: detail.candidateFullName ?? "",
      candidateCode: detail.candidateId ?? "",
      certificateName: detail.certificateName ?? "",
      certificateCode: detail.certificateCode ?? detail.id,
      issuerName: detail.issuerOrganization ?? "",
      issueDate: formatDate(detail.issueDate),
      expiryDate: formatDate(detail.expiryDate),
      score: detail.scoreOrGrade ?? "",
      notes: detail.notes ?? "",
    })
  }, [detail])

  useEffect(() => {
    let active = true
    void sha256(normalizeFullText(canonicalText)).then((nextHash) => {
      if (active) setHash(nextHash)
    })
    return () => {
      active = false
    }
  }, [canonicalText])

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: certificateQueryKeys.detail(certificateId) }),
      queryClient.invalidateQueries({ queryKey: certificateQueryKeys.list() }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
    ])
  }

  async function handleRunOcr() {
    setIsRunningOcr(true)
    try {
      await runCertificateOcr(certificateId)
      notifySuccess("AI OCR completed")
      await refresh()
    } catch (error) {
      notifyError(error, "AI OCR failed.")
    } finally {
      setIsRunningOcr(false)
    }
  }

  async function handleSubmitReview() {
    if (!detail) return
    const normalized = normalizeFullText(canonicalText)
    if (!normalized) {
      notifyError(new Error("Canonical OCR text is empty. Run OCR or enter reviewed text."))
      return
    }

    setIsSubmitting(true)
    try {
      await saveCertificateOcrReview(certificateId, {
        candidateFullName: fields.candidateFullName.trim(),
        candidateCode: fields.candidateCode.trim() || undefined,
        certificateName: fields.certificateName.trim(),
        certificateCode: fields.certificateCode.trim() || (isToeic ? "TOEIC" : detail.id),
        issuerName: fields.issuerName.trim(),
        issueDate: fields.issueDate,
        expiryDate: fields.expiryDate || undefined,
        score: fields.score.trim() || undefined,
        notes: fields.notes.trim() || undefined,
        reviewedText: canonicalText,
        canonicalString: normalized,
        hashSha256: hash,
      })
      if (detail.status === "PENDING_OCR_REVIEW") {
        await submitCertificateForApproval(certificateId)
        notifySuccess("OCR reviewed", "Certificate submitted for manager approval.")
      } else {
        notifySuccess("OCR data updated", "Certificate fields were saved.")
      }
      await refresh()
    } catch (error) {
      notifyError(error, "Submit OCR review failed.")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (detailQuery.isLoading) {
    return (
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardContent className="flex items-center gap-2 p-6 text-sm text-slate-500">
          <Loader2 className="animate-spin" size={16} /> Loading OCR review...
        </CardContent>
      </Card>
    )
  }

  if (!detail) {
    return (
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardContent className="p-6 text-sm text-red-600">
          {detailQuery.error instanceof Error ? detailQuery.error.message : "Certificate not found."}
        </CardContent>
      </Card>
    )
  }

  const aiHash = reviewed.hashSha256 || reviewed.hash || extracted.hash
  const rawText = detail.ocr?.rawText || extracted.previewText || ""

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.2fr]">
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-[#0F2D65]">AI OCR Review</CardTitle>
          <CardDescription>Correct OCR fields and reviewed text before manager approval.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="font-semibold text-[#123B84]">{detail.id}</p>
            <p className="mt-1 text-slate-700">{detail.candidateFullName}</p>
            <p className="text-slate-500">{detail.certificateName}</p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">File</p>
            <p className="mt-1 text-slate-700">{detail.file?.filename ?? "No file uploaded"}</p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">OCR status</p>
            <p className="mt-1 text-slate-700">
              {detail.ocr?.status ?? "NOT_RUN"} · confidence{" "}
              {detail.ocr?.confidence ? `${Math.round(detail.ocr.confidence * 100)}%` : "-"}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Current AI hash</p>
            <p className="mt-1 break-all font-mono text-xs text-slate-700">{aiHash || "-"}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              className="bg-[#123B84] text-white hover:bg-[#0E2F66]"
              disabled={isRunningOcr || !detail.file}
              onClick={() => void handleRunOcr()}
            >
              {isRunningOcr ? <Loader2 className="animate-spin" size={16} /> : <RefreshCw size={16} />}
              Run AI OCR
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-slate-200"
              onClick={() => router.push(`/dashboard/certificates/${encodeURIComponent(certificateId)}`)}
            >
              Open detail
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-[#0F2D65]">Reviewed OCR Data</CardTitle>
          <CardDescription>Edit only if OCR/Gemini missed or misread certificate data.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <ReviewInput
              label="Candidate Full Name"
              value={fields.candidateFullName}
              onChange={(value) => setFields((prev) => ({ ...prev, candidateFullName: value }))}
            />
            <ReviewInput
              label="Candidate ID / Student Code"
              value={fields.candidateCode}
              onChange={(value) => setFields((prev) => ({ ...prev, candidateCode: value }))}
            />
            <ReviewInput
              label="Certificate Name"
              value={fields.certificateName}
              onChange={(value) => setFields((prev) => ({ ...prev, certificateName: value }))}
            />
            {isToeic ? (
              <>
                <ReviewInput
                  label="Listening Score"
                  value={readReviewNote(reviewNotes, "listening_score")}
                  onChange={(value) => updateReviewNote("listening_score", value)}
                />
                <ReviewInput
                  label="Reading Score"
                  value={readReviewNote(reviewNotes, "reading_score")}
                  onChange={(value) => updateReviewNote("reading_score", value)}
                />
              </>
            ) : (
              <ReviewInput
                label="Certificate Code"
                value={fields.certificateCode}
                onChange={(value) => setFields((prev) => ({ ...prev, certificateCode: value }))}
              />
            )}
            <ReviewInput
              label="Issuer Organization"
              value={fields.issuerName}
              onChange={(value) => setFields((prev) => ({ ...prev, issuerName: value }))}
            />
            <ReviewInput
              label="Score / Grade"
              value={fields.score}
              onChange={(value) => setFields((prev) => ({ ...prev, score: value }))}
            />
            <ReviewInput
              label="Issue Date"
              type="date"
              value={fields.issueDate}
              onChange={(value) => setFields((prev) => ({ ...prev, issueDate: value }))}
            />
            <ReviewInput
              label="Expiry Date"
              type="date"
              value={fields.expiryDate}
              onChange={(value) => setFields((prev) => ({ ...prev, expiryDate: value }))}
            />
            {isToeic ? (
              <div className="sm:col-span-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      TOEIC Percent Correct of Abilities Measured
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Review these values manually because the lower TOEIC table is layout-heavy and OCR can misalign numbers.
                    </p>
                  </div>

                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <ToeicAbilityEditor
                      title="Listening"
                      rows={readToeicAbilityRows(reviewNotes, "listening")}
                      onChange={(index, value) => updateToeicAbility("listening", index, value)}
                    />
                    <ToeicAbilityEditor
                      title="Reading"
                      rows={readToeicAbilityRows(reviewNotes, "reading")}
                      onChange={(index, value) => updateToeicAbility("reading", index, value)}
                    />
                  </div>
                </div>
              </div>
            ) : null}
            <label className="sm:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</span>
              <Textarea
                value={fields.notes}
                onChange={(event) => setFields((prev) => ({ ...prev, notes: event.target.value }))}
                className="mt-1 min-h-20 bg-white text-sm"
                placeholder="Additional reviewed metadata or import notes..."
              />
            </label>
          </div>

          {rawText ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Raw OCR text</p>
              <pre className="max-h-44 overflow-auto whitespace-pre-wrap text-xs leading-5 text-slate-700">
                {rawText}
              </pre>
            </div>
          ) : null}

          <Textarea
            value={canonicalText}
            onChange={(event) => setCanonicalText(event.target.value)}
            className="min-h-[260px] font-mono text-xs"
            placeholder="Run AI OCR to fill normalized text, or paste reviewed certificate text here..."
          />

          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Reviewed SHA-256</p>
            <p className="mt-2 break-all font-mono text-xs text-slate-800">{hash}</p>
          </div>

          <Button
            className="bg-emerald-600 text-white hover:bg-emerald-700"
            disabled={isSubmitting}
            onClick={() => void handleSubmitReview()}
          >
            {isSubmitting ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}
            {detail.status === "PENDING_OCR_REVIEW" ? "Save review and submit approval" : "Save OCR data"}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

function ToeicAbilityEditor({
  title,
  rows,
  onChange,
}: {
  title: string
  rows: Array<{ ability: string; percent: string }>
  onChange: (index: number, value: string) => void
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <div className="mt-3 space-y-2">
        {rows.map((row, index) => (
          <label key={`${title}-${index}`} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-2 sm:grid-cols-[1fr_5.5rem]">
            <span className="text-xs leading-5 text-slate-600">{row.ability}</span>
            <input
              type="number"
              min={0}
              max={100}
              value={row.percent}
              onChange={(event) => onChange(index, event.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-900 outline-none focus:border-[#123B84] focus:ring-2 focus:ring-[#123B84]/15"
              placeholder="%"
            />
          </label>
        ))}
      </div>
    </div>
  )
}

function ReviewInput({
  label,
  value,
  type = "text",
  onChange,
}: {
  label: string
  value: string
  type?: "text" | "date"
  onChange: (value: string) => void
}) {
  return (
    <label>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[#123B84] focus:ring-2 focus:ring-[#123B84]/15"
      />
    </label>
  )
}
