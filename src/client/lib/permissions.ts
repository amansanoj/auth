export const SCOPE_LABELS: Record<
  string,
  { category: "Identity" | "Application"; description: string }
> = {
  openid: { category: "Identity", description: "Verify your unique Auth user identifier" },
  profile: { category: "Identity", description: "Read your display name" },
  email: { category: "Identity", description: "Read your verified email address" },
  offline_access: {
    category: "Identity",
    description: "Maintain access while you are not actively using the application",
  },
  "inventory:read": {
    category: "Application",
    description: "Read electronics component inventory",
  },
  "inventory:write": {
    category: "Application",
    description: "Create and modify electronics component inventory",
  },
  "stock:read": { category: "Application", description: "Read stock levels and movements" },
  "stock:write": {
    category: "Application",
    description: "Adjust stock quantities and movements",
  },
  "projects:read": { category: "Application", description: "Read hardware projects and BOMs" },
  "projects:write": {
    category: "Application",
    description: "Create and update hardware projects",
  },
  "shopping:read": { category: "Application", description: "Read shopping lists" },
  "shopping:write": { category: "Application", description: "Modify shopping lists" },
};
