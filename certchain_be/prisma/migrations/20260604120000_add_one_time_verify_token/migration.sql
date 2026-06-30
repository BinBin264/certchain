CREATE TYPE "VerifyTokenStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'REVOKED');

ALTER TABLE "CertificateBlockchainRecord"
  ADD COLUMN "publicVerifyTokenHash" TEXT,
  ADD COLUMN "publicVerifyTokenStatus" "VerifyTokenStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "publicVerifyTokenIssuedAt" TIMESTAMP(3),
  ADD COLUMN "publicVerifyTokenConsumedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "CertificateBlockchainRecord_publicVerifyTokenHash_key"
  ON "CertificateBlockchainRecord"("publicVerifyTokenHash");
