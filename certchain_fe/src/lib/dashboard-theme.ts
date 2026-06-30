import type { DashboardRole } from "@/types/dashboard"

export function getDashboardTheme(role: DashboardRole) {
  if (role === "MANAGER") {
    return {
      roleLabel: "Manager Console",
      sidebar: "border-red-900 bg-red-950",
      sidebarAccent: "text-red-200",
      sidebarActiveIcon: "text-red-200",
      topBar: "bg-red-700",
      eyebrow: "text-red-700",
      title: "text-red-950",
      link: "text-red-700 hover:text-red-900",
      avatar: "bg-red-700",
      button: "bg-red-700 text-white hover:bg-red-800",
      buttonSoft: "bg-red-50 text-red-700",
      ring: "hover:border-red-700/40",
      iconSoft: "bg-red-50 text-red-700",
      notify: "bg-red-500",
    }
  }

  return {
    roleLabel: "Staff Workspace",
    sidebar: "border-[#17386F] bg-[#0E2A58]",
    sidebarAccent: "text-sky-200",
    sidebarActiveIcon: "text-sky-200",
    topBar: "bg-[#133A7C]",
    eyebrow: "text-[#123B84]",
    title: "text-[#0F2D65]",
    link: "text-[#123B84] hover:text-[#0E2F66]",
    avatar: "bg-[#123B84]",
    button: "bg-[#133A7C] text-white hover:bg-[#0F316A]",
    buttonSoft: "bg-[#123B84]/10 text-[#123B84]",
    ring: "hover:border-[#133A7C]/40",
    iconSoft: "bg-[#123B84]/10 text-[#123B84]",
    notify: "bg-sky-500",
  }
}
