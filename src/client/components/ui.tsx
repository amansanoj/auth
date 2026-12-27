import {
  CaretRight,
  Check,
  CheckCircle,
  Copy,
  Info,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import {
  type ButtonHTMLAttributes,
  type ComponentProps,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive"
  | "destructive-outline";

export type ButtonSize = "sm" | "md";

export function buttonClass({
  variant = "primary",
  size = "md",
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  const base =
    "inline-flex items-center justify-center gap-2 font-medium rounded-md transition-colors duration-150 disabled:opacity-50 disabled:pointer-events-none cursor-pointer text-center focus-visible:outline-2 focus-visible:outline-fd-ring focus-visible:outline-offset-2";
  const sizes: Record<ButtonSize, string> = {
    sm: "min-h-9 px-3 text-sm",
    md: "min-h-10 px-4 text-sm",
  };
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-fd-primary text-fd-primary-foreground hover:bg-fd-primary/85 active:bg-fd-primary/80",
    secondary:
      "border border-fd-border bg-fd-secondary text-fd-secondary-foreground hover:bg-fd-accent hover:text-fd-accent-foreground",
    outline:
      "border border-fd-border bg-fd-background text-fd-foreground hover:bg-fd-accent hover:text-fd-accent-foreground",
    ghost: "text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground",
    destructive:
      "bg-[var(--destructive)] text-[var(--destructive-foreground)] hover:opacity-90 active:opacity-80",
    "destructive-outline":
      "border border-[var(--destructive)]/40 bg-transparent text-[var(--destructive)] hover:bg-[var(--destructive)]/10 active:bg-[var(--destructive)]/15",
  };
  return `${base} ${sizes[size]} ${variants[variant]} ${className}`.trim();
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button className={buttonClass({ variant, size, className })} {...props}>
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <Link className={buttonClass({ variant, size, className })} {...props}>
      {children}
    </Link>
  );
}

const fieldBase =
  "w-full rounded-md border border-fd-border bg-fd-background px-3 text-sm text-fd-foreground placeholder:text-fd-muted-foreground transition-colors duration-150 hover:border-fd-muted-foreground/40 focus-visible:outline-2 focus-visible:outline-fd-ring focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:opacity-50";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`min-h-10 py-2 ${fieldBase} ${className}`} {...props} />;
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`min-h-10 py-2 ${fieldBase} ${className}`} {...props} />;
}

export function Textarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`py-2.5 ${fieldBase} ${className}`} {...props} />;
}

export function Label({
  htmlFor,
  children,
  hint,
}: {
  htmlFor: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-sm font-medium text-fd-foreground">
        {children}
      </label>
      {hint && <span className="text-xs text-fd-muted-foreground">{hint}</span>}
    </div>
  );
}

export function Alert({
  variant = "info",
  children,
}: {
  variant?: "info" | "success" | "warning" | "destructive";
  children: ReactNode;
}) {
  const styles = {
    info: "border-[var(--info)]/30 bg-fd-card text-fd-foreground",
    success: "border-[var(--success)]/40 bg-fd-card text-fd-foreground",
    warning: "border-[var(--warning)]/40 bg-fd-card text-fd-foreground",
    destructive: "border-[var(--destructive)]/50 bg-fd-card text-[var(--destructive)]",
  }[variant];

  const Icon = variant === "success" ? CheckCircle : variant === "info" ? Info : WarningCircle;
  return (
    <div
      role={variant === "destructive" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${styles}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Badge({
  variant = "neutral",
  children,
}: {
  variant?: "neutral" | "primary" | "secondary" | "success" | "destructive";
  children: ReactNode;
}) {
  const styles = {
    neutral: "border-fd-border bg-fd-secondary text-fd-secondary-foreground",
    primary: "border-[var(--primary)]/30 bg-[var(--primary)]/10 text-fd-primary",
    secondary:
      "border-[var(--brand-gold-border)] bg-[var(--brand-gold-tint)] text-[var(--brand-gold-tint-ink)]",
    success: "border-[var(--success)]/30 bg-[var(--success)]/10 text-[var(--success)]",
    destructive:
      "border-[var(--destructive)]/30 bg-[var(--destructive)]/10 text-[var(--destructive)]",
  }[variant];

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${styles}`}
    >
      {children}
    </span>
  );
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [feedback, setFeedback] = useState("");

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("Copied");
    } catch {
      setFeedback("Copy failed. Select the text manually.");
    } finally {
      setTimeout(() => setFeedback(""), 3000);
    }
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={onCopy}>
      {feedback === "Copied" ? (
        <Check size={14} aria-hidden="true" />
      ) : (
        <Copy size={14} aria-hidden="true" />
      )}
      <span aria-live="polite">{feedback || label}</span>
    </Button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={dialogRef}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl border border-fd-border bg-fd-popover p-6 text-fd-popover-foreground shadow-lg backdrop:bg-black/50"
      aria-labelledby={id}
      aria-describedby={description ? `${id}-description` : undefined}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id={id} className="text-lg font-semibold">
            {title}
          </h2>
          {description && (
            <p id={`${id}-description`} className="mt-1 text-sm text-fd-muted-foreground">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fd-muted-foreground transition-colors duration-150 hover:bg-fd-accent hover:text-fd-accent-foreground cursor-pointer"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-4">{children}</div>
    </dialog>
  );
}

export function ConfirmButton({
  action,
  description,
  onConfirm,
  children,
  ...props
}: {
  action: string;
  description: string;
  onConfirm: () => Promise<void>;
  children: ReactNode;
} & Omit<Parameters<typeof Button>[0], "onClick">) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        {...props}
        aria-haspopup="dialog"
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        {children}
      </Button>
      <Modal
        title={`${action}?`}
        description={description}
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
      >
        {failed && (
          <Alert variant="destructive">
            Couldn’t complete this request. Refresh to check the current state before trying again.
          </Alert>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={confirm}>
            {busy ? "Working…" : action}
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function Disclosure({
  label,
  compact = false,
  children,
}: {
  label: string;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <details className={compact ? "disclosure disclosure-compact" : "disclosure"}>
      <summary className="disclosure-summary">
        <CaretRight size={14} weight="bold" className="disclosure-caret" aria-hidden="true" />
        <span>{label}</span>
      </summary>
      <div className="disclosure-panel">{children}</div>
    </details>
  );
}

export function PanelSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="panel divide-y divide-fd-border">
      {Array.from({ length: rows }, (_, i) => (
        <div key={`sk-${String(i)}`} className="panel-row">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-4 w-40 animate-pulse rounded bg-fd-muted" />
            <div className="h-3 w-56 animate-pulse rounded bg-fd-muted" />
          </div>
          <div className="h-8 w-20 animate-pulse rounded-md bg-fd-muted" />
        </div>
      ))}
    </div>
  );
}
