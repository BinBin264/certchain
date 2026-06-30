# CertChain AI

FastAPI service for OCR, certificate text normalization, full-text SHA-256 hashing, QR payload decoding, and optional Gemini field extraction.

This service is called by `certchain_be`; it does not call the backend directly.

## Stack

- Python 3.10 or 3.11 recommended
- FastAPI + Uvicorn
- PaddleOCR / PaddlePaddle
- PyMuPDF for PDF page conversion
- OpenCV / Pillow for image handling
- Gemini API for optional structured field extraction

## Runtime Flow

```text
Image/PDF certificate
-> OCR with PaddleOCR
-> rebuild full OCR text
-> normalize whitespace/case
-> SHA-256 hash of canonical text
-> decode QR payload if present
-> optional Gemini structured extraction
-> JSON response for backend
```

The hash is the fingerprint used by the backend when issuing or verifying a certificate on-chain.

## API

Default local service:

```text
http://localhost:8000
```

Endpoints:

```text
GET  /health
POST /api/v1/ocr/verify-data
```

`POST /api/v1/ocr/verify-data` accepts multipart form data:

```text
file: image or PDF certificate
certificate_type: optional, e.g. TOEIC, HSK, GENERIC
prompt_template: optional Gemini extraction prompt
```

Response includes:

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

## Setup

```bash
cd /Users/dtp03/Documents/final_project/certchain_ai
python3.11 -m venv .venv-ocr
source .venv-ocr/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
```

Run the API:

```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Health check:

```bash
curl http://localhost:8000/health
```

OCR test:

```bash
curl -X POST "http://localhost:8000/api/v1/ocr/verify-data" \
  -F "file=@dataset/testing_data/images/82092117.png"
```

## Environment

See `.env.example`.

Important variables:

```text
API_PREFIX=/api/v1
PADDLE_LANG=en
MAX_UPLOAD_MB=25
GEMINI_API_KEY=
GEMINI_API_KEYS=
GEMINI_MODEL=gemini-2.5-flash
```

Gemini is optional. If no key is configured, OCR and hashing still run; structured extraction returns a non-fatal error field.

## Training Dataset

The included dataset is word-level OCR data:

```text
dataset/
  training_data/
    images/
    annotations/
  testing_data/
    images/
    annotations/
```

Each annotation contains entities with `words`; training uses only:

```text
word.box
word.text
```

The layout labels such as `question`, `answer`, `header`, and `other` are not used for OCR training.

## Kaggle Training Notebook

Use:

```text
notebooks/kaggle_paddleocr_train.ipynb
```

It trains PaddleOCR in two separate stages:

```text
COMPONENT = "rec"  # text recognition
COMPONENT = "det"  # text detection
```

Preprocessing converts raw annotations into PaddleOCR format:

```text
det/train_label.txt
det/test_label.txt
rec/train_label.txt
rec/test_label.txt
```

Report metrics:

```text
Recognition: acc, norm_edit_dis
Detection: precision, recall, hmean
```

## Backend Integration

Set the backend variable:

```text
AI_OCR_BASE_URL=http://localhost:8000
AI_OCR_VERIFY_PATH=/api/v1/ocr/verify-data
```

Backend upload/review/finalize and public verification call this AI service to compute the OCR hash.
