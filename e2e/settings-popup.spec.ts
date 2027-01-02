import { test, expect, visit } from "./fixtures";

// Settings open over the page you are on, from every gear, the sidebar and the More sheet: the page behind never changes.

test.use({ appLocale: "en" });

test("desktop: the toolbar gear and the sidebar's Settings open the same popup, and its switches work at once", async ({ page, appErrors }) => {
  await visit(page, "/timetable");
  const popup = page.getByRole("dialog", { name: "Settings" });
  for (const opener of [page.getByRole("banner").getByRole("button", { name: "Settings" }), page.locator("aside").getByRole("link", { name: "Settings" })]) {
    await opener.click();
    await expect(popup).toBeVisible();
    await expect(popup.getByRole("radio", { name: "English" })).toHaveAttribute("aria-checked", "true");
    await expect(popup.getByRole("link", { name: /Location & prayer times/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();
    await expect(opener).toBeFocused();
  }
  const bell = page.getByRole("banner").getByRole("link", { name: "Reminders" });
  await bell.click();
  await expect(page.getByRole("dialog", { name: "Reminders" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bell).toBeFocused();
  await page.locator("aside").getByRole("link", { name: "Settings" }).click();
  await popup.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await popup.getByRole("radio", { name: "বাংলা" }).click();
  await expect(page.getByRole("dialog", { name: "সেটিংস" }).getByRole("radio", { name: "বাংলা" })).toHaveAttribute("aria-checked", "true");
  await expect(page).toHaveURL(/\/timetable$/);
  expect(appErrors()).toEqual([]);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("a setting changed in the middle of a page leaves the page where it was", async ({ page }) => {
    await visit(page, "/timetable");
    await page.evaluate(() => window.scrollTo(0, 300));
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(100);
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "More" }).click();
    await page.getByRole("dialog", { name: "More" }).getByRole("link", { name: "Settings" }).click();
    const popup = page.getByRole("dialog", { name: "Settings" });
    await popup.getByRole("link", { name: /Location & prayer times/ }).click();
    const section = page.getByRole("dialog", { name: "Location & prayer times" });
    await section.getByTestId("clock-format").getByRole("button", { name: "24-hour" }).click();
    await section.getByRole("button", { name: "Back to Settings" }).click();
    await popup.getByRole("link", { name: /Reminders/ }).click();
    await expect(page.getByRole("dialog", { name: "Reminders" }).getByTestId("reminder-add")).toBeVisible();
    await page.getByRole("dialog", { name: "Reminders" }).getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "More" })).toBeFocused();
    await expect(page).toHaveURL(/\/timetable$/);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await expect(page.getByRole("main")).not.toContainText(/\d [AP]M/);
  });

  test("a row that is a page of its own closes the popup", async ({ page }) => {
    await visit(page, "/today");
    await page.getByRole("banner").getByRole("button", { name: "Settings" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // The same row, now on that page.
    await page.getByRole("banner").getByRole("button", { name: "Settings" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Privacy" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("Android's back goes to the list first, then closes", async ({ page }) => {
    // Chromium here has no back button: stand in for its CloseWatcher.
    await page.addInitScript(() => {
      const open: { onclose?: () => void; destroy(): void }[] = [];
      Object.assign(window, {
        CloseWatcher: class {
          onclose?: () => void;
          constructor() {
            open.push(this);
          }
          destroy() {
            if (open.includes(this)) open.splice(open.indexOf(this), 1);
          }
        },
        androidBack: () => open.pop()?.onclose?.(),
      });
    });
    const back = () => page.evaluate(() => (window as unknown as { androidBack(): void }).androidBack());
    await visit(page, "/today");
    await page.getByRole("banner").getByRole("button", { name: "Settings" }).click();
    await page.getByRole("dialog").getByRole("link", { name: /Location & prayer times/ }).click();
    await expect(page.getByRole("dialog", { name: "Location & prayer times" })).toBeVisible();
    await back();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    await back();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
