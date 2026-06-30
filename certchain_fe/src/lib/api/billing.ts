import { apiFetch } from "@/lib/api/client"

export type SlotPurchaseStatus = "PENDING" | "PAID" | "EXPIRED" | "CANCELLED"

export interface SlotPurchaseGatewayField {
  name: string
  value: string
}

export interface SlotPurchaseGatewayCheckout {
  provider: "SEPAY_GATEWAY"
  paymentMethod: "BANK_TRANSFER" | "CARD" | "NAPAS_BANK_TRANSFER" | string
  actionUrl: string
  fields: SlotPurchaseGatewayField[]
}

export interface SlotPurchase {
  id: string
  slots: number
  packageCode: string | null
  amountVnd: number
  paymentCode: string
  status: SlotPurchaseStatus
  qrImageUrl: string | null
  gatewayCheckout: SlotPurchaseGatewayCheckout | null
  paidAt: string | null
  expiresAt: string | null
  createdAt: string
}

export interface SlotPackage {
  code: "STARTER" | "PRO" | "SCALE"
  name: string
  amountUsd: number
  amountVnd: number
  slots: number
}

export interface BillingSlotSummary {
  totalSlots: number
  usedSlots: number
  remainingSlots: number
  pendingPurchases: number
  usdToVndRate: number
  packages: SlotPackage[]
  recentPurchases: SlotPurchase[]
}

export function getBillingSlotSummary(): Promise<BillingSlotSummary> {
  return apiFetch<BillingSlotSummary>("/billing/slots")
}

export function createSlotPurchase(packageCode: SlotPackage["code"]): Promise<SlotPurchase> {
  return apiFetch<SlotPurchase>("/billing/slot-purchases", {
    method: "POST",
    body: JSON.stringify({ packageCode }),
  })
}

export function confirmSandboxSlotPurchase(paymentCode: string): Promise<SlotPurchase> {
  return apiFetch<SlotPurchase>(
    `/billing/slot-purchases/${encodeURIComponent(paymentCode)}/sandbox-confirm`,
    {
      method: "POST",
    }
  )
}
