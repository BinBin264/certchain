CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'EXPIRED', 'CANCELLED');

ALTER TABLE "Organization"
  ADD COLUMN "certificateSlotLimit" INTEGER NOT NULL DEFAULT 5;

CREATE TABLE "CertificateSlotPurchase" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "slots" INTEGER NOT NULL,
  "amountVnd" INTEGER NOT NULL,
  "paymentCode" TEXT NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "qrImageUrl" TEXT,
  "paidAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "sepayTransactionId" TEXT,
  "webhookPayload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CertificateSlotPurchase_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SePayWebhookTransaction" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT,
  "slotPurchaseId" TEXT,
  "sepayTransactionId" TEXT NOT NULL,
  "gateway" TEXT,
  "accountNumber" TEXT,
  "transferType" TEXT NOT NULL,
  "transferAmount" INTEGER NOT NULL,
  "content" TEXT,
  "referenceCode" TEXT,
  "transactionDate" TIMESTAMP(3),
  "rawPayload" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SePayWebhookTransaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CertificateSlotPurchase_paymentCode_key" ON "CertificateSlotPurchase"("paymentCode");
CREATE UNIQUE INDEX "SePayWebhookTransaction_sepayTransactionId_key" ON "SePayWebhookTransaction"("sepayTransactionId");

ALTER TABLE "CertificateSlotPurchase" ADD CONSTRAINT "CertificateSlotPurchase_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CertificateSlotPurchase" ADD CONSTRAINT "CertificateSlotPurchase_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SePayWebhookTransaction" ADD CONSTRAINT "SePayWebhookTransaction_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
