-- CreateTable
CREATE TABLE "CertificatePromptTemplate" (
    "id" TEXT NOT NULL,
    "certificateType" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "promptText" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CertificatePromptTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CertificatePromptTemplate_certificateType_key" ON "CertificatePromptTemplate"("certificateType");

-- AddForeignKey
ALTER TABLE "CertificatePromptTemplate" ADD CONSTRAINT "CertificatePromptTemplate_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
