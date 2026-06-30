import { ApiPropertyOptional } from '@nestjs/swagger';

export class SePayWebhookDto {
  @ApiPropertyOptional({ example: 1757058220 })
  timestamp?: number;

  @ApiPropertyOptional({ example: 'ORDER_PAID' })
  notification_type?: string;

  @ApiPropertyOptional()
  order?: {
    id?: string;
    order_id?: string;
    order_status?: string;
    order_currency?: string;
    order_amount?: string | number;
    order_invoice_number?: string;
    order_description?: string;
  };

  @ApiPropertyOptional()
  transaction?: {
    id?: string;
    transaction_id?: string;
    transaction_type?: string;
    transaction_date?: string;
    transaction_status?: string;
    transaction_amount?: string | number;
    transaction_currency?: string;
  };

  @ApiPropertyOptional({ example: 92704 })
  id?: number | string;

  @ApiPropertyOptional({ example: 'Vietcombank' })
  gateway?: string;

  @ApiPropertyOptional({ example: '2024-07-02 11:08:33' })
  transactionDate?: string;

  @ApiPropertyOptional({ example: '1017588888' })
  accountNumber?: string;

  @ApiPropertyOptional({ example: 'CCS8E5C2A1B' })
  code?: string;

  @ApiPropertyOptional({ example: 'CCS8E5C2A1B chuyen tien' })
  content?: string;

  @ApiPropertyOptional({ example: 'in' })
  transferType?: string;

  @ApiPropertyOptional({ example: 500000 })
  transferAmount?: number | string;

  @ApiPropertyOptional({ example: 'FT24012345678' })
  referenceCode?: string;
}
