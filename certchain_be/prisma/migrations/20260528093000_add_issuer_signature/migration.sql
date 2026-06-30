ALTER TABLE "CertificateBlockchainRecord"
  ADD COLUMN "issuerSignature" TEXT,
  ADD COLUMN "signaturePayload" JSONB,
  ADD COLUMN "signatureAlgorithm" TEXT;
