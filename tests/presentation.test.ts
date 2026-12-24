import { expect, test } from "bun:test";
import { dateLabel, deviceLabel, networkLabel } from "../src/client/lib/presentation";
import { oauthList } from "../src/lib/oauth-list";

test("session addresses stay complete and readable", () => {
  expect(networkLabel("2001:0db8:0000:0000:0000:0000:0000:0001")).toBe("2001:db8::1");
  expect(networkLabel("192.0.2.42")).toBe("192.0.2.42");
  expect(networkLabel("invalid:address")).toBe("invalid:address");
  expect(networkLabel(null)).toBe("Unavailable");
  expect(dateLabel("invalid")).toBe("Date unavailable");
  expect(deviceLabel("Mozilla/5.0 (iPhone) CriOS/130 Safari")).toBe("Chrome on iPhone");
  expect(deviceLabel(null)).toBe("Unknown device");
});
test("OAuth lists accept both adapter representations and reject invalid entries", () => {
  expect(oauthList('["openid","email"]')).toEqual(["openid", "email"]);
  expect(oauthList(["profile", null, 42])).toEqual(["profile"]);
  for (const value of ['"openid"', "broken", {}, null]) expect(oauthList(value)).toEqual([]);
});
