import brandTokens from "@amansanoj/brand/tokens";
import { configureBoneyard } from "boneyard-js/react";
import "../bones/registry";

const { light, dark } = brandTokens.color.hex;

configureBoneyard({
  color: light.background["100"],
  shimmerColor: light.background["50"],
  darkColor: dark.background["900"],
  darkShimmerColor: dark.background["800"],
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
