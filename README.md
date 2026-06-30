# CertChain Workspace

Root workspace cho hệ thống CertChain, gồm frontend, backend, smart contract Solana và AI OCR service.

## Cấu trúc source

```text
final_project/
  certchain_fe/  Next.js frontend cho dashboard và public verify
  certchain_be/  NestJS backend API, Prisma/PostgreSQL, auth, billing, blockchain, verify
  certchain_sc/  Anchor/Solana smart contract lưu trạng thái chứng chỉ on-chain
  certchain_ai/  FastAPI OCR service tạo canonical text, hash SHA-256 và đọc QR
```

## Luồng hệ thống

```text
Frontend
-> Backend API
-> AI OCR service để OCR/hash/QR
-> PostgreSQL để lưu nghiệp vụ
-> Solana smart contract để ghi hash chứng chỉ đã phát hành
```

Luồng phát hành chứng chỉ:

```text
Issuer tạo/upload chứng chỉ
-> Backend gửi file sang AI OCR
-> AI trả OCR text, canonical_string, hash, QR payload, structured fields
-> Issuer/manager review và approve
-> Backend finalize, ký payload và gọi smart contract
-> Certificate record được lưu DB và hash được ghi on-chain
```

Luồng public verify:

```text
Người dùng upload ảnh/PDF chứng chỉ
-> Frontend gọi POST /verify/upload ở backend
-> Backend gọi AI OCR để trích xuất QR và tính lại hash
-> Backend đối chiếu DB, QR token, chữ ký issuer và on-chain hash
-> Trả kết quả valid/invalid cho frontend
```

## Thứ tự chạy local

1. Deploy hoặc cấu hình smart contract devnet nếu cần ghi/verify on-chain.
2. Chạy `certchain_ai` ở port `8000`.
3. Chạy PostgreSQL và `certchain_be` ở port `4000`.
4. Chạy `certchain_fe` ở port `3000`.

Các port mặc định:

```text
Frontend: http://localhost:3000
Backend:  http://localhost:4000
Swagger:  http://localhost:4000/api/docs
AI OCR:   http://localhost:8000
```

## 1. certchain_fe

Next.js dashboard và public verification UI. Frontend chỉ gọi `certchain_be`, không gọi trực tiếp `certchain_ai`.

Yêu cầu chính:

```text
Node.js 20+
Next.js 14
React 18
```

Chạy local:

```bash
cd /Users/dtp03/Documents/final_project/certchain_fe
npm install
cp .env.example .env.local
npm run dev
```

Biến môi trường:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
```

Build production:

```bash
npm run build
npm run start
```

Route chính:

```text
/verify            Public certificate verification
/certificates/:id  Public certificate detail
/login             User login
/register          User register
/dashboard         Issuer dashboard
/admin             Platform admin
```

## 2. certchain_be

NestJS API điều phối nghiệp vụ phát hành, review, billing, public verify, tích hợp AI OCR, PostgreSQL và Solana.

Yêu cầu chính:

```text
Node.js 20+
PostgreSQL
Prisma
```

Chạy local:

```bash
cd /Users/dtp03/Documents/final_project/certchain_be
npm install
cp .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run start:dev
```

Biến môi trường quan trọng:

```env
PORT=4000
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/certchain_db?schema=public"
JWT_ACCESS_SECRET="..."
JWT_REFRESH_SECRET="..."
PUBLIC_VERIFY_TOKEN_SECRET="..."
APP_BASE_URL="http://localhost:3000"

AI_OCR_BASE_URL="http://localhost:8000"
AI_OCR_VERIFY_PATH="/api/v1/ocr/verify-data"
AI_OCR_TIMEOUT_MS=120000
UPLOAD_DIR="uploads"

SOLANA_CLUSTER=devnet
SOLANA_RPC_URL="https://api.devnet.solana.com"
SOLANA_PROGRAM_ID="9rxjfThnqgj1hy74ZxjG3eyJv3npoYv7dbz283wzAKqf"
SOLANA_ISSUER_KEYPAIR_PATH="~/.config/solana/id.json"
```

Endpoint chính:

```text
POST /auth/login
POST /auth/register
GET  /auth/profile

GET   /certificates
POST  /certificates
POST  /certificates/ocr-preview
POST  /certificates/:id/upload
POST  /certificates/:id/ocr
PATCH /certificates/:id/ocr-review
POST  /certificates/:id/submit
POST  /certificates/:id/finalize
POST  /certificates/:id/revoke

POST /verify/upload
```

## 3. certchain_sc

Anchor/Solana program lưu trạng thái phát hành chứng chỉ bằng hash SHA-256 do backend/AI tạo ra.

Thông tin program:

```text
Program name: cert_registry
Network: Solana Devnet
Program ID: 9rxjfThnqgj1hy74ZxjG3eyJv3npoYv7dbz283wzAKqf
Anchor: 0.32.1
```

Yêu cầu môi trường:

```bash
solana --version
anchor --version
node --version
yarn --version
```

Build:

```bash
cd /Users/dtp03/Documents/final_project/certchain_sc
yarn install
NO_DNA=1 anchor build
```

Test local:

```bash
NO_DNA=1 anchor test
```

Deploy devnet:

```bash
cd /Users/dtp03/Documents/final_project/certchain_sc
solana config set --url devnet
solana config set --keypair ~/.config/solana/id.json
solana balance -u devnet
NO_DNA=1 anchor build
NO_DNA=1 anchor deploy --provider.cluster devnet --provider.wallet ~/.config/solana/id.json
```

Nếu ví devnet thiếu SOL:

```bash
solana airdrop 2 -u devnet
solana balance -u devnet
```

Sau khi deploy, nếu interface smart contract thay đổi thì cập nhật IDL backend đang import:

```text
certchain_be/src/infrastructures/solana/idl/cert-registry.idl.ts
```

File này đang export `certRegistryIdl` dạng TypeScript từ IDL Anchor. Sau đó cập nhật backend `.env` cho khớp program vừa deploy:

```env
SOLANA_CLUSTER=devnet
SOLANA_RPC_URL="https://api.devnet.solana.com"
SOLANA_PROGRAM_ID="9rxjfThnqgj1hy74ZxjG3eyJv3npoYv7dbz283wzAKqf"
SOLANA_ISSUER_KEYPAIR_PATH="~/.config/solana/id.json"
```

Instruction on-chain chính:

```text
initialize_issuer
issue_certificate
revoke_certificate
update_metadata_uri
```

## 4. certchain_ai

FastAPI service cho OCR, chuẩn hóa text chứng chỉ, tạo SHA-256 hash, đọc QR payload và optional Gemini structured extraction.

Yêu cầu chính:

```text
Python 3.10 hoặc 3.11
FastAPI + Uvicorn
PaddleOCR / PaddlePaddle
PyMuPDF
OpenCV / Pillow
```

Setup:

```bash
cd /Users/dtp03/Documents/final_project/certchain_ai
python3.11 -m venv .venv-ocr
source .venv-ocr/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
```

Chạy API:

```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Health check:

```bash
curl http://localhost:8000/health
```

Test OCR:

```bash
curl -X POST "http://localhost:8000/api/v1/ocr/verify-data" \
  -F "file=@dataset/testing_data/images/82092117.png"
```

Biến môi trường quan trọng:

```env
API_PREFIX="/api/v1"
PADDLE_LANG="en"
MAX_UPLOAD_MB=25
GEMINI_API_KEY=
GEMINI_API_KEYS=
GEMINI_MODEL=gemini-2.5-flash
```

Endpoint:

```text
GET  /health
POST /api/v1/ocr/verify-data
```

Response OCR gồm các trường chính:

```text
ocr_text
normalized_text
canonical_string
hash
ocr_items
qr_payload
structured_fields
structured_data
```

Training notebook:

```text
notebooks/kaggle_paddleocr_train.ipynb
```

Metric dùng cho báo cáo:

```text
Recognition: acc, norm_edit_dis
Detection: precision, recall, hmean
```

## Checklist chạy end-to-end

```bash
# Terminal 1: AI OCR
cd /Users/dtp03/Documents/final_project/certchain_ai
source .venv-ocr/bin/activate
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Terminal 2: Backend
cd /Users/dtp03/Documents/final_project/certchain_be
npm run start:dev

# Terminal 3: Frontend
cd /Users/dtp03/Documents/final_project/certchain_fe
npm run dev
```

Kiểm tra nhanh:

```bash
curl http://localhost:8000/health
open http://localhost:4000/api/docs
open http://localhost:3000
```

## README chi tiết

Mỗi source vẫn có README riêng để xem chi tiết sâu hơn:

```text
certchain_fe/README.md
certchain_be/README.md
certchain_sc/README.md
certchain_ai/README.md
```
