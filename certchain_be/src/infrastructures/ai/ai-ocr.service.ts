import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiOcrFileInput, AiOcrVerifyDataResponse } from './ai-ocr.types';

@Injectable()
export class AiOcrService {
  constructor(private config: ConfigService) {}

  async verifyData(file: AiOcrFileInput): Promise<AiOcrVerifyDataResponse> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Certificate file is required for AI OCR');
    }

    const baseUrl = this.config
      .get<string>('AI_OCR_BASE_URL', 'http://localhost:8000')
      .replace(/\/$/, '');
    const apiPath = this.config.get<string>('AI_OCR_VERIFY_PATH', '/api/v1/ocr/verify-data');
    const timeoutMs = this.config.get<number>('AI_OCR_TIMEOUT_MS', 120000);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const formData = new FormData();
      const blob = new Blob([file.buffer as unknown as BlobPart], {
        type: file.mimetype || 'application/octet-stream',
      });
      formData.append('file', blob, file.originalname || 'certificate');
      if (file.certificateType?.trim()) {
        formData.append('certificate_type', file.certificateType.trim());
      }
      if (file.promptTemplate?.trim()) {
        formData.append('prompt_template', file.promptTemplate.trim());
      }

      const response = await fetch(`${baseUrl}${apiPath}`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      const responseText = await response.text();
      if (!response.ok) {
        throw new ServiceUnavailableException(
          `AI OCR API ${response.status}: ${responseText || response.statusText}`,
        );
      }

      const data = JSON.parse(responseText) as AiOcrVerifyDataResponse;
      if (!data.success || !data.hash || !data.canonical_string) {
        throw new ServiceUnavailableException('AI OCR API returned an invalid response');
      }

      return data;
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof ServiceUnavailableException) {
        throw error;
      }

      const message = error instanceof Error ? error.message : String(error);
      throw new ServiceUnavailableException(`AI OCR request failed: ${message}`);
    } finally {
      clearTimeout(timeout);
    }
  }
}
