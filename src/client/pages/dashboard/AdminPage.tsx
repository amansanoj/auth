import { Plus } from "@phosphor-icons/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { PageHeader, Timestamp } from "../../components/Account";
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
} from "../../components/ui";

interface ClientRow {
  id: string;
  clientId: string;
  name: string | null;
  uri: string | null;
  disabled: boolean;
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
  accessTokenTtl: number | null;
}

interface InviteRow {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  usedAt: string | null;
}

export function AdminPage() {
  const [saving, setSaving] = useState(false);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [policy, setPolicy] = useState("");
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "destructive"; text: string } | null>(
    null,
  );
  const [oneTimeSecret, setOneTimeSecret] = useState<{
    clientId: string;
    clientSecret: string;
  } | null>(null);
  const [oneTimeInviteUrl, setOneTimeInviteUrl] = useState<string | null>(null);

  // New client form
  const [clientName, setClientName] = useState("");
  const [clientType, setClientType] = useState<"confidential" | "public">("confidential");
  const [redirectUri, setRedirectUri] = useState("");
  const [scopesInput, setScopesInput] = useState("openid profile email offline_access");
  const [resourcesInput, setResourcesInput] = useState<string[]>([]);

  // New invite form
  const [inviteEmail, setInviteEmail] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [pRes, cRes, rRes, iRes] = await Promise.all([
        fetch("/api/admin/policy"),
        fetch("/api/admin/clients"),
        fetch("/api/admin/resources"),
        fetch("/api/admin/invitations"),
      ]);
      if (![pRes, cRes, rRes, iRes].every((r) => r.ok)) throw new Error();
      if (pRes.ok) {
        const p = (await pRes.json()) as { registrationPolicy: string };
        setPolicy(p.registrationPolicy);
      }
      if (cRes.ok) {
        const c = (await cRes.json()) as { clients: ClientRow[] };
        setClients(c.clients);
      }
      if (rRes.ok) {
        const r = (await rRes.json()) as { resources: ResourceRow[] };
        setResources(r.resources);
      }
      if (iRes.ok) {
        const i = (await iRes.json()) as { invitations: InviteRow[] };
        setInvites(i.invitations);
      }
    } catch {
      setStatus({
        type: "destructive",
        text: "Unable to load administration data. Refresh to try again.",
      });
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateClient = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      setStatus(null);
      const res = await fetch("/api/admin/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: clientName.trim(),
          clientType,
          redirectUris: redirectUri
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean),
          scopes: scopesInput
            .split(/\s+/)
            .map((s) => s.trim())
            .filter(Boolean),
          resources: resourcesInput,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        client?: { clientId: string };
        clientSecret?: string | null;
      };
      if (!res.ok) {
        setStatus({ type: "destructive", text: json.error ?? "Failed to create client." });
        return;
      }
      setClientName("");
      setRedirectUri("");
      setResourcesInput([]);
      setCreating(false);
      if (json.client && json.clientSecret) {
        setOneTimeSecret({ clientId: json.client.clientId, clientSecret: json.clientSecret });
      } else {
        setStatus({ type: "success", text: `Registered client ${json.client?.clientId}` });
      }
      await loadAll();
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Refresh before trying again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRotateSecret = async (clientId: string) => {
    const res = await fetch(`/api/admin/clients/${encodeURIComponent(clientId)}/rotate-secret`, {
      method: "POST",
    });
    const json = (await res.json()) as { error?: string; clientSecret?: string };
    if (!res.ok) {
      setStatus({ type: "destructive", text: json.error ?? "Failed to rotate secret." });
      return;
    }
    if (json.clientSecret) {
      setOneTimeSecret({ clientId, clientSecret: json.clientSecret });
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    const res = await fetch(`/api/admin/clients/${encodeURIComponent(clientId)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const json = (await res.json()) as { error?: string };
      setStatus({ type: "destructive", text: json.error ?? "Failed to delete client." });
      return;
    }
    await loadAll();
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      setStatus(null);
      const res = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim() }),
      });
      const json = (await res.json()) as { error?: string; inviteUrl?: string };
      if (!res.ok) {
        setStatus({ type: "destructive", text: json.error ?? "Failed to create invitation." });
        return;
      }
      setInviteEmail("");
      setOneTimeInviteUrl(json.inviteUrl ?? null);
      await loadAll();
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Refresh before trying again.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Administration"
        description="Manage OAuth clients, protected resources, and invitations."
        action={
          policy && <Badge variant="neutral">Registration: {policy.replaceAll("_", " ")}</Badge>
        }
      />
      {status && <Alert variant={status.type}>{status.text}</Alert>}

      {!policy ? (
        !status && <output>Loading administration…</output>
      ) : (
        <>
          <section className="space-y-4">
            <div className="row-head">
              <h2>OAuth clients</h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={creating}
                onClick={() => setCreating(!creating)}
              >
                {creating ? "Cancel" : "Register client"}
              </Button>
            </div>
            {creating && (
              <form
                onSubmit={handleCreateClient}
                className="space-y-4 rounded-[var(--radius)] border border-[var(--hairline)] bg-[var(--card)] p-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="adm-client-name">Application name</Label>
                    <Input
                      id="adm-client-name"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Parts"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="adm-client-type">Client type</Label>
                    <select
                      id="adm-client-type"
                      value={clientType}
                      onChange={(e) => setClientType(e.target.value as "confidential" | "public")}
                      className="w-full min-h-11 rounded-[var(--radius)] border border-[var(--input)] bg-[var(--background)] px-3 text-sm text-[var(--text)]"
                    >
                      <option value="confidential">Confidential (server-side)</option>
                      <option value="public">Public (SPA / CLI / MCP)</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="adm-redirect-uri" hint="One URL per line">
                    Redirect URIs
                  </Label>
                  <textarea
                    rows={3}
                    id="adm-redirect-uri"
                    required
                    value={redirectUri}
                    onChange={(e) => setRedirectUri(e.target.value)}
                    placeholder="https://parts.amansanoj.com/api/auth/callback"
                    className="w-full rounded-lg border border-[var(--border)] p-3 font-mono text-sm"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="adm-scopes">Allowed scopes</Label>
                    <Input
                      id="adm-scopes"
                      required
                      value={scopesInput}
                      onChange={(e) => setScopesInput(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">Allowed resources (optional)</legend>
                    {resources.map((r) => (
                      <label key={r.id} className="flex gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={resourcesInput.includes(r.identifier)}
                          onChange={(e) =>
                            setResourcesInput(
                              e.target.checked
                                ? [...resourcesInput, r.identifier]
                                : resourcesInput.filter((x) => x !== r.identifier),
                            )
                          }
                        />
                        {r.name}
                      </label>
                    ))}
                  </fieldset>{" "}
                </div>
                <Button disabled={saving} type="submit">
                  <Plus size={16} aria-hidden="true" />
                  <span>Register client</span>
                </Button>
              </form>
            )}
            {clients.length === 0 ? (
              <p className="meta">No OAuth clients registered.</p>
            ) : (
              <ul className="panel">
                {clients.map((cl) => (
                  <li key={cl.id} className="panel-row flex-col items-stretch gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text)]">
                          {cl.name ?? cl.clientId}
                        </p>
                        <p className="font-mono text-xs text-[var(--muted-foreground)]">
                          {cl.clientId}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="neutral">
                          {cl.tokenEndpointAuthMethod === "none" ? "Public" : "Confidential"}
                        </Badge>
                        {cl.tokenEndpointAuthMethod !== "none" && (
                          <ConfirmButton
                            type="button"
                            variant="outline"
                            size="sm"
                            action="Rotate secret"
                            description={`The current secret for ${cl.name ?? cl.clientId} will stop working immediately.`}
                            onConfirm={() => handleRotateSecret(cl.clientId)}
                          >
                            Rotate secret
                          </ConfirmButton>
                        )}
                        <ConfirmButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          action="Delete client"
                          description={`Remove ${cl.name ?? cl.clientId} and prevent it from requesting further access.`}
                          onConfirm={() => handleDeleteClient(cl.clientId)}
                        >
                          Delete
                        </ConfirmButton>
                      </div>
                    </div>
                    <Disclosure compact label="Access and redirects">
                      <dl className="detail-grid">
                        {[
                          ["Redirect URIs", cl.redirectUris],
                          ["Scopes", cl.scopes],
                          ["Resources", cl.resources],
                        ].map(([key, items]) => (
                          <div className="contents" key={String(key)}>
                            <dt>{key}</dt>
                            <dd className="font-mono">
                              {Array.isArray(items) && items.length ? items.join(", ") : "None"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </Disclosure>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Protected resources */}
          <section className="space-y-3">
            <h2>Protected resources</h2>
            <ul className="panel">
              {resources.map((r) => (
                <li key={r.id} className="panel-row flex-col items-start gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text)]">{r.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-[var(--muted-foreground)]">
                      {r.identifier}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(r.allowedScopes ?? []).map((s) => (
                      <code key={s} className="scope-chip">
                        {s}
                      </code>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Invitations */}
          <section className="min-w-0 space-y-4">
            <h2 className="text-lg font-semibold text-[var(--text)]">Invitations</h2>
            <form
              onSubmit={handleCreateInvite}
              className="flex max-w-lg flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="adm-invite-email">Invitee email</Label>
                <Input
                  id="adm-invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="collaborator@example.com"
                />
              </div>
              <Button disabled={saving} type="submit" variant="outline">
                Create invitation
              </Button>
            </form>
            {oneTimeInviteUrl && (
              <div className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-3">
                <p className="text-xs font-medium text-[var(--text)]">One-time invitation link</p>
                <p className="break-all font-mono text-xs text-[var(--muted-foreground)]">
                  {oneTimeInviteUrl}
                </p>
                <div className="flex flex-wrap gap-2">
                  <CopyButton value={oneTimeInviteUrl} label="Copy invite link" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setOneTimeInviteUrl(null)}
                  >
                    Hide link
                  </Button>
                </div>
              </div>
            )}
            {invites.length > 0 && (
              <ul className="panel text-xs">
                {invites.map((inv) => (
                  <li key={inv.id} className="panel-row">
                    <span className="min-w-0 font-mono text-[var(--text)] truncate">
                      {inv.email}
                      <span className="meta block font-sans">
                        Expiry · <Timestamp value={inv.expiresAt} />
                      </span>
                    </span>
                    <Badge variant={inv.usedAt ? "neutral" : "primary"}>
                      {inv.usedAt
                        ? "Used"
                        : Date.parse(inv.expiresAt) <= Date.now()
                          ? "Expired"
                          : "Pending"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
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
    </div>
  );
}
