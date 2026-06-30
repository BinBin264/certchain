import type {
  BlockchainActivityItem,
  DashboardNavItem,
  DashboardQuickAction,
  DashboardRole,
  IssuerDashboardData,
} from "@/types/dashboard"

export const dashboardSidebarItems: DashboardNavItem[] = [
  { label: "Dashboard", href: "/dashboard", roles: ["STAFF", "MANAGER"] },
  {
    label: "Certificates",
    href: "/dashboard/certificates",
    roles: ["STAFF", "MANAGER"],
  },
  {
    label: "Create Certificate",
    href: "/dashboard/certificates/new",
    roles: ["STAFF"],
  },
  {
    label: "OCR Review",
    href: "/dashboard/certificates",
    roles: ["STAFF"],
  },
  {
    label: "Billing / Slots",
    href: "/dashboard/billing",
    roles: ["MANAGER"],
  },
  {
    label: "Staff Management",
    href: "/dashboard/users",
    roles: ["MANAGER"],
  },
  { label: "Settings", href: "/dashboard/settings", roles: ["STAFF", "MANAGER"] },
]

const quickActions: DashboardQuickAction[] = [
  {
    label: "Create New Certificate",
    description: "Create a draft certificate record before uploading files.",
    href: "/dashboard/certificates/new",
    roles: ["STAFF"],
  },
  {
    label: "Upload Certificate File",
    description: "Upload PDF/image files for OCR extraction and validation.",
    href: "/dashboard/certificates",
    roles: ["STAFF"],
  },
  {
    label: "Review OCR Results",
    description: "Review extracted fields and correct recognition mismatches.",
    href: "/dashboard/certificates",
    roles: ["STAFF"],
  },
  {
    label: "Review / Finalize Certificates",
    description: "Review submitted certificates or finalize approved records on Solana.",
    href: "/dashboard/certificates",
    roles: ["MANAGER"],
  },
  {
    label: "Buy Certificate Slots",
    description: "Purchase certificate issuance slots before finalizing more records.",
    href: "/dashboard/billing",
    roles: ["MANAGER"],
  },
  {
    label: "Manage Staff",
    description: "Create staff accounts, reset passwords, and disable accounts if needed.",
    href: "/dashboard/users",
    roles: ["MANAGER"],
  },
]

const blockchainActivities: BlockchainActivityItem[] = [
  {
    certificateId: "CC-2026-0184",
    txHash: "7x2PFJvE9KXwB6mc5f8rQ7K1fPwn3kRdfm4Y6AsQzP8n",
    status: "CONFIRMED",
    timestamp: "2026-04-15 08:41",
  },
  {
    certificateId: "CC-2026-0179",
    txHash: "8NzXm4qT4h4LF3EJj8vP4adCYb2N4dvN7ZGQ34N3n5kR",
    status: "PENDING",
    timestamp: "2026-04-15 08:20",
  },
  {
    certificateId: "CC-2026-0174",
    txHash: "3XQm9pVn2q8KzP8hY7R2qD1nB4cM5zN6dE8rJ1xQ9pT3",
    status: "FAILED",
    timestamp: "2026-04-15 07:58",
  },
]

export const issuerDashboardMock: IssuerDashboardData = {
  organizationName: "CertChain Training Center",
  role: "MANAGER",
  stats: [
    { label: "Total Certificates", value: 2842, delta: "+4.8%", accent: "navy" },
    { label: "Pending OCR Review", value: 61, delta: "-2.1%", accent: "gray" },
    { label: "Pending Approval", value: 23, delta: "+1.2%", accent: "gray" },
    { label: "Issued Certificates", value: 2589, delta: "+6.3%", accent: "green" },
    { label: "Revoked Certificates", value: 14, delta: "0%", accent: "gray" },
    { label: "Verification Requests", value: 9132, delta: "+12.4%", accent: "navy" },
  ],
  quickActions,
  recentCertificates: [
    {
      id: "CC-2026-0186",
      candidateName: "Nguyen Minh Chau",
      certificateName: "Advanced Blockchain Engineering",
      status: "PENDING_OCR",
      issuedDate: "2026-04-15",
      blockchainStatus: "PENDING",
    },
    {
      id: "CC-2026-0185",
      candidateName: "Tran Duc Khang",
      certificateName: "Smart Contract Security",
      status: "PENDING_APPROVAL",
      issuedDate: "2026-04-15",
      blockchainStatus: "PENDING",
    },
    {
      id: "CC-2026-0184",
      candidateName: "Le Hoang My",
      certificateName: "Web3 Product Management",
      status: "ISSUED",
      issuedDate: "2026-04-14",
      blockchainStatus: "CONFIRMED",
    },
    {
      id: "CC-2026-0183",
      candidateName: "Pham Gia Huy",
      certificateName: "Solana On-chain Development",
      status: "ISSUING",
      issuedDate: "2026-04-14",
      blockchainStatus: "PENDING",
    },
    {
      id: "CC-2026-0182",
      candidateName: "Vo Thanh Truc",
      certificateName: "Blockchain Compliance",
      status: "REVOKED",
      issuedDate: "2026-04-13",
      blockchainStatus: "CONFIRMED",
    },
  ],
  approvalQueue: [
    {
      id: "CC-2026-0185",
      candidateName: "Tran Duc Khang",
      submittedBy: "Staff - Nguyen Quoc Bao",
      submittedTime: "9 mins ago",
    },
    {
      id: "CC-2026-0181",
      candidateName: "Do Thi Lan Anh",
      submittedBy: "Staff - Hoang Gia Linh",
      submittedTime: "22 mins ago",
    },
    {
      id: "CC-2026-0179",
      candidateName: "Bui Thanh Son",
      submittedBy: "Staff - Le Ngoc Trinh",
      submittedTime: "34 mins ago",
    },
  ],
  blockchainActivities,
  verificationAnalytics: {
    totalRequests: 9132,
    validVerifications: 8740,
    invalidOrMismatch: 267,
    revokedChecks: 125,
  },
}

export function getRoleAwareQuickActions(role: DashboardRole) {
  return quickActions.filter((item) => item.roles.includes(role))
}

export function getRoleAwareSidebarItems(role: DashboardRole) {
  return dashboardSidebarItems.filter((item) => item.roles.includes(role))
}

export function getRecentBlockchainActivities(limit = 3) {
  return blockchainActivities.slice(0, limit)
}
