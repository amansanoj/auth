import type { Framework } from "fumadocs-core/framework";
import { useMemo } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

export const FUMADOCS_THEME_CONFIG = {
  enabled: true,
  attribute: "class" as const,
  defaultTheme: "system" as const,
  enableSystem: true,
  scriptProps: { type: "application/json" },
};

export const fumadocsFramework: Framework = {
  usePathname: () => useLocation().pathname,
  useParams: () => ({ slug: useParams().slug ?? "overview" }),
  useRouter() {
    const navigate = useNavigate();
    return useMemo(() => ({ push: navigate, refresh: () => navigate(0) }), [navigate]);
  },
  Link: ({ href, prefetch: _, ...props }) => <Link to={href ?? "/"} {...props} />,
};
