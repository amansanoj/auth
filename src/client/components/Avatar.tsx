import { useState } from "react";

function initials(name: string, email?: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  if (parts[0]?.length) return parts[0].slice(0, 2).toUpperCase();
  return (email ?? "?").slice(0, 2).toUpperCase();
}

export function Avatar({
  name,
  email,
  image,
  size = "md",
  privileged = false,
}: {
  name: string;
  email?: string;
  image?: string | null;
  size?: "sm" | "md" | "lg";
  privileged?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const sizeClass = {
    sm: "size-8 text-xs",
    md: "size-11 text-sm",
    lg: "size-16 text-base",
  }[size];
  const ringClass = privileged ? "avatar-ring-privileged" : "";

  if (image && !failed) {
    return (
      <img
        src={image}
        alt={name}
        onError={() => setFailed(true)}
        className={`${sizeClass} ${ringClass} shrink-0 rounded-full border-2 border-[var(--brand-gold-border)] object-cover bg-fd-card`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} ${ringClass} flex shrink-0 items-center justify-center rounded-full border-2 border-[var(--brand-gold-border)] bg-fd-card font-semibold text-fd-primary`}
    >
      {initials(name, email)}
    </div>
  );
}
