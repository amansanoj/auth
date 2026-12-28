import { configureBoneyard } from "boneyard-js/react";
import "../bones/registry";

configureBoneyard({
  color: "#e6e6e6",
  shimmerColor: "#f2f2f2",
  darkColor: "#1d1d21",
  darkShimmerColor: "#2c2c32",
  animate: "shimmer",
  transition: 200,
  select: "viewport",
});

export function routeBoneName(pathname: string): string {
  if (pathname === "/") return "account-overview";
  if (pathname === "/profile") return "account-profile";
  if (pathname === "/security") return "account-security";
  if (pathname === "/sessions") return "account-sessions";
  if (pathname === "/applications") return "account-applications";
  if (pathname === "/activity") return "account-activity";
  if (pathname === "/admin") return "admin-overview";
  if (pathname === "/admin/users") return "admin-users";
  if (/^\/admin\/users\/[^/]+$/.test(pathname)) return "admin-user-detail";
  if (pathname === "/admin/clients") return "admin-clients";
  if (pathname === "/admin/resources") return "admin-resources";
  if (pathname === "/admin/invitations") return "admin-invitations";
  if (pathname === "/admin/audit") return "admin-audit";
  if (pathname === "/admin/settings") return "admin-settings";
  if (pathname === "/consent") return "oauth-consent";
  return "account-overview";
}
