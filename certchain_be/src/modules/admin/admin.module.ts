import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/infrastructures/prisma/prisma.module';
import { SolanaModule } from 'src/infrastructures/solana/solana.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [PrismaModule, SolanaModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
