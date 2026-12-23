import { Eye, EyeSlash } from "@phosphor-icons/react";
import { type InputHTMLAttributes, useState } from "react";
import { Input } from "../../components/ui";

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeSlash : Eye;
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className="pr-12" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-controls={props.id}
        className="absolute top-1/2 right-0 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[var(--radius)] text-[var(--muted-foreground)] hover:text-[var(--text)]"
      >
        <Icon size={17} aria-hidden="true" />
      </button>
    </div>
  );
}
