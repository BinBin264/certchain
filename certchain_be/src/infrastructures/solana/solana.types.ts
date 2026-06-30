export interface IssueCertificateOnChainInput {
  certificateId: string;
  certificateHash: string;
  metadataUri: string;
  candidateRef: string;
  issuedAt: Date;
  issuerName: string;
  issuerCode: string;
}

export interface RevokeCertificateOnChainInput {
  certificateId: string;
  reason: string;
  revokedAt: Date;
}

export interface OnChainCertificateRecord {
  certificateId: string;
  certificateHash: string;
  metadataUri: string;
  candidateRef: string;
  issuedAt: Date;
  revoked: boolean;
  revokedAt: Date | null;
  revokeReason: string | null;
  issuerConfigAddress: string;
  certificateRecordAddress: string;
}

export interface BlockchainTransactionResult {
  network: string;
  programId: string;
  issuerWalletAddress: string;
  issuerConfigAddress: string;
  certificateRecordAddress: string;
  txSignature: string;
  explorerUrl: string;
}
