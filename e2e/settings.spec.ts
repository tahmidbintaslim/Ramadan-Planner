import { test, expect, visit } from "./fixtures";

// The settings page (the popup shows the same list: settings-popup.spec.ts): switches on top, then rows with their value. (The CI
// placeholder key never loads Clerk, so signed-in rows are not covered here.)

test.use({ viewport: { width: 390, height: 844 }, appLocale: "en" });

test("each row shows its value and opens its screen; back returns to the list without piling up history", async ({ page, appErrors }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await visit(page, "/today");
  await visit(page, "/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("radio", { name: "English" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("main").getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
  const rows = {
    "Location & prayer times Dhaka": ["/settings/prayer-times", "Location & prayer times"],
    "About the app": ["/settings/about", "About the app"],
  };
  for (const [name, [path, title]] of Object.entries(rows)) {
    const row = page.getByRole("main").getByRole("link", { name, exact: true });
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await row.click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await page.getByRole("link", { name: "Back to Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
  }
  await expect(page.getByRole("link", { name: "Reminders Off", exact: true })).toHaveAttribute("href", "/reminders");
  for (const [name, href] of [["Privacy", "/privacy"], ["Support & Contribute", "/support"]]) {
    await expect(page.getByRole("main").getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  await expect(page.getByTestId("app-version")).toHaveText(/Ramadan Planner · Version \d+\.\d+\.\d+/);
  await page.goBack();
  await expect(page).toHaveURL(/\/today$/);
  expect(appErrors()).toEqual([]);
});

test("a deep link opens a screen directly and its back link goes to the list; an unknown one is a 404", async ({ page }) => {
  await visit(page, "/settings/about");
  await page.getByRole("link", { name: "Back to Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  expect((await page.goto("/settings/nope"))?.status()).toBe(404);
  // These two are switches on the list now.
  for (const old of ["language", "appearance"]) {
    await page.goto(`/settings/${old}`);
    await expect(page).toHaveURL(/\/settings$/);
  }
});

test("Google's sign-in result lands on the calendar part of Reminders, where a guest is asked to sign in; the old screens' links still work", async ({ page }) => {
  await visit(page, "/settings?google=error");
  await expect(page).toHaveURL(/\/reminders\?google=error#calendar$/);
  await expect(page.getByRole("alert").filter({ hasText: "Google Calendar connection failed" })).toBeVisible();
  await expect(page.getByTestId("reminder-calendar").getByRole("link")).toHaveAttribute("href", "/sign-in");
  await page.goto("/settings/connections");
  await expect(page).toHaveURL(/\/reminders#calendar$/);
  await page.goto("/settings/time-format");
  await expect(page).toHaveURL(/\/settings\/prayer-times$/);
});

test("the reminders row counts the ones switched on", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "rp_reminder_rules",
      JSON.stringify([true, true, false].map((enabled, i) => ({ id: `r${i}`, type: "iftar", label: "", offsetMinutes: -10, channels: ["push"], enabled }))),
    ),
  );
  await visit(page, "/settings");
  await expect(page.getByRole("link", { name: "Reminders 2 on", exact: true })).toBeVisible();
});

test("reminders: add from the sheet, the row shows when and how, the switch turns it off, delete from the sheet", async ({ page }) => {
  await visit(page, "/reminders");
  await page.getByTestId("reminder-add").click();
  const form = page.getByTestId("reminder-form");
  await form.locator("#new-reminder-type").selectOption("iftar");
  // Minutes and a side, no minus sign to type; a negative number is refused.
  await form.locator("#new-reminder-offset").fill("-10");
  await form.getByRole("button", { name: "Add Reminder" }).click();
  await expect(form.getByRole("alert")).toBeVisible();
  await form.locator("#new-reminder-offset").fill("10");
  await expect(form.getByRole("combobox", { name: "Before or after" })).toHaveValue("before");
  await form.getByRole("button", { name: "Add Reminder" }).click();
  await expect(form).toBeHidden();

  const rows = page.getByTestId("reminder-rules");
  await expect(rows.getByText("Iftar", { exact: true })).toBeVisible();
  await expect(rows.getByText("10 min before · Notification")).toBeVisible();
  const toggle = rows.getByRole("switch", { name: "Iftar" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rp_reminder_rules") || "[]"))).toEqual([
    expect.objectContaining({ type: "iftar", offsetMinutes: -10, enabled: false }),
  ]);

  await rows.getByText("Iftar", { exact: true }).click();
  await page.getByTestId("reminder-form").getByRole("button", { name: "Delete" }).click();
  await expect(rows).toBeHidden();
});

test("a pause switches the prayer reminders off and brings the same ones back; iftar goes on", async ({ page, appErrors }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("rp_reminder_rules")) return;
    const rule = (id: string, type: string, enabled: boolean) => ({ id, type, label: "", offsetMinutes: -15, channels: ["push"], enabled });
    localStorage.setItem("rp_reminder_rules", JSON.stringify([rule("a", "asr", true), rule("f", "fajr", false), rule("i", "iftar", true)]));
  });
  await visit(page, "/reminders");
  const on = (name: string) => page.getByTestId("reminder-rules").getByRole("switch", { name });
  const pause = page.getByRole("switch", { name: "Pause prayer reminders" });
  await pause.click();
  await expect(on("Asr")).toHaveAttribute("aria-checked", "false");
  await expect(on("Iftar")).toHaveAttribute("aria-checked", "true");
  await page.reload({ waitUntil: "load" });
  await expect(pause).toHaveAttribute("aria-checked", "true");
  await pause.click();
  await expect(on("Asr")).toHaveAttribute("aria-checked", "true");
  await expect(on("Fajr")).toHaveAttribute("aria-checked", "false");
  expect(appErrors()).toEqual([]);
});
