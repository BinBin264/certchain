# CertChain Frontend

Next.js dashboard and public verification UI for CertChain.

The frontend talks to `certchain_be`; it does not call the AI OCR service directly.

## Stack

- Node.js 20+
- Next.js 14 App Router
- React 18
- TypeScript
- Tailwind CSS
- TanStack Query
- Lucide icons
- Sonner notifications

## Setup

```bash
cd /Users/dtp03/Documents/final_project/certchain_fe
npm install
cp .env.example .env.local
npm run dev
```

Default local app:

```text
http://localhost:3000
```

## Environment

`.env.example`:

```text
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
```

This should point to the backend API.

## Main Routes

Public:

```text
/                  Landing page
/verify            Public certificate verification
/verify-email      Email verification callback
/certificates/:id  Public certificate detail
```

Auth:

```text
/login
/register
/admin-login
```

Issuer dashboard:

```text
/dashboard
/dashboard/certificates
/dashboard/certificates/:id
/dashboard/certificates/approval
/dashboard/billing
/dashboard/users
/dashboard/profile
/dashboard/security
```

Admin:

```text
/admin
/admin/managers
/admin/payments
/admin/prompts
/admin/blockchain
```

## Frontend Flow

```text
User logs in
-> access token is stored in localStorage
-> apiFetch attaches Bearer token to backend requests
-> dashboard screens call certchain_be endpoints
```

Certificate creation flow:

```text
Create/import certificate
-> upload certificate file
-> request backend OCR preview/run OCR
-> review suggested fields
-> submit/approve/finalize
```

Public verification flow:

```text
Open /verify
-> upload certificate image/PDF
-> frontend sends file to POST /verify/upload on backend
-> backend performs AI OCR + QR + blockchain verification
-> frontend renders valid/invalid result
```

## Build

```bash
npm run build
npm run start
```

## Notes

- API base URL is centralized in `src/lib/api/client.ts`.
- Auth session is stored in `localStorage` under `certchain_auth_session`.
- SVG files are imported through SVGR via `next.config.mjs`.
