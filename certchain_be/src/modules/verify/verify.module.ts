import { Module } from '@nestjs/common';
import { AiOcrModule } from 'src/infrastructures/ai/ai-ocr.module';
import { PrismaModule } from 'src/infrastructures/prisma/prisma.module';
import { SolanaModule } from 'src/infrastructures/solana/solana.module';
import { VerifyController } from './verify.controller';
import { VerifyService } from './verify.service';

@Module({
  imports: [PrismaModule, SolanaModule, AiOcrModule],
  controllers: [VerifyController],
  providers: [VerifyService],
})
export class VerifyModule {}
