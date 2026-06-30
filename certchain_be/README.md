# CertChain Backend

NestJS API for issuing, reviewing, billing, blockchain recording, and public verification of certificates.

The backend coordinates the system:

```text
Frontend
-> Backend API
-> AI OCR service for file OCR/hash
-> PostgreSQL via Prisma
-> Solana registry service
```

## Stack

- Node.js 20+
- NestJS 11
- Prisma ORM
- PostgreSQL
- JWT auth + role-based guards
- Swagger API docs
- Solana Web3 / Anchor integration
- PaddleOCR AI service integration

## Setup

```bash
cd /Users/dtp03/Documents/final_project/certchain_be
npm install
cp .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run start:dev
```

Default API:

```text
http://localhost:4000
```

Swagger:

```text
http://localhost:4000/api/docs
```

## Environment

Start from:

```bash
cp .env.example .env
```

Important variables:

```text
PORT=4000
DATABASE_URL=postgresql://...
JWT_ACCESS_SECRET=...
JWT_REFRESH_SECRET=...
UPLOAD_DIR=uploads

AI_OCR_BASE_URL=http://localhost:8000
AI_OCR_VERIFY_PATH=/api/v1/ocr/verify-data
AI_OCR_TIMEOUT_MS=120000

SOLANA_RPC_URL=...
SOLANA_CLUSTER=devnet
SOLANA_PROGRAM_ID=...
SOLANA_ISSUER_KEYPAIR_PATH=...

SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=

SEPAY_*=...
```

## Modules

```text
auth          Login, register, refresh, email verification
users         Staff and role management
certificates  Create, upload, OCR, review, approve, finalize, revoke
verify        Public certificate verification by uploaded file + QR proof
blockchain    Solana registry status
billing       Certificate slot purchase and SePay webhook handling
dashboard     Issuer dashboard metrics
admin         Platform admin, managers, prompt templates, payments
```

## Certificate Flow

```text
Issuer creates certificate draft
-> uploads image/PDF
-> backend sends file to certchain_ai
-> AI returns OCR text, canonical text, hash, QR payload, structured fields
-> issuer reviews OCR/suggested fields
-> manager approves
-> backend signs payload and writes hash to Solana
-> issued certificate gets CertChain verification QR
```

## Public Verify Flow

```text
User uploads certificate image/PDF
-> backend sends file to AI OCR service
-> AI extracts CertChain QR and recomputes OCR hash
-> backend checks database record, QR token, issuer signature, and on-chain hash
-> returns valid/invalid result
```

## Main Endpoints

Auth:

```text
POST /auth/login
POST /auth/register
POST /auth/refresh
GET  /auth/profile
```

Certificates:

```text
GET    /certificates
POST   /certificates
POST   /certificates/ocr-preview
POST   /certificates/bulk-import
POST   /certificates/:id/upload
POST   /certificates/:id/ocr
PATCH  /certificates/:id/ocr-review
POST   /certificates/:id/submit
POST   /certificates/:id/finalize
POST   /certificates/:id/revoke
```

Public verification:

```text
POST /verify/upload
```

## Development Notes

- Uploaded files are served from `/uploads`.
- OCR hashes come from `certchain_ai`; keep `AI_OCR_BASE_URL` aligned with the AI service port.
- Finalized certificate hashes are stored in `CertificateBlockchainRecord`.
- Prompt templates for Gemini extraction are managed through admin APIs.
