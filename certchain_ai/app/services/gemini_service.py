from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from app.config import get_settings

ALLOWED_FIELDS = {
    "candidateFullName",
    "candidateCode",
    "certificateName",
    "certificateCode",
    "issuerName",
    "issueDate",
    "expiryDate",
    "score",
}

_key_cursor = 0


def extract_certificate_fields(
    ocr_text: str,
    certificate_type: str | None = None,
    prompt_template: str | None = None,
) -> tuple[dict[str, dict[str, Any]] | None, dict[str, Any] | None, str | None]:
    """Use Gemini to map OCR raw text into CertChain certificate fields.

    Gemini is optional. Missing API key or request errors return a non-fatal error
    string so the backend can fall back to deterministic rule-based extraction.
    """

    settings = get_settings()
    api_keys = rotate_api_keys(get_gemini_api_keys())
    text = ocr_text.strip()
    normalized_type = normalize_certificate_type(certificate_type)

    if not api_keys:
        return None, None, "GEMINI_API_KEY or GEMINI_API_KEYS is not configured"
    if not text:
        return None, None, "OCR text is empty"

    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [{"text": build_prompt(text, normalized_type, prompt_template)}],
            }
        ],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
        },
    }

    response_body: str | None = None
    errors: list[str] = []

    for index, api_key in enumerate(api_keys, start=1):
        endpoint = (
            f"{settings.gemini_base_url.rstrip('/')}/models/"
            f"{urllib.parse.quote(settings.gemini_model)}:generateContent"
            f"?key={urllib.parse.quote(api_key)}"
        )

        try:
            request = urllib.request.Request(
                endpoint,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=settings.gemini_timeout_seconds) as response:
                response_body = response.read().decode("utf-8")
            break
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            errors.append(f"key {index} HTTP {exc.code}: {detail[:220]}")
        except Exception as exc:  # noqa: BLE001 - keep OCR demo resilient
            errors.append(f"key {index}: {exc}")

    if response_body is None:
        return None, None, f"Gemini extraction failed for {len(api_keys)} key(s): {' | '.join(errors[-3:])}"

    try:
        data = json.loads(response_body)
        text_part = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = parse_json_text(text_part)
        core_fields = parsed.get("core_fields") if isinstance(parsed.get("core_fields"), dict) else parsed
        structured_data = parsed.get("structured_data") if isinstance(parsed.get("structured_data"), dict) else None

        if structured_data:
            structured_data = sanitize_json(structured_data)
            structured_data.setdefault("certificate_type", normalized_type)

        fields = normalize_structured_fields(core_fields)
        return fields or None, structured_data, None
    except Exception as exc:  # noqa: BLE001
        return None, None, f"Gemini response parse failed: {exc}"


def normalize_certificate_type(value: str | None) -> str:
    normalized = (value or "").strip().upper()
    return normalized or "GENERIC"


def get_gemini_api_keys() -> list[str]:
    settings = get_settings()
    raw_keys = [
        key.strip()
        for key in re.split(r"[,;\n\r]+", settings.gemini_api_keys or "")
        if key.strip()
    ]
    fallback_key = (settings.gemini_api_key or "").strip()
    if fallback_key:
        raw_keys.append(fallback_key)

    keys: list[str] = []
    seen: set[str] = set()
    for key in raw_keys:
        if key in seen:
            continue
        keys.append(key)
        seen.add(key)
    return keys


def rotate_api_keys(keys: list[str]) -> list[str]:
    global _key_cursor

    if len(keys) <= 1:
        return keys

    start = _key_cursor % len(keys)
    _key_cursor += 1
    return keys[start:] + keys[:start]


def build_prompt(ocr_text: str, certificate_type: str, prompt_template: str | None = None) -> str:
    if prompt_template and prompt_template.strip():
        return render_prompt_template(prompt_template, ocr_text, certificate_type)

    if certificate_type == "HSK":
        return build_hsk_prompt(ocr_text)
    if certificate_type == "TOEIC":
        return build_toeic_prompt(ocr_text)
    return build_generic_prompt(ocr_text)


def render_prompt_template(prompt_template: str, ocr_text: str, certificate_type: str) -> str:
    prompt = prompt_template.strip()
    has_ocr_placeholder = "{{OCR_TEXT}}" in prompt
    prompt = prompt.replace("{{OCR_TEXT}}", ocr_text)
    prompt = prompt.replace("{{CERTIFICATE_TYPE}}", certificate_type)

    if not has_ocr_placeholder:
        prompt = f"{prompt}\n\nOCR text:\n{ocr_text}"

    return prompt


def build_hsk_prompt(ocr_text: str) -> str:
    return f"""
You are extracting data from an HSK Chinese proficiency certificate.

Return ONLY valid JSON. Do not include markdown.
Return this object shape:
{{
  "certificate_type": "HSK",
  "structured_data": {{
    "certificate_type": "HSK",
    "level": number or null,
    "candidate_name": string or null,
    "gender": string or null,
    "nationality": string or null,
    "test_date": "YYYY-MM-DD" or null,
    "candidate_no": string or null,
    "admission_ticket_no": string or null,
    "scores": {{
      "listening": number or null,
      "reading": number or null,
      "total": number or null
    }},
    "passing_score": number or null,
    "issue_country": string or null,
    "issue_city": string or null,
    "validity_years": number or null,
    "qr_code": string or null,
    "director": string or null,
    "issuing_organization": string or null
  }},
  "core_fields": {{
    "candidateFullName": {{"value": string, "confidence": number}},
    "candidateCode": {{"value": string, "confidence": number}},
    "certificateName": {{"value": string, "confidence": number}},
    "certificateCode": {{"value": string, "confidence": number}},
    "issuerName": {{"value": string, "confidence": number}},
    "issueDate": {{"value": "YYYY-MM-DD", "confidence": number}},
    "score": {{"value": string, "confidence": number}}
  }}
}}

Mapping rules:
- candidateCode should prefer candidate_no / No. if available.
- certificateCode should prefer admission_ticket_no if available.
- certificateName should be "HSK Level <level>" when level is present.
- issuerName should be the issuing organization if visible; otherwise omit it.
- score should be the total score when present.
- Extract only information present in OCR text. Do not invent missing values.
- Normalize dates to YYYY-MM-DD when possible.
- Use null for unknown structured_data values. Omit unknown core_fields.

OCR text:
{ocr_text}
""".strip()


def build_toeic_prompt(ocr_text: str) -> str:
    return f"""
You are extracting data from a TOEIC certificate or score report.

Return ONLY valid JSON. Do not include markdown.
Return this object shape:
{{
  "certificate_type": "TOEIC",
  "structured_data": {{
    "certificate_type": "TOEIC",
    "candidate_name": string or null,
    "test_date": "YYYY-MM-DD" or null,
    "valid_until": "YYYY-MM-DD" or null,
    "identification_number": string or null,
    "listening_score": number or null,
    "reading_score": number or null,
    "total_score": number or null,
    "listening_abilities": [
      {{"ability": string, "percent_correct": number or null}}
    ],
    "reading_abilities": [
      {{"ability": string, "percent_correct": number or null}}
    ],
    "issuing_organization": string or null,
    "qr_code": string or null
  }},
  "core_fields": {{
    "candidateFullName": {{"value": string, "confidence": number}},
    "candidateCode": {{"value": string, "confidence": number}},
    "certificateName": {{"value": "TOEIC Certificate", "confidence": number}},
    "issuerName": {{"value": string, "confidence": number}},
    "issueDate": {{"value": "YYYY-MM-DD", "confidence": number}},
    "expiryDate": {{"value": "YYYY-MM-DD", "confidence": number}},
    "score": {{"value": string, "confidence": number}}
  }}
}}

Rules:
- Extract only information present in OCR text.
- Normalize dates to YYYY-MM-DD when possible.
- candidateCode and identification_number must use the Identification Number beside the candidate profile block, not footer codes like VN20010.
- issueDate must map from Test Date.
- expiryDate must map from Valid Until when visible.
- issuing_organization should prefer the specific issuer or official representative text visible on the certificate, such as "IIG Vietnam" or the official representative line, not just the TOEIC brand header.
- If both ETS and a more specific local representative are visible, prefer the more specific representative for issuing_organization and issuerName.
- listening_score must come from the LISTENING section's "Your score" value.
- reading_score must come from the READING section's "Your score" value.
- listening_score and reading_score must use the actual "Your score" values, not the scale endpoints like 5 or 495.
- score should be the total score when present.
- TOEIC certificates usually do not contain a certificate code. Do not copy candidateCode/identification_number into certificateCode.
- Extract the lower "ABILITIES MEASURED" percent values when visible.
- For listening_abilities, return exactly 4 items in this order: short spoken gist/context, extended spoken gist/context, details in short spoken texts, details in extended spoken texts. Use values like 93, 93, 80, 84 when visible.
- For reading_abilities, return exactly 5 items in this order: inferences, specific information, connect information across texts, vocabulary, grammar. Use values like 73, 57, 68, 75, 76 when visible.
- If an ability percent is unclear, use null. Do not invent percent values.
- Use null for unknown structured_data values. Omit unknown core_fields.

OCR text:
{ocr_text}
""".strip()


def build_generic_prompt(ocr_text: str) -> str:
    return f"""
You are extracting certificate metadata from OCR text.

Return ONLY valid JSON. Do not include markdown.
Use these exact field names:
- candidateFullName
- candidateCode
- certificateName
- certificateCode
- issuerName
- issueDate
- expiryDate
- score

For each field, return an object:
{{"value": string, "confidence": number}}

Rules:
- Extract only information present in the OCR text.
- Do not guess missing fields.
- Normalize dates to YYYY-MM-DD when possible.
- Preserve names and codes as they appear, but remove OCR line-break noise.
- If a field is unknown, omit it or set it to null.
- certificateName should be the title/name of the certificate or program, not a generic footer.
- issuerName should be the issuing organization.

OCR text:
{ocr_text}
""".strip()


def parse_json_text(value: str) -> dict[str, Any]:
    cleaned = value.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return json.loads(cleaned)


def normalize_structured_fields(parsed: dict[str, Any]) -> dict[str, dict[str, Any]]:
    result: dict[str, dict[str, Any]] = {}

    for field in ALLOWED_FIELDS:
        raw_value = parsed.get(field)
        if raw_value is None:
            continue

        if isinstance(raw_value, str):
            value = raw_value
            confidence = 0.75
        elif isinstance(raw_value, dict):
            value = str(raw_value.get("value") or "").strip()
            confidence = raw_value.get("confidence", 0.8)
        else:
            continue

        value = collapse_field_value(value)
        if not value:
            continue

        try:
            confidence_number = float(confidence)
        except (TypeError, ValueError):
            confidence_number = 0.8

        result[field] = {
            "value": value,
            "confidence": max(0.0, min(1.0, confidence_number)),
            "source": "gemini_text_extraction",
        }

    return result


def sanitize_json(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(key): sanitize_json(item) for key, item in value.items()}
    if isinstance(value, list):
        return [sanitize_json(item) for item in value]
    if isinstance(value, str):
        return collapse_field_value(value)
    return value


def collapse_field_value(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()
