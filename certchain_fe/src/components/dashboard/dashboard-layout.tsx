"use client"

import type { ReactNode } from "react"
import { useState } from "react"

import { Header } from "@/components/dashboard/header"
import { Sidebar } from "@/components/dashboard/sidebar"
import type { DashboardNavItem, DashboardRole } from "@/types/dashboard"

interface DashboardLayoutProps {
  title?: string
  organizationName: string
  role: DashboardRole
  sidebarItems: DashboardNavItem[]
  children: ReactNode
}

/**
 * Dashboard shell cho issuer side.
 *
 * Bao gồm:
 * - Sidebar điều hướng trái
 * - Top header bar
 * - Main content area
 * - Responsive sidebar (off-canvas trên tablet/mobile)
 */
export function DashboardLayout({
  title = "Dashboard",
  organizationName,
  role,
  sidebarItems,
  children,
}: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex min-h-screen bg-[#F4F7FB]">
      <Sidebar
        organizationName={organizationName}
        role={role}
        items={sidebarItems}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          title={title}
          organizationName={organizationName}
          role={role}
          onOpenSidebar={() => setSidebarOpen(true)}
        />
        <main className="flex-1 px-4 py-5 lg:px-6 lg:py-6">{children}</main>
      </div>
    </div>
  )
}
