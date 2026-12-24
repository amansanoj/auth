const time = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});
const day = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

export function dateLabel(input: string, withTime = true) {
  const value = new Date(input);
  if (!Number.isFinite(value.getTime())) return "Date unavailable";
  return withTime ? `${day.format(value)} · ${time.format(value)}` : day.format(value);
}

export function deviceLabel(agent: string | null) {
  if (!agent) return "Unknown device";
  const browser = /Edg/.test(agent)
    ? "Edge"
    : /Firefox|FxiOS/.test(agent)
      ? "Firefox"
      : /Chrome|CriOS/.test(agent)
        ? "Chrome"
        : /Safari/.test(agent)
          ? "Safari"
          : "Browser";
  const os = agent.match(/iPhone|iPad|Android|Windows|Mac OS|Linux/)?.[0];
  return os ? `${browser} on ${os === "Mac OS" ? "macOS" : os}` : browser;
}

export function networkLabel(address: string | null) {
  if (!address) return "Unavailable";
  if (!address.includes(":") || !/^[0-9a-f:.]+$/i.test(address)) return address;
  try {
    return new URL(`http://[${address}]/`).hostname.slice(1, -1);
  } catch {
    return address;
  }
}

export function eventLabel(event: { eventType: string; description: string }) {
  if (event.eventType === "sign_in") return "Signed in";
  if (event.eventType === "sign_out") return "Signed out";
  return event.description;
}
