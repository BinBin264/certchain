export interface AiOcrFileInput {
  buffer: Buffer;
  originalname?: string;
  mimetype?: string;
  certificateType?: string;
  promptTemplate?: string;
}

export interface AiOcrItem {
  text: string;
  confidence: number;
  box: number[][];
}

export interface AiOcrStructuredField {
  value: string;
  confidence: number;
  source: string;
}

export interface AiOcrVerifyDataResponse {
  success: boolean;
  file_type: 'image' | 'pdf';
  ocr_text: string;
  normalized_text: string;
  ocr_items: AiOcrItem[];
  canonical_string: string;
  hash: string;
  qr_payload?: string | null;
  certificate_type?: string | null;
  structured_fields?: Record<string, AiOcrStructuredField | null> | null;
  structured_data?: Record<string, unknown> | null;
  structured_fields_source?: string | null;
  structured_fields_error?: string | null;
  message: string;
}
