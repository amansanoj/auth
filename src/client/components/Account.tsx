import { type ReactNode, useCallback, useEffect, useState } from "react";
import { dateLabel } from "../lib/presentation";
import { Alert, Button } from "./ui";

export function PageHeader({
  title,
  description,
  action,
}: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {description && <p className="description">{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function Timestamp({ value, short = false }: { value: string; short?: boolean }) {
  return (
    <time dateTime={value} title={dateLabel(value)}>
      {dateLabel(value, !short)}
    </time>
  );
}
export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p className="description">{children}</p>
    </div>
  );
}
export function useAccount<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => setRefresh((n) => n + 1), []);
  // Ignore completions from a previous request after navigation or refresh.
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh triggers a new request for the same URL.
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch(path, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result = (await response.json()) as T;
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Couldn’t load these details. Check your connection or sign in again.");
      });
    return () => controller.abort();
  }, [path, refresh]);
  const pending = error ? (
    <Alert variant="destructive">
      {error}
      <Button type="button" variant="outline" size="sm" className="mt-2 block" onClick={reload}>
        Try again
      </Button>
    </Alert>
  ) : !data ? (
    <output className="description">Loading account details…</output>
  ) : null;
  return { data, reload, pending };
}
