import type { ReactNode } from "react";
import { PageHeader } from "../../components/Account";

export function AdminLayout({
  title = "Administration",
  description = "Manage platform users, OAuth clients, protected resources, and policies.",
  action,
  children,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} action={action} />
      {children}
    </div>
  );
}
