import { test, expect, visit } from "./fixtures";

test.use({ appLocale: "en", timezoneId: "Asia/Dhaka" });

test("Quran advances when a recitation ends", async ({ page }) => {
  await page.addInitScript(() => {
    // Use the real media element and its events without fetching an audio file.
    window.Audio = new Proxy(window.Audio, {
      construct: (Audio) => new Audio(),
    });
    HTMLMediaElement.prototype.play = async function () {
      (window as Window & { activeRecitation?: HTMLMediaElement }).activeRecitation = this;
      this.dispatchEvent(new Event("play"));
    };
    HTMLMediaElement.prototype.pause = function () {};
  });
  const ayahs = [1, 2].map((ayahNo) => ({
    ayahNo, textArabic: "بِسْمِ ٱللَّهِ", textArabicClean: "بسم الله",
    textEnglish: "English translation", textBengali: "বাংলা অনুবাদ",
    audio: { "1": { reciter: "R", url: "/spare.mp3", originalUrl: "data:,first" } },
  }));
  await page.route(/\/api\/quran\?surah=1$/, (route) => route.fulfill({ json: {
    surahNo: 1, nameArabic: "الفاتحة", nameArabicLong: "سورة الفاتحة",
    nameEnglish: "Al-Faatiha", nameTranslation: "The Opening", nameBengali: "আল-ফাতিহা",
    revelationPlace: "Mecca", totalAyah: 2, audio: {}, ayahs,
  } }));
  // The reader fetches only audio links when the server has already rendered the text.
  await page.route(/\/api\/quran\?surah=1&audioReciter=[^&]+$/, (route) =>
    route.fulfill({ json: { 1: ayahs[0].audio["1"], 2: ayahs[1].audio["1"] } }),
  );
  await page.route(/\/api\/quran\?reciters=true$/, (route) => route.fulfill({ json: [{ id: 1, name: "Mishary Rashid Al Afasy" }] }));
  // The spare copy never answers, so only the events sent below reach the player.
  await page.route("**/spare.mp3", () => {});
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, "/quran/1");
  const bar = page.locator("[data-quran-audio-bar]");
  const firstAyah = page.locator("#ayah-1");
  await expect(firstAyah.locator("p[lang='en']")).toBeVisible();
  await expect(firstAyah.locator("p[lang='bn']")).toHaveCount(0);
  // The first ayah is on the first screen, above the player; the choices are in the settings sheet.
  const [arabicBox, playerBox] = await Promise.all([firstAyah.locator("[lang=ar]").boundingBox(), bar.boundingBox()]);
  expect(arabicBox!.y + arabicBox!.height).toBeLessThanOrEqual(playerBox!.y);
  await page.getByRole("button", { name: "Text size and listening settings" }).click();
  await page.getByRole("switch", { name: "Show both translations" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const translations = firstAyah.locator("p[lang='en'], p[lang='bn']");
  await expect(translations).toHaveCount(2);
  await expect(translations.first()).toHaveAttribute("lang", "en");
  await translations.last().evaluate((element) => element.scrollIntoView({ block: "center" }));
  const [translationBox, barBox] = await Promise.all([translations.last().boundingBox(), bar.boundingBox()]);
  expect(translationBox!.y + translationBox!.height).toBeLessThanOrEqual(barBox!.y);
  // Scrolled to the bottom edge (keyboard focus, "#ayah-N", find in page), an ayah stops above the docked bar (#30).
  await firstAyah.evaluate((element) => element.scrollIntoView({ block: "end", behavior: "instant" }));
  const [ayahBox, dockBox] = await Promise.all([firstAyah.boundingBox(), bar.boundingBox()]);
  expect(ayahBox!.y + ayahBox!.height).toBeLessThanOrEqual(dockBox!.y);
  const lastTranslation = page.locator("[id^='ayah-'] p[lang='bn']").last();
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await expect.poll(async () => {
    const [last, dock] = await Promise.all([lastTranslation.boundingBox(), bar.boundingBox()]);
    return dock!.y - last!.y - last!.height;
  }).toBeGreaterThanOrEqual(0);
  await bar.getByRole("button", { name: "Listen to recitation" }).click();
  await expect(bar.getByText(/^Ayah 1 /)).toBeVisible();
  // The first host fails: the same ayah goes on from the second one, without an error message.
  await page.evaluate(() => (window as Window & { activeRecitation?: HTMLMediaElement }).activeRecitation!.dispatchEvent(new Event("error")));
  expect(await page.evaluate(() => (window as Window & { activeRecitation?: HTMLMediaElement }).activeRecitation!.getAttribute("src"))).toBe("/spare.mp3");
  await expect(bar.getByText(/^Ayah 1 /)).toBeVisible();
  await page.evaluate(() => (window as Window & { activeRecitation?: HTMLMediaElement }).activeRecitation!.dispatchEvent(new Event("ended")));
  await expect(bar.getByText(/^Ayah 2 /)).toBeVisible();
  // The reciter's name stays in its button on a small phone with large text; on a desktop the player clears the ayahs.
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => localStorage.setItem("ramadan-planner-font-size", "150"));
  await page.reload();
  await bar.getByRole("button", { name: /settings/i }).click();
  const reciter = page.getByRole("dialog").locator("button[aria-haspopup='listbox']");
  await expect(reciter).toBeVisible();
  expect.soft(await reciter.evaluate((el) => el.querySelector("span:not(.hidden)")!.getBoundingClientRect().height - el.clientHeight)).toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 900 });
  const [player, first] = await Promise.all([bar.boundingBox(), firstAyah.boundingBox()]);
  expect.soft(first!.y - player!.y - player!.height).toBeGreaterThanOrEqual(12);
});
