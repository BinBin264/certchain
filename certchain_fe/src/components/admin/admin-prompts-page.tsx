"use client"

import { useEffect, useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Bot, Loader2, Plus, RotateCcw, Save } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  createAdminPrompt,
  getAdminPrompts,
  updateAdminPrompt,
  type AdminPromptTemplate,
} from "@/lib/api/admin"
import { notifyError, notifySuccess } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { formatDateTime } from "./admin-format"

const customPromptSeed = `You are extracting certificate metadata from OCR text.

Return ONLY valid JSON. Do not include markdown.
Return this object shape:
{
  "certificate_type": "{{CERTIFICATE_TYPE}}",
  "structured_data": {},
  "core_fields": {
    "candidateFullName": {"value": string, "confidence": number},
    "candidateCode": {"value": string, "confidence": number},
    "certificateName": {"value": string, "confidence": number},
    "certificateCode": {"value": string, "confidence": number},
    "issuerName": {"value": string, "confidence": number},
    "issueDate": {"value": "YYYY-MM-DD", "confidence": number},
    "expiryDate": {"value": "YYYY-MM-DD", "confidence": number},
    "score": {"value": string, "confidence": number}
  }
}

Rules:
- Extract only information present in OCR text.
- Normalize dates to YYYY-MM-DD when possible.
- Use null or omit fields when data is missing.

OCR text:
{{OCR_TEXT}}`

export function AdminPromptsPage() {
  const queryClient = useQueryClient()
  const [selectedType, setSelectedType] = useState<string>("TOEIC")
  const [promptText, setPromptText] = useState("")
  const [isActive, setIsActive] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isTogglingActive, setIsTogglingActive] = useState(false)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [createType, setCreateType] = useState("")
  const [createDisplayName, setCreateDisplayName] = useState("")
  const [createPromptText, setCreatePromptText] = useState(customPromptSeed)
  const [createIsActive, setCreateIsActive] = useState(true)
  const [isCreating, setIsCreating] = useState(false)

  const promptsQuery = useQuery({
    queryKey: ["admin-prompts"],
    queryFn: getAdminPrompts,
  })

  useEffect(() => {
    if (promptsQuery.isError) {
      notifyError(promptsQuery.error, "Failed to load OCR prompts.")
    }
  }, [promptsQuery.error, promptsQuery.isError])

  const prompts = useMemo(() => promptsQuery.data ?? [], [promptsQuery.data])
  const selectedPrompt = useMemo(() => {
    return prompts.find((prompt) => prompt.certificateType === selectedType) ?? prompts[0]
  }, [prompts, selectedType])

  useEffect(() => {
    if (!selectedPrompt && prompts[0]) {
      setSelectedType(prompts[0].certificateType)
      return
    }
    if (!selectedPrompt) return
    setPromptText(selectedPrompt.promptText)
    setIsActive(selectedPrompt.isActive)
  }, [prompts, selectedPrompt])

  const isDirty = Boolean(selectedPrompt && promptText !== selectedPrompt.promptText)

  async function savePrompt() {
    if (!selectedPrompt) return
    setIsSaving(true)
    try {
      await updateAdminPrompt(selectedPrompt.certificateType, {
        promptText,
      })
      notifySuccess("Prompt saved", `${selectedPrompt.displayName} prompt was updated.`)
      await queryClient.invalidateQueries({ queryKey: ["admin-prompts"] })
    } catch (error) {
      notifyError(error, "Save prompt failed.")
    } finally {
      setIsSaving(false)
    }
  }

  async function resetToDefault() {
    if (!selectedPrompt) return
    setPromptText(selectedPrompt.defaultPromptText)
  }

  async function togglePromptStatus() {
    if (!selectedPrompt) return
    const nextIsActive = !isActive
    setIsTogglingActive(true)
    setIsActive(nextIsActive)

    try {
      await updateAdminPrompt(selectedPrompt.certificateType, {
        isActive: nextIsActive,
      })
      notifySuccess(
        nextIsActive ? "Prompt activated" : "Prompt disabled",
        `${selectedPrompt.displayName} is now ${nextIsActive ? "active" : "off"}.`
      )
      await queryClient.invalidateQueries({ queryKey: ["admin-prompts"] })
    } catch (error) {
      setIsActive(selectedPrompt.isActive)
      notifyError(error, "Update prompt status failed.")
    } finally {
      setIsTogglingActive(false)
    }
  }

  function openCreatePromptModal() {
    setCreateType("")
    setCreateDisplayName("")
    setCreatePromptText(selectedPrompt?.promptText || customPromptSeed)
    setCreateIsActive(true)
    setIsCreateOpen(true)
  }

  async function createPromptType() {
    setIsCreating(true)
    try {
      const created = await createAdminPrompt({
        certificateType: createType,
        displayName: createDisplayName,
        promptText: createPromptText,
        isActive: createIsActive,
      })
      notifySuccess("Certificate type created", `${created.displayName} is ready for OCR mapping.`)
      setIsCreateOpen(false)
      setSelectedType(created.certificateType)
      await queryClient.invalidateQueries({ queryKey: ["admin-prompts"] })
    } catch (error) {
      notifyError(error, "Create certificate type failed.")
    } finally {
      setIsCreating(false)
    }
  }

  const canCreatePrompt = Boolean(
    createType.trim() &&
      createDisplayName.trim() &&
      createPromptText.trim().length >= 50
  )

  return (
    <>
      <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
          AI OCR Prompt Control
        </p>
        <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold text-slate-950">
              Certificate prompts
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Edit the Gemini prompt used to map PaddleOCR text into structured fields for each certificate type.
              Keep the JSON response shape stable so frontend autofill continues to work.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
              Use <span className="font-mono font-semibold">{"{{OCR_TEXT}}"}</span> where the OCR text should be inserted.
            </div>
            <Button
              type="button"
              className="gap-2 bg-slate-950 text-white hover:bg-slate-800"
              onClick={openCreatePromptModal}
            >
              <Plus size={16} />
              Create certificate type
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-slate-950">Certificate types</CardTitle>
            <CardDescription>Select one prompt template to edit.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {promptsQuery.isLoading ? (
              <div className="flex h-32 items-center justify-center text-slate-500">
                <Loader2 className="mr-2 animate-spin" size={18} />
                Loading prompts...
              </div>
            ) : (
              prompts.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => setSelectedType(prompt.certificateType)}
                  className={cn(
                    "flex w-full items-start justify-between gap-3 rounded-xl border px-3 py-3 text-left transition",
                    selectedPrompt?.id === prompt.id
                      ? "border-teal-300 bg-teal-50 text-teal-950"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  <span>
                    <span className="block text-sm font-semibold">{prompt.displayName}</span>
                    <span className="mt-1 block font-mono text-xs text-slate-500">{prompt.certificateType}</span>
                  </span>
                  <Badge tone={prompt.isActive ? "success" : "neutral"}>
                    {prompt.isActive ? "Active" : "Off"}
                  </Badge>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-slate-950">
                  <Bot size={20} className="text-teal-700" />
                  {selectedPrompt?.displayName ?? "Prompt editor"}
                </CardTitle>
                <CardDescription>
                  Last updated {formatDateTime(selectedPrompt?.updatedAt ?? null)}
                  {selectedPrompt?.updatedBy ? ` by ${selectedPrompt.updatedBy.fullName}` : ""}
                </CardDescription>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className={cn(
                    "gap-2 border-slate-200",
                    isActive ? "text-emerald-700 hover:bg-emerald-50" : "text-slate-600 hover:bg-slate-50"
                  )}
                  onClick={() => void togglePromptStatus()}
                  disabled={!selectedPrompt || isTogglingActive || isSaving}
                >
                  {isTogglingActive ? <Loader2 className="animate-spin" size={16} /> : null}
                  {isActive ? "Active" : "Off"}
                </Button>
                <p className="text-xs text-slate-500">
                  {isActive ? "This type is available for OCR mapping." : "This type is hidden from OCR mapping."}
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={promptText}
              onChange={(event) => setPromptText(event.target.value)}
              spellCheck={false}
              className="min-h-[560px] rounded-xl border-slate-200 bg-slate-950 font-mono text-xs leading-5 text-slate-50 focus-visible:ring-teal-500/30"
              placeholder="Prompt template..."
            />

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
              The AI service expects either a direct core field JSON object or an object with
              <span className="font-mono"> structured_data </span>
              and
              <span className="font-mono"> core_fields</span>. If
              <span className="font-mono"> {"{{OCR_TEXT}}"}</span> is missing, AI appends the OCR text at the end.
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="outline"
                className="gap-2 border-slate-200 text-slate-700"
                onClick={resetToDefault}
                disabled={!selectedPrompt || isSaving || !selectedPrompt.defaultPromptText}
              >
                <RotateCcw size={16} />
                Reset default
              </Button>
              <Button
                type="button"
                className="gap-2 bg-teal-700 text-white hover:bg-teal-800"
                onClick={() => void savePrompt()}
                disabled={!selectedPrompt || !isDirty || isSaving}
              >
                {isSaving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                Save prompt
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      </div>

      <CreatePromptTypeDialog
        open={isCreateOpen}
        certificateType={createType}
        displayName={createDisplayName}
        promptText={createPromptText}
        isActive={createIsActive}
        isSubmitting={isCreating}
        canSubmit={canCreatePrompt}
        onCertificateTypeChange={setCreateType}
        onDisplayNameChange={setCreateDisplayName}
        onPromptTextChange={setCreatePromptText}
        onIsActiveChange={setCreateIsActive}
        onCancel={() => {
          if (isCreating) return
          setIsCreateOpen(false)
        }}
        onConfirm={() => void createPromptType()}
      />
    </>
  )
}

function CreatePromptTypeDialog({
  open,
  certificateType,
  displayName,
  promptText,
  isActive,
  isSubmitting,
  canSubmit,
  onCertificateTypeChange,
  onDisplayNameChange,
  onPromptTextChange,
  onIsActiveChange,
  onCancel,
  onConfirm,
}: {
  open: boolean
  certificateType: string
  displayName: string
  promptText: string
  isActive: boolean
  isSubmitting: boolean
  canSubmit: boolean
  onCertificateTypeChange: (value: string) => void
  onDisplayNameChange: (value: string) => void
  onPromptTextChange: (value: string) => void
  onIsActiveChange: (value: boolean) => void
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Create certificate type</h2>
            <p className="mt-1 text-sm text-slate-500">
              Add a new OCR prompt template so staff can later process another certificate format.
            </p>
          </div>
          <Badge tone={isActive ? "success" : "neutral"}>{isActive ? "Active" : "Off"}</Badge>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-800" htmlFor="new-certificate-type">
                Certificate type key
              </label>
              <Input
                id="new-certificate-type"
                value={certificateType}
                onChange={(event) => onCertificateTypeChange(event.target.value)}
                placeholder="IELTS_ACADEMIC"
                disabled={isSubmitting}
              />
              <p className="text-xs text-slate-500">
                Stored as uppercase key. Spaces and special characters become underscores.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-800" htmlFor="new-display-name">
                Display name
              </label>
              <Input
                id="new-display-name"
                value={displayName}
                onChange={(event) => onDisplayNameChange(event.target.value)}
                placeholder="IELTS Academic Certificate"
                disabled={isSubmitting}
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => onIsActiveChange(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700"
              disabled={isSubmitting}
            />
            Active immediately
          </label>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-800" htmlFor="new-prompt-text">
              Prompt template
            </label>
            <Textarea
              id="new-prompt-text"
              value={promptText}
              onChange={(event) => onPromptTextChange(event.target.value)}
              spellCheck={false}
              className="min-h-[360px] rounded-xl border-slate-200 bg-slate-950 font-mono text-xs leading-5 text-slate-50 focus-visible:ring-teal-500/30"
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="button"
            className="gap-2 bg-slate-950 text-white hover:bg-slate-800"
            onClick={onConfirm}
            disabled={isSubmitting || !canSubmit}
          >
            {isSubmitting ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />}
            Create type
          </Button>
        </div>
      </div>
    </div>
  )
}
