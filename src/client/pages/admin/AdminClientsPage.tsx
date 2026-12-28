import { Plus } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  ConfirmButton,
  CopyButton,
  Disclosure,
  Input,
  Label,
  Modal,
  Select,
  Textarea,
} from "../../components/ui";
import { AdminLayout } from "./AdminLayout";

interface ClientRow {
  id: string;
  clientId: string;
  name: string | null;
  uri: string | null;
  disabled: boolean;
  skipConsent: boolean | null;
  redirectUris: string[];
  scopes: string[];
  resources: string[];
  tokenEndpointAuthMethod: string | null;
}

interface ResourceRow {
  id: string;
  identifier: string;
  name: string;
  allowedScopes: string[];
  disabled?: boolean | null;
}

export function AdminClientsPage() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "destructive"; text: string } | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClientRow | null>(null);
  const [oneTimeSecret, setOneTimeSecret] = useState<{
    clientId: string;
    clientSecret: string;
  } | null>(null);

  const [name, setName] = useState("");
  const [uri, setUri] = useState("");
  const [clientType, setClientType] = useState<"confidential" | "public">("confidential");
  const [redirectUris, setRedirectUris] = useState("");
  const [scopes, setScopes] = useState("openid profile email offline_access");
  const [selectedResources, setSelectedResources] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, rRes] = await Promise.all([
        fetch("/api/admin/clients", { cache: "no-store" }),
        fetch("/api/admin/resources", { cache: "no-store" }),
      ]);
      if (!cRes.ok || !rRes.ok) throw new Error();
      const c = (await cRes.json()) as { clients: ClientRow[] };
      const r = (await rRes.json()) as { resources: ResourceRow[] };
      setClients(c.clients);
      setResources(r.resources);
    } catch {
      setStatus({ type: "destructive", text: "Unable to load OAuth clients." });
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
    setUri("");
    setClientType("confidential");
    setRedirectUris("");
    setScopes("openid profile email offline_access");
    setSelectedResources([]);
    setStatus(null);
    setModalOpen(true);
  };

  const openEdit = (cl: ClientRow) => {
    setEditing(cl);
    setName(cl.name ?? "");
    setUri(cl.uri ?? "");
    setClientType(cl.tokenEndpointAuthMethod === "none" ? "public" : "confidential");
    setRedirectUris(cl.redirectUris.join("\n"));
    setScopes(cl.scopes.join(" "));
    setSelectedResources(cl.resources);
    setStatus(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    const parsedRedirects = redirectUris
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedScopes = scopes
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editing) {
        const res = await fetch(`/api/admin/clients/${encodeURIComponent(editing.clientId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            uri: uri.trim() || null,
            redirectUris: parsedRedirects,
            scopes: parsedScopes,
            resources: selectedResources,
          }),
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) {
          setStatus({ type: "destructive", text: json.error ?? "Failed to update client." });
          return;
        }
        setModalOpen(false);
        setStatus({ type: "success", text: `Updated ${name.trim()}.` });
      } else {
        const res = await fetch("/api/admin/clients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            uri: uri.trim() || undefined,
            clientType,
            redirectUris: parsedRedirects,
            scopes: parsedScopes,
            resources: selectedResources,
          }),
        });
        const json = (await res.json()) as {
          error?: string;
          client?: { clientId: string };
          clientSecret?: string | null;
        };
        if (!res.ok) {
          setStatus({ type: "destructive", text: json.error ?? "Failed to register client." });
          return;
        }
        setModalOpen(false);
        if (json.client && json.clientSecret) {
          setOneTimeSecret({ clientId: json.client.clientId, clientSecret: json.clientSecret });
        } else {
          setStatus({ type: "success", text: `Registered ${name.trim()}.` });
        }
      }
      await loadAll();
    } catch {
      setStatus({ type: "destructive", text: "Request failed." });
    } finally {
      setSaving(false);
    }
  };

  const toggleDisabled = async (cl: ClientRow) => {
    const res = await fetch(`/api/admin/clients/${encodeURIComponent(cl.clientId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ disabled: !cl.disabled }),
    });
    if (res.ok) {
      setStatus({
        type: "success",
        text: cl.disabled
          ? `Enabled ${cl.name ?? cl.clientId}.`
          : `Disabled ${cl.name ?? cl.clientId}.`,
      });
      await loadAll();
    }
  };

  const rotateSecret = async (clientId: string) => {
    const res = await fetch(`/api/admin/clients/${encodeURIComponent(clientId)}/rotate-secret`, {
      method: "POST",
    });
    const json = (await res.json()) as { error?: string; clientSecret?: string };
    if (!res.ok) {
      setStatus({ type: "destructive", text: json.error ?? "Failed to rotate secret." });
      return;
    }
    if (json.clientSecret) setOneTimeSecret({ clientId, clientSecret: json.clientSecret });
  };

  const revokeGrants = async (cl: ClientRow) => {
    const res = await fetch(`/api/admin/clients/${encodeURIComponent(cl.clientId)}/revoke-grants`, {
      method: "POST",
    });
    if (res.ok) {
      setStatus({
        type: "success",
        text: `Revoked all user grants for ${cl.name ?? cl.clientId}.`,
      });
    }
  };

  const deleteClient = async (clientId: string) => {
    const res = await fetch(`/api/admin/clients/${encodeURIComponent(clientId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setStatus({ type: "success", text: "OAuth client deleted." });
      await loadAll();
    }
  };

  return (
    <AdminLayout
      title="OAuth clients"
      description="Register and manage applications authorized to use Auth."
      action={
        <Button type="button" size="sm" onClick={openCreate}>
          <Plus size={16} aria-hidden="true" />
          Register client
        </Button>
      }
    >
      <div className="space-y-4">
        {status && !modalOpen && <Alert variant={status.type}>{status.text}</Alert>}
        <Skeleton name="admin-clients" loading={loading}>
          {!loading &&
            (clients.length === 0 ? (
              <p className="meta">No OAuth clients registered.</p>
            ) : (
              <ul className="panel">
                {clients.map((cl) => (
                  <li key={cl.id} className="panel-row flex-col items-stretch gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[var(--text)]">
                            {cl.name ?? cl.clientId}
                          </p>
                          <Badge variant="neutral">
                            {cl.tokenEndpointAuthMethod === "none" ? "Public" : "Confidential"}
                          </Badge>
                          {cl.disabled && <Badge variant="destructive">Disabled</Badge>}
                        </div>
                        <p className="font-mono text-xs text-[var(--muted-foreground)] break-all">
                          {cl.clientId}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 sm:pt-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(cl)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void toggleDisabled(cl)}
                        >
                          {cl.disabled ? "Enable" : "Disable"}
                        </Button>
                        {cl.tokenEndpointAuthMethod !== "none" && (
                          <ConfirmButton
                            type="button"
                            variant="outline"
                            size="sm"
                            action="Rotate secret"
                            description={`The current secret for ${cl.name ?? cl.clientId} will stop working immediately.`}
                            onConfirm={() => rotateSecret(cl.clientId)}
                          >
                            Rotate secret
                          </ConfirmButton>
                        )}
                        <ConfirmButton
                          type="button"
                          variant="outline"
                          size="sm"
                          action="Revoke grants"
                          description={`Revoke all user consents and active tokens for ${cl.name ?? cl.clientId}?`}
                          onConfirm={() => revokeGrants(cl)}
                        >
                          Revoke grants
                        </ConfirmButton>
                        <ConfirmButton
                          type="button"
                          variant="destructive-outline"
                          size="sm"
                          action="Delete client"
                          description={`Remove ${cl.name ?? cl.clientId} and prevent it from requesting further access.`}
                          onConfirm={() => deleteClient(cl.clientId)}
                        >
                          Delete
                        </ConfirmButton>
                      </div>
                    </div>
                    <Disclosure compact label="Access and redirects">
                      <dl className="detail-grid">
                        {cl.uri && (
                          <div className="contents">
                            <dt>Website</dt>
                            <dd className="font-mono">{cl.uri}</dd>
                          </div>
                        )}
                        <dt>Redirect URIs</dt>
                        <dd className="font-mono">{cl.redirectUris.join(", ") || "None"}</dd>
                        <dt>Scopes</dt>
                        <dd className="font-mono">{cl.scopes.join(" ") || "None"}</dd>
                        <dt>Resources</dt>
                        <dd className="font-mono">{cl.resources.join(", ") || "None"}</dd>
                      </dl>
                    </Disclosure>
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
        title={editing ? `Edit ${editing.name ?? editing.clientId}` : "Register OAuth client"}
        description="Configure redirect URIs, allowed scopes, and protected resources."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {status?.type === "destructive" && <Alert variant="destructive">{status.text}</Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="cli-name">Application name</Label>
            <Input
              id="cli-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Parts"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cli-uri" hint="Optional">
              Application website
            </Label>
            <Input
              id="cli-uri"
              type="url"
              value={uri}
              onChange={(e) => setUri(e.target.value)}
              placeholder="https://parts.amansanoj.com"
            />
          </div>
          {!editing && (
            <div className="space-y-1.5">
              <Label htmlFor="cli-type">Client type</Label>
              <Select
                id="cli-type"
                value={clientType}
                onChange={(e) => setClientType(e.target.value as "confidential" | "public")}
              >
                <option value="confidential">Confidential (server-side)</option>
                <option value="public">Public (SPA / CLI / MCP)</option>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="cli-redirects" hint="One URL per line">
              Redirect URIs
            </Label>
            <Textarea
              id="cli-redirects"
              rows={3}
              required
              value={redirectUris}
              onChange={(e) => setRedirectUris(e.target.value)}
              placeholder="https://parts.amansanoj.com/api/auth/callback"
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cli-scopes" hint="Space-separated">
              Allowed scopes
            </Label>
            <Input
              id="cli-scopes"
              required
              value={scopes}
              onChange={(e) => setScopes(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          {resources.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-[var(--text)]">
                Permitted protected resources
              </legend>
              <div className="space-y-1.5">
                {resources.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-sm text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={selectedResources.includes(r.identifier)}
                      onChange={(e) =>
                        setSelectedResources(
                          e.target.checked
                            ? [...selectedResources, r.identifier]
                            : selectedResources.filter((x) => x !== r.identifier),
                        )
                      }
                    />
                    <span>{r.name}</span>
                    <code className="text-xs text-[var(--muted-foreground)]">{r.identifier}</code>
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
              {saving ? "Saving…" : editing ? "Save changes" : "Register client"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(oneTimeSecret)}
        onClose={() => setOneTimeSecret(null)}
        title="Client credentials"
        description="Copy the client secret now. It cannot be retrieved again after closing this dialog."
      >
        {oneTimeSecret && (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">Client ID</p>
              <p className="break-all font-mono text-xs text-[var(--text)]">
                {oneTimeSecret.clientId}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">Client Secret</p>
              <p className="break-all rounded border border-[var(--border)] bg-[var(--muted)] p-2.5 font-mono text-xs text-[var(--text)]">
                {oneTimeSecret.clientSecret}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <CopyButton value={oneTimeSecret.clientSecret} label="Copy secret" />
              <Button type="button" onClick={() => setOneTimeSecret(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
