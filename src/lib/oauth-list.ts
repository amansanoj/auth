// Better Auth may serialize arrays before Drizzle applies its JSON column
// codec. Normalize read models without rewriting existing D1 records.
export function oauthList(input: unknown): string[] {
  let value = input;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}
