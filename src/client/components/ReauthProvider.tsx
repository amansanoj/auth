import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Alert, Button, Input, Label, Modal } from "./ui";

function isReauthRequiredPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const record = payload as Record<string, unknown>;
  if (record.code === "REAUTH_REQUIRED") return true;
  if (typeof record.error === "string" && /recent authentication required/i.test(record.error)) {
    return true;
  }
  if (
    typeof record.message === "string" &&
    /recent authentication required/i.test(record.message)
  ) {
    return true;
  }
  return false;
}

export function ReauthProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const nativeFetchRef = useRef<typeof window.fetch | null>(null);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    const nativeFetch = window.fetch.bind(window);
    nativeFetchRef.current = nativeFetch;

    const requestReauth = () => {
      if (inFlightRef.current) return inFlightRef.current;
      const promise = new Promise<boolean>((resolve) => {
        resolverRef.current = resolve;
        setPassword("");
        setError("");
        setBusy(false);
        setOpen(true);
      });
      inFlightRef.current = promise;
      return promise;
    };

    const wrappedFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const requestUrl = new URL(
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
        window.location.origin,
      );
      const isSameOriginApi =
        requestUrl.origin === window.location.origin &&
        requestUrl.pathname.startsWith("/api/") &&
        requestUrl.pathname !== "/api/account/reauth";

      const retryInput: RequestInfo | URL =
        isSameOriginApi && input instanceof Request && input.body !== null
          ? (input.clone() as unknown as RequestInfo)
          : input;

      const response = await nativeFetch(input, init);
      if (!isSameOriginApi || response.status !== 403) {
        return response;
      }

      const payload = await response
        .clone()
        .json()
        .catch(() => null);
      if (!isReauthRequiredPayload(payload)) {
        return response;
      }

      const confirmed = await requestReauth();
      if (!confirmed) {
        return response;
      }

      return nativeFetch(retryInput, init);
    };

    window.fetch = Object.assign(wrappedFetch, nativeFetch) as typeof window.fetch;

    return () => {
      window.fetch = nativeFetch;
      if (resolverRef.current) {
        resolverRef.current(false);
        resolverRef.current = null;
        inFlightRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const el = document.getElementById("reauth-password");
      if (el instanceof HTMLInputElement) el.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const finish = (confirmed: boolean) => {
    setOpen(false);
    setPassword("");
    setError("");
    setBusy(false);
    const resolve = resolverRef.current;
    resolverRef.current = null;
    inFlightRef.current = null;
    resolve?.(confirmed);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError("");
    try {
      const fetchFn = nativeFetchRef.current ?? window.fetch.bind(window);
      const res = await fetchFn("/api/account/reauth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "Incorrect password.");
        setBusy(false);
        return;
      }
      finish(true);
    } catch {
      setError("Could not verify your password. Try again.");
      setBusy(false);
    }
  };

  return (
    <>
      {children}
      <Modal
        open={open}
        onClose={() => {
          if (!busy) finish(false);
        }}
        title="Confirm your password"
        description="Enter your password to continue with this action."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Alert variant="destructive">{error}</Alert>}
          <div>
            <Label htmlFor="reauth-password">Password</Label>
            <Input
              id="reauth-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={busy}
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => finish(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !password}>
              {busy ? "Verifying…" : "Confirm"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
