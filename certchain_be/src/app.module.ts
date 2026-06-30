import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AuthModule } from 'src/modules/auth/auth.module';
import { AdminModule } from 'src/modules/admin/admin.module';
import { BlockchainModule } from 'src/modules/blockchain/blockchain.module';
import { BillingModule } from 'src/modules/billing/billing.module';
import { CertificatesModule } from 'src/modules/certificates/certificates.module';
import { DashboardModule } from 'src/modules/dashboard/dashboard.module';
import { PrismaModule } from 'src/infrastructures/prisma/prisma.module';
import { UsersModule } from 'src/modules/users/users.module';
import { VerifyModule } from 'src/modules/verify/verify.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AdminModule,
    AuthModule,
    BlockchainModule,
    BillingModule,
    DashboardModule,
    UsersModule,
    CertificatesModule,
    VerifyModule,
  ],
})
export class AppModule {}
