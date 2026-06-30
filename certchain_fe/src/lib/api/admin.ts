import { apiFetch } from "@/lib/api/client"
import type { UserStatus } from "@/types/auth"

export interface AdminOrganizationRef {
  id: string
  name: string
  code: string
}

export interface AdminManager {
  id: string
  fullName: string
  email: string
  status: UserStatus
  lastLoginAt: string | null
  createdAt: string
  organization: (AdminOrganizationRef & {
    certificateSlotLimit?: number
    usersCount?: number
    certificatesCount?: number
    slotPurchasesCount?: number
  }) | null
}

export interface AdminPaymentPurchase {
  id: string
  organization: AdminOrganizationRef | null
  createdBy: {
    id: string
    fullName: string
    email: string
  } | null
  slots: number
  amountVnd: number
  paymentCode: string
  status: "PENDING" | "PAID" | "EXPIRED" | "CANCELLED"
  paidAt: string | null
  expiresAt: string | null
  sepayTransactionId: string | null
  createdAt: string
}

export interface AdminPaymentWebhook {
  id: string
  organization: AdminOrganizationRef | null
  slotPurchaseId: string | null
  sepayTransactionId: string
  gateway: string | null
  accountNumber: string | null
  transferType: string
  transferAmount: number
  content: string | null
  referenceCode: string | null
  transactionDate: string | null
  createdAt: string
}

export interface AdminSummary {
  stats: {
    organizations: number
    managers: number
    activeManagers: number
    disabledManagers: number
    staff: number
    certificates: number
    issuedCertificates: number
    pendingPayments: number
    paidPayments: number
    revenueVnd: number
    paidSlots: number
  }
  recentManagers: AdminManager[]
  recentPayments: AdminPaymentPurchase[]
}

export interface AdminPaymentsResponse {
  purchases: AdminPaymentPurchase[]
  webhooks: AdminPaymentWebhook[]
}

export interface AdminPromptTemplate {
  id: string
  certificateType: "GENERIC" | "HSK" | "TOEIC" | string
  displayName: string
  promptText: string
  defaultPromptText: string
  isActive: boolean
  updatedBy: {
    id: string
    fullName: string
    email: string
  } | null
  createdAt: string
  updatedAt: string
}

export interface AdminBlockchainStatus {
  cluster: string
  rpcUrl: string
  network: string
  programId: string
  issuerKeypairPath: string | null
  isConfigured: boolean
  hasLocalIssuerKeypair: boolean
  issuerWalletAddress: string
  walletBalanceLamports: number
  walletBalanceSol: number
  lowBalanceThresholdSol: number
  isLowBalance: boolean
  deployed: boolean
  programLamports: number
  walletExplorerUrl: string
  programExplorerUrl: string
}

export interface CreateAdminPromptPayload {
  certificateType: string
  displayName: string
  promptText: string
  isActive?: boolean
}

export function getAdminSummary(): Promise<AdminSummary> {
  return apiFetch<AdminSummary>("/admin/summary")
}

export function getAdminManagers(): Promise<AdminManager[]> {
  return apiFetch<AdminManager[]>("/admin/managers")
}

export function updateAdminManagerStatus(id: string, status: UserStatus): Promise<AdminManager> {
  return apiFetch<AdminManager>(`/admin/managers/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  })
}

export function getAdminPayments(): Promise<AdminPaymentsResponse> {
  return apiFetch<AdminPaymentsResponse>("/admin/payments")
}

export function getAdminBlockchainStatus(): Promise<AdminBlockchainStatus> {
  return apiFetch<AdminBlockchainStatus>("/admin/blockchain")
}

export function getAdminPrompts(): Promise<AdminPromptTemplate[]> {
  return apiFetch<AdminPromptTemplate[]>("/admin/prompts")
}

export function updateAdminPrompt(
  certificateType: string,
  payload: { promptText?: string; isActive?: boolean }
): Promise<AdminPromptTemplate> {
  return apiFetch<AdminPromptTemplate>(`/admin/prompts/${encodeURIComponent(certificateType)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

export function createAdminPrompt(payload: CreateAdminPromptPayload): Promise<AdminPromptTemplate> {
  return apiFetch<AdminPromptTemplate>("/admin/prompts", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}
