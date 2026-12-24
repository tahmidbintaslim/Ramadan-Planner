import { test, expect } from "./fixtures";

// The enforced Content-Security-Policy (src/config/csp.ts): a blocked script would leave a page without its theme,
// its data or its buttons.
const PAGES = ["/", "/today", "/plan", "/quran/1", "/timetable", "/settings", "/support", "/sign-in", "/privacy", "/terms"];

test("every page sends its own nonce and every inline script carries it", async ({ request }) => {
  const nonces = new Set<string>();
  for (const path of PAGES) {
    const res = await request.get(path);
    const nonce = /'nonce-([^']+)'/.exec(res.headers()["content-security-policy"] ?? "")?.[1];
    expect(nonce, path).toBeTruthy();
    nonces.add(nonce!);
    const scripts = (await res.text()).match(/<script(?=[\s>])[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(3);
    for (const tag of scripts) expect(tag, path).toContain(`nonce="${nonce}"`);
  }
  expect(nonces.size).toBe(PAGES.length);
});

test("no page is blocked by the policy, and an injected inline script is", async ({ page }) => {
  const blocked: string[] = [];
  page.on("console", (m) => {
    if (/content security policy/i.test(m.text())) blocked.push(m.text());
  });
  for (const path of PAGES) await page.goto(path, { waitUntil: "load" });
  expect(blocked).toEqual([]);
  await page.evaluate(() => {
    const s = document.createElement("script");
    s.textContent = "window.__injected = true";
    document.body.append(s);
  });
  expect(await page.evaluate(() => "__injected" in window)).toBe(false);
});
