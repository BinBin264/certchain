import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class CreateSlotPurchaseDto {
  @ApiProperty({
    example: 'PRO',
    enum: ['STARTER', 'PRO', 'SCALE'],
    description: 'STARTER = $100 / 200 certs, PRO = $200 / 500 certs, SCALE = $500 / 1000 certs',
  })
  @IsIn(['STARTER', 'PRO', 'SCALE'])
  packageCode!: 'STARTER' | 'PRO' | 'SCALE';
}
