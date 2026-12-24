import { Desktop, Moon, Sun } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

type ThemeMode = "system" | "light" | "dark";

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "light" || saved === "dark" || saved === "system") return saved;
    } catch {}
    return "system";
  });

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key && event.key !== "theme") return;
      const next = event.newValue;
      setMode(next === "light" || next === "dark" ? next : "system");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const choose = (next: ThemeMode) => {
    setMode(next);
    try {
      localStorage.setItem("theme", next);
    } catch {}
    window.dispatchEvent(new CustomEvent("auth-theme", { detail: next }));
  };

  const options: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
    { value: "system", label: "System theme", icon: Desktop },
    { value: "light", label: "Light theme", icon: Sun },
    { value: "dark", label: "Dark theme", icon: Moon },
  ];

  return (
    <fieldset
      aria-label="Theme preference"
      className="m-0 inline-flex items-center gap-0.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--muted)]/60 p-0.5"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => choose(opt.value)}
            aria-label={opt.label}
            aria-pressed={active}
            title={opt.label}
            className={`inline-flex size-8 items-center justify-center rounded-[calc(var(--radius)-2px)] transition-colors duration-150 ${
              active
                ? "bg-[var(--background)] text-[var(--primary)] shadow-xs"
                : "text-[var(--muted-foreground)] hover:bg-[var(--background)]/50 hover:text-[var(--text)]"
            }`}
          >
            <Icon size={16} weight={active ? "fill" : "regular"} aria-hidden="true" />
          </button>
        );
      })}
    </fieldset>
  );
}
