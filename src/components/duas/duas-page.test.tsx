// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import { DUAS } from "@/lib/duas";
import { FEATURES } from "@/config/features";
import { DAILY_DUAS } from "@/lib/daily-duas";
import type { Hadith } from "@/lib/hadith";
import { QURAN_DUAS, QURAN_DUA_REFS } from "@/lib/quran-duas";
import { DuasPage } from "./duas-page";

// The Quran cards link to the reader; these tests need no router.
vi.mock("@/components/shared/link", () => ({ Link: (props: ComponentProps<"a">) => <a {...props} /> }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("DuasPage", () => {
  it("lists the categories in order, straight to the duas: no tiles to pass first, and none for the niyyah, which waits for a scholar", () => {
    render(
      <WithIntl>
        <DuasPage />
      </WithIntl>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "দোয়া ও তাসবিহ" })).toBeInTheDocument();
    const tabs = screen.getByRole("navigation", { name: "দোয়া ও তাসবিহ" });
    expect(within(tabs).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/duas", "/tasbih"]);
    expect(within(tabs).getByRole("link", { name: "দোয়া" })).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["ইফতার", "শেষ দশক"]);
  });

  it("shows every dua as Arabic, transliteration, meaning, then a reference line", () => {
    render(
      <WithIntl>
        <DuasPage />
      </WithIntl>,
    );
    for (const dua of DUAS) {
      const card = screen.getByTestId(`dua-${dua.id}`);
      const paras = Array.from(card.querySelectorAll("p"));
      const arabic = within(card).getByText(dua.arabic);
      expect(arabic).toHaveAttribute("lang", "ar");
      expect(arabic).toHaveAttribute("dir", "rtl");
      expect(arabic).toHaveClass("font-arabic");
      // Arabic comes before the transliteration, meaning and reference (the last line, in the gold caption).
      expect(paras.indexOf(arabic as HTMLParagraphElement)).toBeLessThan(paras.length - 3);
      expect(paras.at(-1)).toHaveClass("text-rp-gold-text");
      expect(paras.at(-1)!.textContent!.length).toBeGreaterThan(5);
    }
    expect(within(screen.getByTestId("dua-iftar")).getByText("সূত্র: আবু দাউদ ২৩৫৭")).toBeInTheDocument();
    expect(within(screen.getByTestId("dua-qadr")).getByText("সূত্র: তিরমিজি ৩৫১৩")).toBeInTheDocument();
    // The reference opens the hadith it names; the Laylatul Qadr one waits for a scholar to compare the wording.
    expect(within(screen.getByTestId("dua-iftar")).getByRole("link", { name: /সূত্র: .*নতুন ট্যাবে খোলে/ })).toHaveAttribute("href", "https://sunnah.com/abudawud:2357");
    expect(within(screen.getByTestId("dua-qadr")).queryByRole("link", { name: /সূত্র/ })).toBeNull();
  });

  it("works in English", () => {
    render(
      <WithIntl locale="en">
        <DuasPage />
      </WithIntl>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Duas & Tasbihs" })).toBeInTheDocument();
    expect(screen.getByText("Source: Tirmidhi 3513")).toBeInTheDocument();
  });

  it("searches every line of a dua, in either digit set", () => {
    render(<WithIntl><DuasPage /></WithIntl>);
    const search = (value: string) => fireEvent.change(screen.getByRole("searchbox"), { target: { value } });
    search("পিপাসা");
    expect(screen.getByRole("status")).toHaveTextContent("১টি দোয়া");
    expect(screen.getByTestId("dua-iftar")).toBeInTheDocument();
    search("3513");
    expect(screen.getByTestId("dua-qadr")).toBeInTheDocument();
    expect(screen.queryByTestId("dua-iftar")).toBeNull();
    search("zzzz");
    expect(screen.getByRole("status")).toHaveTextContent("কোনো দোয়া পাওয়া যায়নি");
  });

  it("stars a dua on this device and lists the starred ones", () => {
    render(<WithIntl locale="en"><DuasPage quranDuas={QURAN_DUAS.filter((d) => d.ref === "2:201")} /></WithIntl>);
    fireEvent.click(screen.getByRole("button", { name: "Favourites" }));
    expect(screen.getByRole("status")).toHaveTextContent("No favourites yet");
    fireEvent.click(screen.getByRole("button", { name: "Favourites" }));
    fireEvent.click(screen.getByRole("button", { name: "Dua for iftar: add to favourites" }));
    fireEvent.click(within(screen.getByTestId("quran-dua-2:201")).getByRole("button", { name: /add to favourites/ }));
    expect(localStorage.getItem("rp_dua_favourites")).toBe('["2:201","iftar"]');
    fireEvent.click(screen.getByRole("button", { name: "Favourites" }));
    expect(screen.getByRole("status")).toHaveTextContent("2 duas");
    fireEvent.click(screen.getByRole("button", { name: "Dua for iftar: add to favourites" }));
    expect(screen.queryByTestId("dua-iftar")).toBeNull();
  });

  it("copies the whole dua with its source", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<WithIntl locale="en"><DuasPage quranDuas={QURAN_DUAS.filter((d) => d.ref === "2:201")} /></WithIntl>);
    fireEvent.click(screen.getByRole("button", { name: "Laylatul Qadr dua: copy" }));
    expect(writeText.mock.calls[0][0]).toContain(DUAS.at(-1)!.arabic);
    expect(writeText.mock.calls[0][0]).toContain("Source: Tirmidhi 3513");
    fireEvent.click(within(screen.getByTestId("quran-dua-2:201")).getByRole("button", { name: /copy/ }));
    const dua = QURAN_DUAS.find((d) => d.ref === "2:201")!;
    expect(writeText.mock.calls[1][0]).toContain(dua.ayahs[0].arabic);
    expect(writeText.mock.calls[1][0]).toContain(dua.ayahs[0].english);
    expect(writeText.mock.calls[1][0]).toContain("Quran, Al-Baqara 2:201");
    expect(writeText.mock.calls[1][0]).toContain("Saheeh International");
    expect(writeText.mock.calls[1][0]).toContain("/quran/2#ayah-201");
  });
});

describe("duas from the Quran", () => {
  it("stay hidden until a scholar has approved the selection", () => {
    expect(FEATURES.quranDuas).toBe(false);
    render(<WithIntl><DuasPage /></WithIntl>);
    expect(screen.queryByText("কুরআনের দোয়া")).toBeNull();
  });

  it("have the text of every listed reference, once", () => {
    const refs = Object.values(QURAN_DUA_REFS).flat();
    expect(new Set(refs).size).toBe(refs.length);
    expect(QURAN_DUAS.map((d) => d.ref)).toEqual(refs);
    for (const d of QURAN_DUAS) for (const a of d.ayahs) expect(a.arabic && a.bengali && a.english).toBeTruthy();
  });

  it("show whole ayahs under their reference, by topic", () => {
    render(<WithIntl><DuasPage quranDuas={QURAN_DUAS} /></WithIntl>);
    const card = screen.getByTestId("quran-dua-20:25-28");
    expect(within(card).getByRole("heading", { name: "ত্বা-হা ২০:২৫-২৮" })).toBeInTheDocument();
    expect(card.querySelectorAll("p[lang=ar]")).toHaveLength(4);
    expect(within(card).getByRole("link", { name: "কুরআনে পড়ুন" })).toHaveAttribute("href", "/quran/20#ayah-25");
    expect(within(card).getByRole("link", { name: /Quran\.com/ })).toHaveAttribute("href", "https://quran.com/bn/20/25-28");
    fireEvent.click(screen.getByRole("button", { name: "পরিবার ও সন্তান" }));
    expect(screen.queryByTestId("quran-dua-20:25-28")).toBeNull();
    expect(screen.getByTestId("quran-dua-25:74")).toBeInTheDocument();
  });
});

describe("duas for every day", () => {
  // Placeholders, not hadiths.
  const both = (v: string) => ({ bn: v, en: v });
  const sample = (id: string, topic: string): Hadith => ({
    id, topic: both(topic), title: both(`Title ${id}`), arabic: `نص ${id}`, text: both(`Sample ${id}`), grade: both("Grade"), source: both("Book"), url: `https://example.test/${id}`,
  });
  const SAMPLES = [sample("1", "Morning"), sample("2", "Home")];

  it("stay hidden until a scholar has approved them", () => {
    expect(FEATURES.dailyDuas).toBe(false);
    render(<WithIntl><DuasPage /></WithIntl>);
    expect(screen.queryByText("প্রতিদিনের দোয়া")).toBeNull();
  });

  it("show one topic at a time; search and stars reach them all", () => {
    render(<WithIntl locale="en"><DuasPage dailyDuas={SAMPLES} /></WithIntl>);
    expect(screen.getByTestId("hadith-1")).toBeInTheDocument();
    expect(screen.queryByTestId("hadith-2")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: "Title 2: add to favourites" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Sample 1" } });
    expect(screen.getByTestId("hadith-1")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Favourites" }));
    expect(screen.getByRole("status")).toHaveTextContent("1 dua");
    expect(screen.getByTestId("hadith-2")).toBeInTheDocument();
  });

  it("are complete, once each", () => {
    expect(new Set(DAILY_DUAS.map((h) => h.id)).size).toBe(67);
    for (const h of DAILY_DUAS) for (const f of [h.topic, h.title, h.text, h.grade, h.source]) expect(h.arabic && f.bn && f.en, h.id).toBeTruthy();
  });
});
