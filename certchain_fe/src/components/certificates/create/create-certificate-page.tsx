"use client"

import { type RefObject, useEffect, useMemo, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  bulkImportCertificateFolder,
  createCertificateDraft,
  getCertificateTypes,
  previewCertificateOcr,
  runCertificateOcr,
  saveCertificateOcrReview,
  submitCertificateForApproval,
  uploadCertificateFile,
} from "@/lib/api/certificates"
import { getAuthSession } from "@/lib/auth/session"
import { notifyError, notifyInfo, notifySuccess } from "@/lib/notify"
import { cn } from "@/lib/utils"

type CertificateType = string
type CertificateTypeSelectOption = { value: CertificateType; label: string; description: string }
type StructuredData = Record<string, unknown>
type OcrFingerprint = { canonicalString: string; hash: string } | null

type UploadStatus = "idle" | "selected" | "uploading" | "uploaded" | "error"
type OcrPhase =
  | "idle"
  | "running_ocr"
  | "mapping_gemini"
  | "ready_review"
  | "uploading_file"
  | "submitting_approval"
  | "complete"
  | "error"

type BulkImportPhase =
  | "idle"
  | "uploading"
  | "reading_excel"
  | "matching_files"
  | "running_ocr"
  | "submitting_approval"
  | "complete"
  | "error"

type CertificateDraft = {
  candidateFullName: string
  candidateId: string
  certificateName: string
  certificateCode: string
  issuerOrganization: string
  issueDate: string
  expiryDate: string
  scoreOrGrade: string
  notes: string
}

type FieldKey = keyof CertificateDraft

const requiredFields: Array<{ key: Extract<FieldKey, "candidateFullName" | "candidateId" | "certificateName" | "certificateCode" | "issuerOrganization" | "issueDate">; label: string }> =
  [
    { key: "candidateFullName", label: "Candidate Full Name" },
    { key: "candidateId", label: "Candidate ID / Student Code" },
    { key: "certificateName", label: "Certificate Name" },
    { key: "certificateCode", label: "Certificate Code" },
    { key: "issuerOrganization", label: "Issuer Organization" },
    { key: "issueDate", label: "Issue Date" },
  ]

const acceptedMimeTypes = [
  "application/pdf",
  "image/png",
  "image/jpeg",
] as const

const fallbackCertificateTypeOptions: CertificateTypeSelectOption[] = [
  {
    value: "HSK",
    label: "HSK",
    description: "Chinese proficiency certificate with level, candidate number, ticket number and scores.",
  },
  {
    value: "TOEIC",
    label: "TOEIC",
    description: "TOEIC score report with listening, reading and total score.",
  },
]

function getPreferredCertificateType(options: CertificateTypeSelectOption[]) {
  if (!options.length) return "TOEIC"
  return options.find((option) => option.value === "TOEIC")?.value ?? options[0].value
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / 1024 ** idx
  return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`
}

function normalizeValue(value: string) {
  return value.trim()
}

function validateDraft(draft: CertificateDraft) {
  const errors: Partial<Record<FieldKey, string>> = {}

  if (!normalizeValue(draft.candidateFullName)) errors.candidateFullName = "Candidate name is required."
  if (!normalizeValue(draft.candidateId)) errors.candidateId = "Candidate ID is required."
  if (!normalizeValue(draft.certificateName)) errors.certificateName = "Certificate name is required."
  if (!normalizeValue(draft.certificateCode)) errors.certificateCode = "Certificate code is required."
  if (!normalizeValue(draft.issuerOrganization)) errors.issuerOrganization = "Issuer organization is required."
  if (!normalizeValue(draft.issueDate)) errors.issueDate = "Issue date is required."

  if (draft.expiryDate && draft.issueDate) {
    const issue = new Date(draft.issueDate)
    const expiry = new Date(draft.expiryDate)
    if (Number.isFinite(issue.valueOf()) && Number.isFinite(expiry.valueOf()) && expiry < issue) {
      errors.expiryDate = "Expiry date must be after the issue date."
    }
  }

  return errors
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function stringValue(value: unknown) {
  if (value === null || value === undefined) return undefined
  const next = String(value).trim()
  return next || undefined
}

function numberValue(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function addYearsToDate(dateValue: string | undefined, years: number | undefined) {
  if (!dateValue || !years) return undefined
  const date = new Date(dateValue)
  if (!Number.isFinite(date.valueOf())) return undefined
  date.setFullYear(date.getFullYear() + years)
  return date.toISOString().slice(0, 10)
}

function mapStructuredDataToDraft(
  certificateType: CertificateType,
  structuredData: StructuredData | null
): Partial<CertificateDraft> {
  const data = asRecord(structuredData)
  if (!data) return {}
  const normalizedType = certificateType.trim().toUpperCase()

  if (normalizedType === "HSK") {
    const scores = asRecord(data.scores)
    const level = stringValue(data.level)
    const testDate = stringValue(data.test_date)
    const totalScore = numberValue(scores?.total)

    return {
      candidateFullName: stringValue(data.candidate_name),
      candidateId: stringValue(data.candidate_no) ?? stringValue(data.admission_ticket_no),
      certificateName: level ? `HSK Level ${level}` : "HSK Certificate",
      certificateCode: stringValue(data.admission_ticket_no) ?? stringValue(data.candidate_no),
      issuerOrganization: stringValue(data.issuing_organization),
      issueDate: testDate,
      expiryDate: addYearsToDate(testDate, numberValue(data.validity_years)),
      scoreOrGrade: totalScore !== undefined ? String(totalScore) : undefined,
    }
  }

  if (normalizedType === "TOEIC") {
    const totalScore = numberValue(data.total_score)
    return {
      candidateFullName: stringValue(data.candidate_name),
      candidateId: stringValue(data.identification_number) ?? stringValue(data.registration_no),
      certificateName: "TOEIC Certificate",
      certificateCode: "TOEIC",
      issuerOrganization: stringValue(data.issuing_organization),
      issueDate: stringValue(data.test_date),
      expiryDate: stringValue(data.valid_until),
      scoreOrGrade: totalScore !== undefined ? String(totalScore) : undefined,
      notes: formatStructuredData(data),
    }
  }

  return {
    candidateFullName: stringValue(data.candidate_name) ?? stringValue(data.candidate_full_name),
    candidateId: stringValue(data.registration_no) ?? stringValue(data.candidate_no) ?? stringValue(data.candidate_code),
    certificateName: stringValue(data.certificate_name) ?? `${normalizedType || "Generic"} Certificate`,
    certificateCode: stringValue(data.certificate_code) ?? stringValue(data.registration_no) ?? stringValue(data.candidate_no),
    issuerOrganization: stringValue(data.issuing_organization) ?? stringValue(data.issuer_name),
    issueDate: stringValue(data.test_date) ?? stringValue(data.issue_date),
    expiryDate: stringValue(data.valid_until) ?? stringValue(data.expiry_date),
    scoreOrGrade: stringValue(data.total_score) ?? stringValue(data.score),
  }
}

function formatStructuredData(value: StructuredData | null) {
  if (!value) return ""
  return JSON.stringify(value, null, 2)
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

export function CreateCertificatePage() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const certificateTypesQuery = useQuery({
    queryKey: ["certificate-types"],
    queryFn: getCertificateTypes,
  })
  const certificateTypeOptions = useMemo<CertificateTypeSelectOption[]>(() => {
    const remoteOptions = certificateTypesQuery.data?.map((item) => ({
      value: item.certificateType,
      label: item.displayName,
      description: item.description || item.displayName,
    }))
    return remoteOptions?.length ? remoteOptions : fallbackCertificateTypeOptions
  }, [certificateTypesQuery.data])

  const [certificateType, setCertificateType] = useState<CertificateType>(getPreferredCertificateType(fallbackCertificateTypeOptions))
  const [isRunningOcr, setIsRunningOcr] = useState(false)
  const [isBulkImporting, setIsBulkImporting] = useState(false)
  const [bulkFiles, setBulkFiles] = useState<File[]>([])
  const [bulkImportResult, setBulkImportResult] = useState<Awaited<ReturnType<typeof bulkImportCertificateFolder>> | null>(null)
  const [bulkImportPhase, setBulkImportPhase] = useState<BulkImportPhase>("idle")
  const [bulkImportError, setBulkImportError] = useState<string | null>(null)
  const [hasOcrPreview, setHasOcrPreview] = useState(false)
  const [ocrPhase, setOcrPhase] = useState<OcrPhase>("idle")
  const [structuredData, setStructuredData] = useState<StructuredData | null>(null)
  const [ocrFingerprint, setOcrFingerprint] = useState<OcrFingerprint>(null)

  const [draft, setDraft] = useState<CertificateDraft>({
    candidateFullName: "",
    candidateId: "",
    certificateName: "",
    certificateCode: "",
    issuerOrganization: "",
    issueDate: "",
    expiryDate: "",
    scoreOrGrade: "",
    notes: "",
  })

  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({})
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})

  const [file, setFile] = useState<File | null>(null)
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle")
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    if (getAuthSession()?.user.role === "ISSUER_MANAGER") {
      notifyInfo("Manager workspace", "Certificate creation is reserved for issuer staff.")
      router.replace("/dashboard/certificates")
    }
  }, [router])

  useEffect(() => {
    if (!certificateTypeOptions.length) return
    if (certificateTypeOptions.some((option) => option.value === certificateType)) return
    setCertificateType(getPreferredCertificateType(certificateTypeOptions))
  }, [certificateType, certificateTypeOptions])

  useEffect(() => {
    if (!file) {
      setImagePreviewUrl(null)
      return
    }

    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file)
      setImagePreviewUrl(url)
      return () => URL.revokeObjectURL(url)
    }

    setImagePreviewUrl(null)
  }, [file])

  useEffect(() => {
    setErrors(validateDraft(draft))
  }, [draft])

  const requiredCompletion = useMemo(() => {
    return requiredFields.map((field) => ({
      ...field,
      isComplete: Boolean(normalizeValue(draft[field.key])),
    }))
  }, [draft])

  const isMinimumValid = useMemo(() => requiredCompletion.every((item) => item.isComplete), [requiredCompletion])

  const isSubmitDisabled = useMemo(() => {
    if (!file) return true
    if (!hasOcrPreview) return isRunningOcr || uploadStatus === "uploading"
    if (!isMinimumValid) return true
    if (isRunningOcr) return true
    if (uploadStatus === "uploading") return true
    return false
  }, [file, hasOcrPreview, isMinimumValid, isRunningOcr, uploadStatus])

  const uploadTone = useMemo(() => {
    if (uploadStatus === "error") return "danger"
    if (uploadStatus === "uploaded") return "success"
    if (uploadStatus === "uploading") return "warning"
    if (uploadStatus === "selected") return "neutral"
    return "neutral"
  }, [uploadStatus])

  const uploadLabel = useMemo(() => {
    switch (uploadStatus) {
      case "idle":
        return "No file selected"
      case "selected":
        return "Ready to upload"
      case "uploading":
        return "Uploading..."
      case "uploaded":
        return "Uploaded"
      case "error":
        return "Upload failed"
      default:
        return "No file selected"
    }
  }, [uploadStatus])

  const setField = (key: FieldKey, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  const markTouched = (key: FieldKey) => {
    setTouched((prev) => ({ ...prev, [key]: true }))
  }

  const resetForm = () => {
    setDraft({
      candidateFullName: "",
      candidateId: "",
      certificateName: "",
      certificateCode: "",
      issuerOrganization: "",
      issueDate: "",
      expiryDate: "",
      scoreOrGrade: "",
      notes: "",
    })
    setTouched({})
    setErrors({})
    removeFile()
    setCertificateType(getPreferredCertificateType(certificateTypeOptions))
    setStructuredData(null)
    setOcrFingerprint(null)
    setHasOcrPreview(false)
    setOcrPhase("idle")
  }

  const setSelectedFile = (next: File | null) => {
    setUploadError(null)
    setUploadStatus(next ? "selected" : "idle")
    setFile(next)
    setHasOcrPreview(false)
    setStructuredData(null)
    setOcrFingerprint(null)
    setOcrPhase("idle")
  }

  const removeFile = () => {
    setSelectedFile(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const validateFile = (candidate: File) => {
    if (!acceptedMimeTypes.includes(candidate.type as (typeof acceptedMimeTypes)[number])) {
      return "Unsupported file type. Please upload a PDF, PNG, JPG, or JPEG."
    }
    if (candidate.size > 20 * 1024 * 1024) {
      return "File is too large. Maximum size is 20 MB."
    }
    return null
  }

  const handleFilePick = (candidate: File | null) => {
    if (!candidate) return
    const message = validateFile(candidate)
    if (message) {
      setUploadError(message)
      setUploadStatus("error")
      setFile(null)
      notifyError(new Error(message))
      return
    }
    setSelectedFile(candidate)
    notifyInfo("File selected", `${candidate.name} is ready for upload.`)
  }

  const handleCertificateTypeChange = (next: CertificateType) => {
    setCertificateType(next)
    setHasOcrPreview(false)
    setStructuredData(null)
    setOcrFingerprint(null)
    setOcrPhase("idle")
  }

  const handleFolderPick = (fileList: FileList | null) => {
    const nextFiles = Array.from(fileList ?? [])
    setBulkImportResult(null)
    setBulkImportError(null)
    setBulkImportPhase("idle")
    setBulkFiles(nextFiles)
    if (!nextFiles.length) return

    const hasExcel = nextFiles.some((item) => /\.(xlsx|xls)$/i.test(item.name))
    const sourceCount = nextFiles.filter((item) => acceptedMimeTypes.includes(item.type as (typeof acceptedMimeTypes)[number])).length
    if (!hasExcel) {
      notifyError(new Error("Folder must include one .xlsx/.xls student file."))
      return
    }
    if (!sourceCount) {
      notifyError(new Error("Folder must include certificate image/PDF files."))
      return
    }
    notifyInfo("Folder selected", `${nextFiles.length} files are ready for bulk import.`)
  }

  const runBulkImport = async () => {
    if (!bulkFiles.length) {
      notifyError(new Error("Please select a folder first."))
      return
    }

    setIsBulkImporting(true)
    setBulkImportResult(null)
    setBulkImportError(null)
    setBulkImportPhase("uploading")
    const phaseTimers = [
      window.setTimeout(() => setBulkImportPhase("reading_excel"), 600),
      window.setTimeout(() => setBulkImportPhase("matching_files"), 1400),
      window.setTimeout(() => setBulkImportPhase("running_ocr"), 2400),
      window.setTimeout(() => setBulkImportPhase("submitting_approval"), 45000),
    ]
    try {
      notifyInfo("Bulk import started", "Reading Excel, matching files, running OCR, and submitting for approval.")
      const result = await bulkImportCertificateFolder(bulkFiles, certificateType)
      phaseTimers.forEach((timer) => window.clearTimeout(timer))
      setBulkImportResult(result)
      setBulkImportPhase("complete")
      if (result.submitted > 0) {
        notifySuccess("Bulk import completed", `${result.submitted} certificates submitted for manager approval.`)
      }
      if (result.failed > 0) {
        notifyError(new Error(`${result.failed} rows failed. Check the import result panel.`))
      }
    } catch (error) {
      phaseTimers.forEach((timer) => window.clearTimeout(timer))
      const message = error instanceof Error ? error.message : "Bulk import failed."
      setBulkImportPhase("error")
      setBulkImportError(message)
      notifyError(error instanceof Error ? error : new Error(message))
    } finally {
      setIsBulkImporting(false)
    }
  }

  const buildCreatePayload = () => {
    const notesPayload = {
      certificate_type: certificateType,
      structured_data: structuredData,
      staff_notes: draft.notes.trim() || undefined,
    }

    return {
      candidateFullName: draft.candidateFullName.trim(),
      candidateCode: draft.candidateId.trim(),
      certificateName: draft.certificateName.trim(),
      certificateCode: draft.certificateCode.trim(),
      issuerName: draft.issuerOrganization.trim(),
      issueDate: draft.issueDate,
      expiryDate: draft.expiryDate || undefined,
      score: draft.scoreOrGrade || undefined,
      notes: JSON.stringify(notesPayload, null, 2),
    }
  }

  const buildOcrReviewPayload = () => ({
    candidateFullName: draft.candidateFullName.trim(),
    candidateCode: draft.candidateId.trim(),
    certificateName: draft.certificateName.trim(),
    certificateCode: draft.certificateCode.trim(),
    issuerName: draft.issuerOrganization.trim(),
    issueDate: draft.issueDate,
    expiryDate: draft.expiryDate || undefined,
    score: draft.scoreOrGrade || undefined,
    notes: draft.notes.trim() || undefined,
    canonicalString: ocrFingerprint?.canonicalString,
    hashSha256: ocrFingerprint?.hash,
  })

  const resolveErrorMessage = (error: unknown) => {
    if (error instanceof Error) {
      return error.message
    }
    return "Unable to process certificate request."
  }

  const applyOcrPreview = (preview: Awaited<ReturnType<typeof previewCertificateOcr>>) => {
    const fields = preview.suggestedFields ?? {}
    const nextStructuredData = preview.structuredData ?? null
    const mappedDraft = mapStructuredDataToDraft(certificateType, nextStructuredData)
    setStructuredData(nextStructuredData)
    setOcrFingerprint({ canonicalString: preview.canonicalString, hash: preview.hash })
    setDraft((prev) => ({
      ...prev,
      candidateFullName: mappedDraft.candidateFullName ?? fields.candidateFullName?.value ?? prev.candidateFullName,
      candidateId: mappedDraft.candidateId ?? fields.candidateCode?.value ?? prev.candidateId,
      certificateName: mappedDraft.certificateName ?? fields.certificateName?.value ?? prev.certificateName,
      certificateCode: mappedDraft.certificateCode ?? fields.certificateCode?.value ?? prev.certificateCode,
      issuerOrganization: mappedDraft.issuerOrganization ?? fields.issuerName?.value ?? prev.issuerOrganization,
      issueDate: mappedDraft.issueDate ?? fields.issueDate?.value ?? prev.issueDate,
      expiryDate: mappedDraft.expiryDate ?? fields.expiryDate?.value ?? prev.expiryDate,
      scoreOrGrade: mappedDraft.scoreOrGrade ?? fields.score?.value ?? prev.scoreOrGrade,
    }))
  }

  const runOcr = async () => {
    if (!hasOcrPreview) {
      if (!file) {
        setUploadError("Please upload a certificate file to run OCR.")
        setUploadStatus("error")
        notifyError(new Error("Please upload a certificate file to run OCR."))
        return
      }

      setIsRunningOcr(true)
      setUploadError(null)
      try {
        setOcrPhase("running_ocr")
        notifyInfo("Running OCR extraction", "The form will be filled with suggested fields.")
        const preview = await previewCertificateOcr(file, certificateType)
        setOcrPhase("mapping_gemini")
        applyOcrPreview(preview)
        await wait(350)
        setHasOcrPreview(true)
        setOcrPhase("ready_review")
        setTouched({})
        notifySuccess(
          preview.suggestedFieldsSource === "gemini" ? "Gemini fields suggested" : "OCR fields suggested",
          preview.suggestedFieldsSource === "gemini"
            ? "Gemini mapped OCR text into fields. Review and correct before creating."
            : "Rule-based suggestions were used. Review and correct before creating."
        )
      } catch (error) {
        const msg = resolveErrorMessage(error)
        setOcrPhase("error")
        setUploadError(msg)
        setUploadStatus("error")
        notifyError(new Error(msg))
      } finally {
        setIsRunningOcr(false)
      }
      return
    }

    const currentErrors = validateDraft(draft)
    setErrors(currentErrors)
    setTouched((prev) => ({
      ...prev,
      candidateFullName: true,
      candidateId: true,
      certificateName: true,
      certificateCode: true,
      issuerOrganization: true,
      issueDate: true,
      expiryDate: prev.expiryDate ?? false,
    }))

    if (Object.keys(currentErrors).length > 0) {
      notifyError(new Error("Please fix form errors before continuing."))
      return
    }
    if (!file) {
      setUploadError("Please upload a certificate file to run OCR.")
      setUploadStatus("error")
      notifyError(new Error("Please upload a certificate file to run OCR."))
      return
    }

    setIsRunningOcr(true)
    setUploadError(null)

    try {
      setOcrPhase("uploading_file")
      const created = await createCertificateDraft(buildCreatePayload())

      if (file) {
        setOcrPhase("uploading_file")
        setUploadStatus("uploading")
        notifyInfo("Uploading certificate file")
        await uploadCertificateFile(created.certificateId, file)
        setUploadStatus("uploaded")
        notifySuccess("File uploaded")
        setOcrPhase("running_ocr")
        notifyInfo("Running OCR extraction")
        await runCertificateOcr(created.certificateId)
        setOcrPhase("mapping_gemini")
        await wait(350)
        notifySuccess("OCR completed")
        setOcrPhase("submitting_approval")
        notifyInfo("Submitting for manager approval")
        await saveCertificateOcrReview(created.certificateId, buildOcrReviewPayload())
        await submitCertificateForApproval(created.certificateId)
      }

      setOcrPhase("complete")
      notifySuccess("Certificate submitted", "Certificate is waiting for manager approval.")
      router.push("/dashboard/certificates")
    } catch (error) {
      setOcrPhase("error")
      setUploadStatus("error")
      const msg = resolveErrorMessage(error)
      setUploadError(msg)
      notifyError(new Error(msg))
    } finally {
      setIsRunningOcr(false)
    }
  }

  const cancel = () => {
    router.push("/dashboard/certificates")
  }

  return (
    <div className="space-y-5">
      <HeaderSection />

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-2xl text-[#0F2D65]">Import Certificate Folder</CardTitle>
              <CardDescription className="text-slate-500">
                Select a certificate type first, then import one folder containing student Excel data and certificate files.
              </CardDescription>
            </div>
            <CertificateTypeSelect
              value={certificateType}
              options={certificateTypeOptions}
              onChange={handleCertificateTypeChange}
            />
          </div>
        </CardHeader>

        <CardContent>
          <BulkImportCard
            certificateType={certificateType}
            files={bulkFiles}
            inputRef={folderInputRef}
            isImporting={isBulkImporting}
            phase={bulkImportPhase}
            error={bulkImportError}
            result={bulkImportResult}
            onPickFolder={handleFolderPick}
            onImport={runBulkImport}
            onOpenList={() => router.push("/dashboard/certificates")}
          />
        </CardContent>
      </Card>
    </div>
  )
}

function HeaderSection() {
  const router = useRouter()
  return (
    <section className="space-y-2">
      <nav className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="font-semibold text-[#123B84] hover:text-[#0F2D65]"
        >
          Dashboard
        </button>
        <ChevronRight size={14} />
        <button
          type="button"
          onClick={() => router.push("/dashboard/certificates")}
          className="font-semibold text-[#123B84] hover:text-[#0F2D65]"
        >
          Certificates
        </button>
        <ChevronRight size={14} />
        <span className="text-slate-700">Create Certificate</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F2D65] sm:text-3xl">
            Create Certificate
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create a new certificate record and upload the source file for OCR processing.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 shadow-sm">
          <ShieldCheck size={16} className="text-emerald-600" />
          <span className="font-semibold text-slate-700">Issuer Workspace</span>
          <span className="text-slate-400">•</span>
          <span>Secure draft creation</span>
        </div>
      </div>
    </section>
  )
}

function BulkImportCard({
  certificateType,
  files,
  inputRef,
  isImporting,
  phase,
  error,
  result,
  onPickFolder,
  onImport,
  onOpenList,
}: {
  certificateType: CertificateType
  files: File[]
  inputRef: RefObject<HTMLInputElement>
  isImporting: boolean
  phase: BulkImportPhase
  error: string | null
  result: Awaited<ReturnType<typeof bulkImportCertificateFolder>> | null
  onPickFolder: (fileList: FileList | null) => void
  onImport: () => void
  onOpenList: () => void
}) {
  const excelFiles = files.filter((file) => /\.(xlsx|xls)$/i.test(file.name))
  const certificateFiles = files.filter((file) =>
    acceptedMimeTypes.includes(file.type as (typeof acceptedMimeTypes)[number])
  )
  const canImport = files.length > 0 && excelFiles.length > 0 && certificateFiles.length > 0 && !isImporting

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/40 px-4 py-3">
        <div>
          <Badge className="border-blue-100 bg-white text-blue-700">Folder import</Badge>
          <p className="mt-2 font-semibold text-slate-900">Excel + certificate images</p>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Folder should contain one Excel file with student data and certificate image/PDF files. Minimum Excel columns:
            name, email, phone. Add a file column for exact matching when possible.
          </p>
        </div>
        <div className="rounded-full border border-blue-100 bg-white px-3 py-1 text-sm font-semibold text-blue-700">
          {certificateType}
        </div>
      </div>

      <div className="space-y-4">
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => onPickFolder(event.target.files)}
          {...({ webkitdirectory: "true", directory: "true" } as Record<string, string>)}
        />

        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex min-h-28 items-center gap-4 rounded-2xl border border-dashed border-blue-200 bg-blue-50/50 px-5 py-4 text-left transition hover:border-blue-400 hover:bg-blue-50"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-blue-600 text-white">
              <UploadCloud size={22} />
            </span>
            <span>
              <span className="block font-semibold text-slate-900">
                {files.length ? `${files.length} files selected` : "Choose folder"}
              </span>
              <span className="mt-1 block text-sm text-slate-500">
                {files.length
                  ? `${excelFiles.length} Excel file, ${certificateFiles.length} certificate source files`
                  : "Chrome/Edge supports folder upload through this button."}
              </span>
            </span>
          </button>

          <div className="flex flex-wrap gap-2 md:justify-end">
            <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={isImporting}>
              Replace Folder
            </Button>
            <Button type="button" onClick={onImport} disabled={!canImport} className="bg-blue-600 hover:bg-blue-700">
              {isImporting ? <Loader2 className="mr-2 size-4 animate-spin" /> : <UploadCloud className="mr-2 size-4" />}
              Import Folder
            </Button>
          </div>
        </div>

        {isImporting || phase === "complete" || phase === "error" ? (
          <BulkImportProgress phase={phase} error={error} result={result} />
        ) : null}

        {result ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <CheckCircle2 className="size-5 text-emerald-600" />
                Import result: {result.submitted}/{result.totalRows} submitted
              </div>
              <Button type="button" variant="outline" size="sm" onClick={onOpenList}>
                Open Certificates
              </Button>
            </div>
            {result.failed > 0 ? (
              <div className="mt-3 space-y-2 text-sm text-red-700">
                {result.results
                  .filter((item) => item.status === "FAILED")
                  .slice(0, 5)
                  .map((item) => (
                    <div key={`${item.rowNumber}-${item.candidateName}`} className="flex gap-2">
                      <FileText className="mt-0.5 size-4 shrink-0" />
                      <span>
                        Row {item.rowNumber} - {item.candidateName}: {item.error}
                      </span>
                    </div>
                  ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function BulkImportProgress({
  phase,
  error,
  result,
}: {
  phase: BulkImportPhase
  error: string | null
  result: Awaited<ReturnType<typeof bulkImportCertificateFolder>> | null
}) {
  const steps: Array<{ key: Exclude<BulkImportPhase, "idle" | "complete" | "error">; title: string; description: string }> = [
    {
      key: "uploading",
      title: "Uploading folder",
      description: "Sending Excel and certificate files to backend.",
    },
    {
      key: "reading_excel",
      title: "Reading Excel",
      description: "Extracting student name, email, phone, and optional file mapping.",
    },
    {
      key: "matching_files",
      title: "Matching files",
      description: "Pairing each student row with the correct certificate image/PDF.",
    },
    {
      key: "running_ocr",
      title: "Running OCR/Gemini",
      description: "Extracting certificate text and building the canonical hash.",
    },
    {
      key: "submitting_approval",
      title: "Submitting approval",
      description: "Creating certificate records for manager review and blockchain finalization.",
    },
  ]
  const currentIndex = steps.findIndex((step) => step.key === phase)
  const isComplete = phase === "complete"
  const isError = phase === "error"

  return (
    <div
      className={cn(
        "rounded-2xl border p-4",
        isError
          ? "border-red-100 bg-red-50"
          : isComplete
            ? "border-emerald-100 bg-emerald-50"
            : "border-blue-100 bg-blue-50"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={cn("font-semibold", isError ? "text-red-800" : isComplete ? "text-emerald-800" : "text-blue-800")}>
            {isError ? "Import failed" : isComplete ? "Import completed" : "Import in progress"}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            OCR/Gemini can take up to 2 minutes on first run or with large certificate images.
          </p>
        </div>
        {isComplete && result ? (
          <Badge className="border-emerald-100 bg-white text-emerald-700">
            {result.submitted}/{result.totalRows} submitted
          </Badge>
        ) : null}
      </div>

      <div className="mt-4 grid gap-2 lg:grid-cols-5">
        {steps.map((step, index) => {
          const done = isComplete || (!isError && currentIndex > index)
          const active = !isComplete && !isError && currentIndex === index

          return (
            <div
              key={step.key}
              className={cn(
                "rounded-xl border bg-white px-3 py-3",
                done ? "border-emerald-100" : active ? "border-blue-200" : "border-slate-200"
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "grid size-7 place-items-center rounded-full",
                    done
                      ? "bg-emerald-100 text-emerald-700"
                      : active
                        ? "bg-blue-100 text-blue-700"
                        : "bg-slate-100 text-slate-400"
                  )}
                >
                  {done ? (
                    <Check size={14} />
                  ) : active ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <span className="size-2 rounded-full bg-current" />
                  )}
                </span>
                <p className="text-sm font-semibold text-slate-900">{step.title}</p>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">{step.description}</p>
            </div>
          )
        })}
      </div>

      {error ? (
        <div className="mt-3 rounded-xl border border-red-100 bg-white px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : null}
    </div>
  )
}

function CertificateTypeSelect({
  value,
  options,
  onChange,
}: {
  value: CertificateType
  options: CertificateTypeSelectOption[]
  onChange: (next: CertificateType) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const selected = options.find((option) => option.value === value) ?? options[0]

  return (
    <div className="relative min-w-[280px] space-y-1.5">
      <label className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        Certificate type
      </label>
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-[#123B84]/30 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#133A7C]/20"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-slate-900">{selected.label}</span>
          <span className="mt-1 line-clamp-2 block text-xs leading-5 text-slate-500">
            {selected.description}
          </span>
        </span>
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#123B84]/10 text-[#123B84]">
          <ChevronDown size={18} className={cn("transition", isOpen ? "rotate-180" : null)} />
        </span>
      </button>

      {isOpen ? (
        <div className="absolute right-0 z-30 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          {options.map((option) => {
            const active = option.value === value

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value)
                  setIsOpen(false)
                }}
                className={cn(
                  "flex w-full items-start justify-between gap-3 rounded-xl px-3 py-3 text-left transition",
                  active
                    ? "bg-[#123B84] text-white"
                    : "text-slate-700 hover:bg-slate-50"
                )}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{option.label}</span>
                  <span className={cn("mt-1 block text-xs leading-5", active ? "text-white/80" : "text-slate-500")}>
                    {option.description}
                  </span>
                </span>
                {active ? (
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[#123B84]">
                    <Check size={14} />
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

function CertificateForm({
  value,
  errors,
  touched,
  onChange,
  onBlur,
  isEditable,
}: {
  value: CertificateDraft
  errors: Partial<Record<FieldKey, string>>
  touched: Partial<Record<FieldKey, boolean>>
  onChange: (key: FieldKey, next: string) => void
  onBlur: (key: FieldKey) => void
  isEditable: boolean
}) {
  const fieldError = (key: FieldKey) => (touched[key] ? errors[key] : undefined)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-800">Certificate details</p>
          <p className="text-xs text-slate-500">
            {isEditable
              ? "Review and correct the fields mapped from OCR before creating the certificate."
              : "Upload the source certificate and run OCR before editing these fields."}
          </p>
        </div>
        <Badge className="bg-emerald-50 text-emerald-700" tone="success">
          Required fields marked *
        </Badge>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <FormField
          label="Candidate Full Name"
          required
          placeholder="Nguyen Van A"
          value={value.candidateFullName}
          onChange={(next) => onChange("candidateFullName", next)}
          onBlur={() => onBlur("candidateFullName")}
          error={fieldError("candidateFullName")}
          disabled={!isEditable}
        />
        <FormField
          label="Candidate ID / Student Code"
          required
          placeholder="STU-2026-001"
          value={value.candidateId}
          onChange={(next) => onChange("candidateId", next)}
          onBlur={() => onBlur("candidateId")}
          error={fieldError("candidateId")}
          disabled={!isEditable}
        />
        <FormField
          label="Certificate Name"
          required
          placeholder="Blockchain Fundamentals Certificate"
          value={value.certificateName}
          onChange={(next) => onChange("certificateName", next)}
          onBlur={() => onBlur("certificateName")}
          error={fieldError("certificateName")}
          disabled={!isEditable}
        />
        <FormField
          label="Certificate Code"
          required
          placeholder="CERT-2026-001"
          value={value.certificateCode}
          onChange={(next) => onChange("certificateCode", next)}
          onBlur={() => onBlur("certificateCode")}
          error={fieldError("certificateCode")}
          disabled={!isEditable}
        />
        <FormField
          label="Issuer Organization"
          required
          placeholder="ABC Training Center"
          value={value.issuerOrganization}
          onChange={(next) => onChange("issuerOrganization", next)}
          onBlur={() => onBlur("issuerOrganization")}
          error={fieldError("issuerOrganization")}
          disabled={!isEditable}
        />
        <FormField
          label="Issue Date"
          required
          type="date"
          value={value.issueDate}
          onChange={(next) => onChange("issueDate", next)}
          onBlur={() => onBlur("issueDate")}
          error={fieldError("issueDate")}
          disabled={!isEditable}
        />
        <FormField
          label="Expiry Date"
          optional
          type="date"
          value={value.expiryDate}
          onChange={(next) => onChange("expiryDate", next)}
          onBlur={() => onBlur("expiryDate")}
          error={fieldError("expiryDate")}
          disabled={!isEditable}
        />
        <FormField
          label="Score / Grade"
          optional
          placeholder="e.g. 92 / A+"
          value={value.scoreOrGrade}
          onChange={(next) => onChange("scoreOrGrade", next)}
          onBlur={() => onBlur("scoreOrGrade")}
          error={fieldError("scoreOrGrade")}
          disabled={!isEditable}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Notes <span className="font-medium normal-case tracking-normal text-slate-400">(optional)</span>
          </label>
          <Textarea
            value={value.notes}
            onChange={(event) => onChange("notes", event.target.value)}
            onBlur={() => onBlur("notes")}
            placeholder="Add internal notes for the review & approval team..."
            disabled={!isEditable}
            className={cn(
              "rounded-xl border-slate-200 bg-white",
              fieldError("notes") ? "border-red-300 focus-visible:ring-red-200" : "focus-visible:ring-[#133A7C]/25"
            )}
          />
          {fieldError("notes") ? (
            <p className="text-xs font-medium text-red-600">{fieldError("notes")}</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function StructuredDataCard({
  certificateType,
  structuredData,
  hasOcrPreview,
}: {
  certificateType: CertificateType
  structuredData: StructuredData | null
  hasOcrPreview: boolean
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-800">Dynamic OCR data</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {certificateType} fields are stored as flexible JSON so each certificate type can keep its own schema.
          </p>
        </div>
        <Badge tone={structuredData ? "success" : "neutral"} className="rounded-lg">
          {structuredData ? "Extracted" : hasOcrPreview ? "No structured data" : "Waiting for OCR"}
        </Badge>
      </div>

      {structuredData ? (
        <pre className="mt-3 max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-700">
          {formatStructuredData(structuredData)}
        </pre>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-white px-3 py-4 text-sm text-slate-500">
          Run OCR after selecting {certificateType}. Gemini will return type-specific JSON when the API key is configured.
        </div>
      )}
    </div>
  )
}

function FormField({
  label,
  required,
  optional,
  value,
  placeholder,
  onChange,
  onBlur,
  error,
  type = "text",
  disabled = false,
}: {
  label: string
  required?: boolean
  optional?: boolean
  value: string
  placeholder?: string
  onChange: (next: string) => void
  onBlur: () => void
  error?: string
  type?: string
  disabled?: boolean
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        {label}{" "}
        {required ? <span className="text-emerald-600">*</span> : null}
        {optional ? (
          <span className="font-medium normal-case tracking-normal text-slate-400">(optional)</span>
        ) : null}
      </label>
      <Input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        disabled={disabled}
        className={cn(
          "h-11 rounded-xl border-slate-200 bg-white",
          disabled ? "cursor-not-allowed bg-slate-50 text-slate-500" : null,
          error
            ? "border-red-300 focus-visible:ring-red-200"
            : "focus-visible:ring-[#133A7C]/25"
        )}
      />
      {error ? <p className="text-xs font-medium text-red-600">{error}</p> : null}
    </div>
  )
}

function FileUploadCard({
  file,
  status,
  statusTone,
  statusLabel,
  error,
  inputRef,
  onPickFile,
  onRemove,
  onReplace,
  isBusy,
}: {
  file: File | null
  status: UploadStatus
  statusTone: "neutral" | "success" | "warning" | "danger"
  statusLabel: string
  error: string | null
  inputRef: React.RefObject<HTMLInputElement>
  onPickFile: (file: File | null) => void
  onRemove: () => void
  onReplace: () => void
  isBusy: boolean
}) {
  const [isDragging, setIsDragging] = useState(false)

  const dropHint = "Required for OCR"

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    onPickFile(files[0] ?? null)
  }

  return (
    <Card
      className={cn(
        "border-slate-200 bg-white shadow-sm",
        "ring-1 ring-emerald-200"
      )}
    >
      <CardHeader className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base text-slate-900">Upload certificate file</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              PDF, PNG, JPG, JPEG • up to 20 MB
            </CardDescription>
          </div>
          <Badge tone={statusTone} className="rounded-lg">
            {statusLabel}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              inputRef.current?.click()
            }
          }}
          onClick={() => inputRef.current?.click()}
          onDragEnter={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setIsDragging(true)
          }}
          onDragOver={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setIsDragging(true)
          }}
          onDragLeave={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setIsDragging(false)
          }}
          onDrop={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setIsDragging(false)
            handleFiles(event.dataTransfer.files)
          }}
          className={cn(
            "group rounded-2xl border border-dashed p-5 transition",
            "border-emerald-300 bg-emerald-50/40",
            isDragging ? "border-emerald-400 bg-emerald-50" : null,
            isBusy ? "cursor-not-allowed opacity-70" : "cursor-pointer hover:bg-slate-50"
          )}
        >
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                "bg-emerald-600 text-white"
              )}
            >
              <UploadCloud size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                Drag & drop to upload
                <span className="text-slate-500"> or click to browse</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">{dropHint}</p>
              <p className="mt-3 text-xs font-medium text-slate-600">
                Accepted: PDF, PNG, JPG, JPEG
              </p>
            </div>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          className="hidden"
          onChange={(event) => handleFiles(event.target.files)}
          disabled={isBusy}
        />

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {file ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{file.name}</p>
              <p className="text-xs text-slate-500">
                {file.type === "application/pdf" ? "PDF document" : "Image"} • {formatBytes(file.size)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
                onClick={onReplace}
                disabled={isBusy}
              >
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-9 rounded-xl text-slate-600 hover:bg-slate-100"
                onClick={onRemove}
                disabled={isBusy}
              >
                <X size={16} />
                <span className="sr-only">Remove file</span>
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

function CertificatePreviewCard({
  file,
  imagePreviewUrl,
}: {
  file: File | null
  imagePreviewUrl: string | null
}) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Preview</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Quick confirmation before OCR runs.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!file ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-700">No file selected yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Upload a certificate file to generate a preview summary.
            </p>
          </div>
        ) : file.type === "application/pdf" ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start gap-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <FileText size={18} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{file.name}</p>
                <p className="mt-1 text-xs text-slate-500">{formatBytes(file.size)}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ImageIcon size={14} />
              Image preview
            </div>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              {imagePreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imagePreviewUrl} alt="Certificate preview" className="h-48 w-full object-cover" />
              ) : (
                <div className="flex h-48 items-center justify-center text-sm text-slate-500">
                  Preview unavailable
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="truncate text-sm font-semibold text-slate-900">{file.name}</p>
              <p className="mt-1 text-xs text-slate-500">{formatBytes(file.size)}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const phaseCopy: Record<OcrPhase, { label: string; detail: string; tone: "neutral" | "success" | "warning" | "danger" }> = {
  idle: {
    label: "Waiting for OCR",
    detail: "Upload a file and run OCR to start extraction.",
    tone: "neutral",
  },
  running_ocr: {
    label: "Running PaddleOCR...",
    detail: "Reading full text from the uploaded image or PDF.",
    tone: "warning",
  },
  mapping_gemini: {
    label: "Mapping fields with Gemini...",
    detail: "Converting OCR text into certificate-specific structured fields.",
    tone: "warning",
  },
  ready_review: {
    label: "Ready for staff review",
    detail: "Review extracted fields, correct mistakes, then create the certificate.",
    tone: "success",
  },
  uploading_file: {
    label: "Uploading file...",
    detail: "Creating the certificate record and attaching the original file.",
    tone: "warning",
  },
  submitting_approval: {
    label: "Submitting for approval...",
    detail: "Saving reviewed OCR data and moving the certificate to manager approval.",
    tone: "warning",
  },
  complete: {
    label: "Completed",
    detail: "The certificate is saved and waiting for manager approval.",
    tone: "success",
  },
  error: {
    label: "Processing failed",
    detail: "Check the error message and retry the OCR workflow.",
    tone: "danger",
  },
}

function ProcessingPhaseCard({
  phase,
  hasOcrPreview,
  uploadStatus,
  isRunning,
}: {
  phase: OcrPhase
  hasOcrPreview: boolean
  uploadStatus: UploadStatus
  isRunning: boolean
}) {
  const current = phaseCopy[phase]
  const steps = [
    {
      key: "running_ocr",
      label: "Running PaddleOCR...",
      active: phase === "running_ocr",
      complete: hasOcrPreview || ["mapping_gemini", "ready_review", "uploading_file", "submitting_approval", "complete"].includes(phase),
    },
    {
      key: "mapping_gemini",
      label: "Mapping fields with Gemini...",
      active: phase === "mapping_gemini",
      complete: hasOcrPreview || ["ready_review", "uploading_file", "submitting_approval", "complete"].includes(phase),
    },
    {
      key: "uploading_file",
      label: "Uploading file...",
      active: phase === "uploading_file",
      complete: uploadStatus === "uploaded" || ["submitting_approval", "complete"].includes(phase),
    },
    {
      key: "submitting_approval",
      label: "Submitting for approval...",
      active: phase === "submitting_approval",
      complete: phase === "complete",
    },
  ]

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">Processing status</p>
          <p className="mt-1 text-sm text-slate-600">{current.detail}</p>
          {isRunning ? (
            <p className="mt-2 text-xs font-medium text-amber-700">
              OCR may take up to 2 minutes for PDF files or the first run after starting AI service.
            </p>
          ) : null}
        </div>
        <Badge tone={current.tone} className="rounded-lg">
          {current.label}
        </Badge>
      </div>

      <div className="mt-4 grid gap-2 md:grid-cols-4">
        {steps.map((step) => (
          <div
            key={step.key}
            className={cn(
              "flex min-h-[72px] items-center gap-3 rounded-xl border px-3 py-2 text-sm transition",
              step.complete
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : step.active
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-slate-50 text-slate-500"
            )}
          >
            <span
              className={cn(
                "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                step.complete
                  ? "bg-emerald-600 text-white"
                  : step.active
                    ? "bg-amber-500 text-white"
                    : "bg-slate-200 text-slate-500"
              )}
            >
              {step.complete ? (
                <CheckCircle2 size={15} />
              ) : step.active ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-current" />
              )}
            </span>
            <span className="font-semibold">{step.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function InfoHelperCard() {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
      <div className="flex items-start gap-3">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
          <CheckCircle2 size={18} />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-emerald-900">What happens after upload?</p>
          <p className="text-sm text-emerald-900/80">
            Once you upload the certificate file, PaddleOCR extracts the full text. Gemini maps the OCR text into
            structured fields when configured, with rule-based extraction as a fallback. Issuer staff reviews and edits
            the extracted data before manager approval and blockchain finalization.
          </p>
        </div>
      </div>
    </div>
  )
}

function FormActions({
  hasOcrPreview,
  isRunningOcr,
  isSubmitDisabled,
  onRunOcr,
  onCancel,
  onReset,
}: {
  hasOcrPreview: boolean
  isRunningOcr: boolean
  isSubmitDisabled: boolean
  onRunOcr: () => void
  onCancel: () => void
  onReset: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
          onClick={onCancel}
          disabled={isRunningOcr}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-10 rounded-xl text-slate-600 hover:bg-slate-100"
          onClick={onReset}
          disabled={isRunningOcr}
        >
          Reset Form
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          className={cn(
            "h-10 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700",
            isSubmitDisabled ? "opacity-60 hover:bg-emerald-600" : null
          )}
          onClick={onRunOcr}
          disabled={isSubmitDisabled}
        >
          {isRunningOcr ? (
            <>
              <Loader2 size={16} className="mr-2 animate-spin" />
              Running OCR...
            </>
          ) : (
            <>{hasOcrPreview ? "Create Certificate" : "Run OCR"}</>
          )}
        </Button>
      </div>
    </div>
  )
}

function SummaryPanel({
  certificateType,
  file,
  uploadStatus,
  isRunningOcr,
  phase,
  requiredChecklist,
  hasStructuredData,
}: {
  certificateType: CertificateType
  file: File | null
  uploadStatus: UploadStatus
  isRunningOcr: boolean
  phase: OcrPhase
  requiredChecklist: Array<{ key: string; label: string; isComplete: boolean }>
  hasStructuredData: boolean
}) {
  const currentPhase = phaseCopy[phase]

  return (
    <aside className="hidden xl:block">
      <div className="sticky top-6 space-y-4">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-base text-slate-900">Summary</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Review progress before moving to OCR Review.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Certificate type</p>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="font-semibold text-slate-800">{certificateType}</span>
                <Badge className="rounded-lg bg-[#133A7C] text-white" tone="neutral">
                  OCR
                </Badge>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">File upload</p>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                {!file ? (
                  <p className="text-slate-500">Upload required to run OCR.</p>
                ) : (
                  <div className="space-y-1">
                    <p className="truncate font-semibold text-slate-900">{file.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatBytes(file.size)} • {uploadStatus.toUpperCase()}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Structured JSON</p>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <span className="text-slate-700">{hasStructuredData ? "Type-specific fields extracted" : "Waiting for OCR"}</span>
                <span
                  className={cn(
                    "inline-flex h-6 w-6 items-center justify-center rounded-full",
                    hasStructuredData ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500"
                  )}
                >
                  <CheckCircle2 size={14} />
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Processing phase</p>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{currentPhase.label}</span>
                  {isRunningOcr ? <Loader2 size={15} className="animate-spin text-amber-600" /> : null}
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-500">{currentPhase.detail}</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                Required fields checklist
              </p>
              <ul className="space-y-2">
                {requiredChecklist.map((item) => (
                  <li
                    key={item.key}
                    className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <span className="text-slate-700">{item.label}</span>
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-full",
                        item.isComplete ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500"
                      )}
                    >
                      <CheckCircle2 size={14} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#0B1F4A] p-4 text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/80">Next step</p>
              <p className="mt-2 text-sm font-semibold">After this step, the certificate will move to OCR Review.</p>
              <p className="mt-2 text-xs text-white/80">
                {isRunningOcr
                  ? "OCR is running. Please keep this tab open."
                  : "You can review and edit extracted fields before approval and blockchain finalization."}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#123B84]">
                <ShieldCheck size={18} />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">Institution-grade workflow</p>
                <p className="text-xs leading-5 text-slate-500">
                  Draft creation is permissioned and auditable. Final issuance on-chain requires manager approval.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </aside>
  )
}
