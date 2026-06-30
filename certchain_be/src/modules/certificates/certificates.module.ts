import { Module } from '@nestjs/common';
import { AiOcrModule } from 'src/infrastructures/ai/ai-ocr.module';
import { BillingModule } from 'src/modules/billing/billing.module';
import { PrismaModule } from 'src/infrastructures/prisma/prisma.module';
import { SolanaModule } from 'src/infrastructures/solana/solana.module';
import { CertificatesController } from './certificates.controller';
import { CertificatesPublicController } from './certificates-public.controller';
import { CertificatesService } from './certificates.service';

@Module({
  imports: [PrismaModule, SolanaModule, AiOcrModule, BillingModule],
  controllers: [CertificatesController, CertificatesPublicController],
  providers: [CertificatesService],
})
export class CertificatesModule {}
