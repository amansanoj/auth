import { Desktop, Moon, Sun } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

type ThemeMode = "system" | "light" | "dark";

function applyThemeMode(mode: ThemeMode) {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
}

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "light" || saved === "dark" || saved === "system") return saved;
    } catch {}
    return "system";
  });

  useEffect(() => {
    applyThemeMode(mode);
    try {
      localStorage.setItem("theme", mode);
    } catch {}
  }, [mode]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (mode === "system") applyThemeMode("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [mode]);

  const options: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
    { value: "system", label: "System theme", icon: Desktop },
    { value: "light", label: "Light theme", icon: Sun },
    { value: "dark", label: "Dark theme", icon: Moon },
  ];

  return (
    <fieldset
      aria-label="Theme preference"
      className="m-0 inline-flex items-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--muted)] p-0.5"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => setMode(opt.value)}
            aria-label={opt.label}
            aria-pressed={active}
            title={opt.label}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-[calc(var(--radius)-2px)] transition-colors ${
              active
                ? "bg-[var(--background)] text-[var(--primary)] shadow-xs"
                : "text-[var(--muted-foreground)] hover:text-[var(--text)]"
            }`}
          >
            <Icon size={15} weight={active ? "fill" : "regular"} aria-hidden="true" />
          </button>
        );
      })}
    </fieldset>
  );
}
