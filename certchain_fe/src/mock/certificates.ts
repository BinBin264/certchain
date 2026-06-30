import type { CertificateRecord } from "@/types/certificate"

export const certificateSamples: CertificateRecord[] = [
  {
    id: "CC-2026-0001",
    candidateName: "Nguyen Minh An",
    issuerName: "CertChain Academy",
    programName: "Blockchain Developer Bootcamp",
    issuedAt: "2026-03-01",
    status: "ISSUED",
    hash: "9e20f6f8fdd44e1e4f412d3179a1d8c4e6ed44f13cd1b8f68a096f353fcb115e",
  },
  {
    id: "CC-2026-0002",
    candidateName: "Tran Hoang Vy",
    issuerName: "CertChain Academy",
    programName: "Smart Contract Security",
    issuedAt: "2026-03-03",
    status: "PENDING_REVIEW",
    hash: "80cf45ad1db87cfe4f9af8360d3b301dcbef57d76d5a4a95f4bdcebdb6ae6453",
  },
  {
    id: "CC-2026-0003",
    candidateName: "Le Gia Huy",
    issuerName: "CertChain Academy",
    programName: "Web3 Product Management",
    issuedAt: "2026-02-18",
    status: "REVOKED",
    hash: "f95f6a36984f36231c5dae33f5f4da3df0fa89d60950ed1dc07ebde84cf2d4f9",
  },
  {
    id: "CC-2026-0004",
    candidateName: "Pham Tu Linh",
    issuerName: "CertChain University",
    programName: "Solana On-Chain Development",
    issuedAt: "2026-03-06",
    status: "ISSUED",
    hash: "dcb6701c09af4c95f6de1e2e972d607d38bd5bb398f6b8beae887229bd2adcb1",
  },
]
