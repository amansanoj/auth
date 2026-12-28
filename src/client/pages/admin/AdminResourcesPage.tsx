import { Plus } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, ConfirmButton, Input, Label, Modal } from "../../components/ui";
import { AdminLayout } from "./AdminLayout";

interface ResourceRow {
  id: string;
  identifier: string;
  name: string;
  allowedScopes: string[];
  accessTokenTtl: number | null;
  disabled: boolean | null;
  clientIds: string[];
}

interface ClientRow {
  clientId: string;
  name: string | null;
}

export function AdminResourcesPage() {
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "destructive"; text: string } | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ResourceRow | null>(null);

  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [scopesInput, setScopesInput] = useState("");
  const [ttl, setTtl] = useState(900);
  const [clientIds, setClientIds] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, cRes] = await Promise.all([
        fetch("/api/admin/resources", { cache: "no-store" }),
        fetch("/api/admin/clients", { cache: "no-store" }),
      ]);
      if (!rRes.ok || !cRes.ok) throw new Error();
      const r = (await rRes.json()) as { resources: ResourceRow[] };
      const c = (await cRes.json()) as { clients: ClientRow[] };
      setResources(r.resources);
      setClients(c.clients);
    } catch {
      setStatus({ type: "destructive", text: "Unable to load protected resources." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setIdentifier("");
    setScopesInput("");
    setTtl(900);
    setClientIds([]);
    setStatus(null);
    setModalOpen(true);
  };

  const openEdit = (r: ResourceRow) => {
    setEditing(r);
    setName(r.name);
    setIdentifier(r.identifier);
    setScopesInput(r.allowedScopes.join(" "));
    setTtl(r.accessTokenTtl ?? 900);
    setClientIds(r.clientIds ?? []);
    setStatus(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    const allowedScopes = scopesInput
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const url = editing
        ? `/api/admin/resources/${encodeURIComponent(editing.id)}`
        : "/api/admin/resources";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          identifier: identifier.trim(),
          allowedScopes,
          accessTokenTtl: Number(ttl),
          clientIds,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setStatus({ type: "destructive", text: json.error ?? "Failed to save resource." });
        return;
      }
      setModalOpen(false);
      setStatus({
        type: "success",
        text: editing ? `Updated ${name.trim()}.` : `Registered ${name.trim()}.`,
      });
      await loadAll();
    } catch {
      setStatus({ type: "destructive", text: "Request failed." });
    } finally {
      setSaving(false);
    }
  };

  const toggleDisabled = async (r: ResourceRow) => {
    const res = await fetch(`/api/admin/resources/${encodeURIComponent(r.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ disabled: !r.disabled }),
    });
    if (res.ok) {
      setStatus({
        type: "success",
        text: r.disabled ? `Enabled ${r.name}.` : `Disabled ${r.name}.`,
      });
      await loadAll();
    }
  };

  const deleteResource = async (id: string) => {
    const res = await fetch(`/api/admin/resources/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setStatus({ type: "success", text: "Protected resource deleted." });
      await loadAll();
    }
  };

  return (
    <AdminLayout
      title="Protected resources"
      description="Configure APIs and MCP servers with audience-isolated scopes."
      action={
        <Button type="button" size="sm" onClick={openCreate}>
          <Plus size={16} aria-hidden="true" />
          Register resource
        </Button>
      }
    >
      <div className="space-y-4">
        {status && !modalOpen && <Alert variant={status.type}>{status.text}</Alert>}
        <Skeleton name="admin-resources" loading={loading}>
          {!loading &&
            (resources.length === 0 ? (
              <p className="meta">No protected resources registered.</p>
            ) : (
              <ul className="panel">
                {resources.map((r) => (
                  <li key={r.id} className="panel-row flex-col items-stretch gap-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[var(--text)]">{r.name}</p>
                          {r.disabled && <Badge variant="destructive">Disabled</Badge>}
                          <Badge variant="neutral">{r.accessTokenTtl ?? 900}s TTL</Badge>
                        </div>
                        <p className="mt-0.5 font-mono text-xs text-[var(--muted-foreground)] break-all">
                          {r.identifier}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(r)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void toggleDisabled(r)}
                        >
                          {r.disabled ? "Enable" : "Disable"}
                        </Button>
                        <ConfirmButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          action="Delete resource"
                          description={`Remove ${r.name}? Clients will no longer receive audience-bound tokens for ${r.identifier}.`}
                          onConfirm={() => deleteResource(r.id)}
                        >
                          Delete
                        </ConfirmButton>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {r.allowedScopes.map((s) => (
                        <code key={s} className="scope-chip">
                          {s}
                        </code>
                      ))}
                    </div>
                    {r.clientIds.length > 0 && (
                      <p className="meta">
                        Authorized clients:{" "}
                        {r.clientIds
                          .map((cid) => clients.find((c) => c.clientId === cid)?.name ?? cid)
                          .join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ))}
        </Skeleton>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editing ? `Edit ${editing.name}` : "Register protected resource"}
        description="Register an API or MCP server with RFC 8707 audience isolation and explicit scopes."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {status?.type === "destructive" && <Alert variant="destructive">{status.text}</Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="res-name">Resource name</Label>
            <Input
              id="res-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Parts MCP"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="res-id">Resource identifier (URI)</Label>
            <Input
              id="res-id"
              type="url"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="https://api.example.com/mcp"
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="res-scopes" hint="Space-separated">
              Allowed scopes
            </Label>
            <Input
              id="res-scopes"
              required
              value={scopesInput}
              onChange={(e) => setScopesInput(e.target.value)}
              placeholder="items:read items:write"
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="res-ttl" hint="60–3600 seconds">
              Access token TTL (seconds)
            </Label>
            <Input
              id="res-ttl"
              type="number"
              min={60}
              max={3600}
              required
              value={ttl}
              onChange={(e) => setTtl(Number(e.target.value))}
            />
          </div>
          {clients.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-[var(--text)]">
                Authorized OAuth clients
              </legend>
              <div className="space-y-1.5">
                {clients.map((c) => (
                  <label
                    key={c.clientId}
                    className="flex items-center gap-2 text-sm text-[var(--text)]"
                  >
                    <input
                      type="checkbox"
                      checked={clientIds.includes(c.clientId)}
                      onChange={(e) =>
                        setClientIds(
                          e.target.checked
                            ? [...clientIds, c.clientId]
                            : clientIds.filter((x) => x !== c.clientId),
                        )
                      }
                    />
                    <span>{c.name ?? c.clientId}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Register resource"}
            </Button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
