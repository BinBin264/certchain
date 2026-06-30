import { notFound } from "next/navigation"

import { CertificateStatusBadge } from "@/components/certificates/certificate-status-badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getCertificateById } from "@/lib/api/certificates"

export default async function PublicCertificateDetailPage({
  params,
}: {
  params: { id: string }
}) {
  const certificate = await getCertificateById(params.id)

  if (!certificate) {
    notFound()
  }

  return (
    <section className="px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-3xl">
        <Card>
          <CardHeader>
            <CardDescription>Public Certificate Proof</CardDescription>
            <CardTitle className="text-2xl">{certificate.id}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
                  Candidate
                </p>
                <p className="font-semibold">{certificate.candidateName}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
                  Program
                </p>
                <p className="font-semibold">{certificate.programName}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
                  Issuer
                </p>
                <p className="font-semibold">{certificate.issuerName}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
                  Issued Date
                </p>
                <p className="font-semibold">{certificate.issuedAt}</p>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-border p-4">
              <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
                Canonical Hash
              </p>
              <p className="break-all font-mono text-xs text-muted-foreground">
                {certificate.hash}
              </p>
            </div>

            <CertificateStatusBadge status={certificate.status} />
          </CardContent>
        </Card>
      </div>
    </section>
  )
}
