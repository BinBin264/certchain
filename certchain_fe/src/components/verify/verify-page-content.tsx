"use client"

import { FormEvent, useState } from "react"

import { CertificateStatusBadge } from "@/components/certificates/certificate-status-badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { verifyCertificateFile } from "@/lib/api/certificates"
import { notifyError, notifyInfo, notifySuccess } from "@/lib/notify"
import type { VerificationResult } from "@/types/certificate"

export function VerifyPageContent() {
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<VerificationResult | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) {
      notifyError(new Error("Please choose a certificate image or PDF before verifying."))
      return
    }

    setIsSubmitting(true)
    try {
      const response = await verifyCertificateFile(file)
      setResult(response)
      if (response.isValid) {
        notifySuccess("Verification successful")
      } else {
        notifyInfo("Verification completed", response.reason ?? "Certificate is not valid.")
      }
    } catch (error) {
      notifyError(error, "Verification failed.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="bg-emerald-50/40 px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-5">
        <Card className="border-emerald-200 bg-white shadow-sm lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-2xl text-emerald-950">Public Verification</CardTitle>
            <CardDescription>
              Upload an official certificate image or PDF containing a CertChain signed QR.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
                <p className="text-xs text-muted-foreground">
                  The QR signature is required. OCR then hashes normalized text and compares it with the signed QR and blockchain record.
                </p>
              </div>

              <Button type="submit" className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={isSubmitting}>
                {isSubmitting ? "Checking..." : "Verify Now"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-emerald-200 bg-white shadow-sm lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-emerald-950">Result</CardTitle>
            <CardDescription>
              Response from CertChain verification registry.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!result ? (
              <p className="text-sm text-muted-foreground">
                Upload a certificate file to see verification details.
              </p>
            ) : (
              <div className="space-y-3 text-sm">
                <p className={result.isValid ? "text-emerald-600" : "text-red-600"}>
                  {result.isValid ? "Valid certificate" : "Invalid certificate"}
                </p>
                <p className="text-muted-foreground">
                  Checked at: {new Date(result.checkedAt).toLocaleString()}
                </p>
                {result.reason ? <p>{result.reason}</p> : null}
                {result.ai ? (
                  <div className="rounded-lg border border-border bg-muted/40 p-3">
                    <p className="font-semibold">AI OCR Hash</p>
                    <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                      {result.ai.hash}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {result.ai.fileType.toUpperCase()} · {result.ai.itemCount} text boxes detected
                    </p>
                  </div>
                ) : null}
                {result.qr ? (
                  <div className="rounded-lg border border-border bg-muted/40 p-3">
                    <p className="font-semibold">CertChain QR</p>
                    <p className={result.qr.validPayload ? "mt-1 text-emerald-600" : "mt-1 text-red-600"}>
                      {result.qr.detected
                        ? result.qr.validPayload
                          ? "Signed QR payload detected"
                          : "QR detected but invalid"
                        : "Signed QR not detected"}
                    </p>
                    {result.qr.reason ? (
                      <p className="mt-1 text-xs text-muted-foreground">{result.qr.reason}</p>
                    ) : null}
                    {result.qr.certificateId ? (
                      <p className="mt-2 font-mono text-xs text-muted-foreground">
                        {result.qr.certificateId}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {result.certificate ? (
                  <div className="rounded-lg border border-border p-3">
                    <p className="font-semibold">{result.certificate.candidateName}</p>
                    <p className="text-muted-foreground">{result.certificate.programName}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Issuer signature: {result.certificate.signatureVerified ? "verified" : "not verified"}
                    </p>
                    <div className="mt-2">
                      <CertificateStatusBadge status={result.certificate.status} />
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  )
}
