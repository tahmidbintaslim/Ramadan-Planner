// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import { FEATURES } from "@/config/features";
import { HADITHS, type Hadith } from "@/lib/hadith";
import { HadithPage } from "./hadith-page";

afterEach(cleanup);

// Placeholders, not hadiths: the page must show whatever the source file holds, unchanged.
const sample = (id: string, topic: string): Hadith => ({
  id,
  topic: { bn: `বিষয় ${topic}`, en: `Topic ${topic}` },
  title: { bn: `শিরোনাম ${id}`, en: `Title ${id}` },
  arabic: `نص ${id}`,
  text: { bn: `নমুনা ${id}`, en: `Sample ${id}` },
  grade: { bn: "মান", en: "Grade" },
  source: { bn: `সূত্র ${id}`, en: `Source ${id}` },
  url: `https://example.test/${id}`,
});
const SAMPLES = [sample("a", "x"), sample("b", "y")];

describe("HadithPage", () => {
  it("shows each hadith whole, with its grade and source", () => {
    render(<WithIntl><HadithPage hadiths={SAMPLES} /></WithIntl>);
    const card = screen.getByTestId("hadith-a");
    expect(within(card).getByText("نص a")).toHaveAttribute("dir", "rtl");
    expect(card).toHaveTextContent("নমুনা a");
    expect(card).toHaveTextContent("মান: মান · সূত্র: সূত্র a");
    expect(within(card).getByRole("link", { name: /সূত্র a/ })).toHaveAttribute("href", "https://example.test/a");
    expect(screen.getByRole("status")).toHaveTextContent("২টি হাদিস");
  });

  it("filters by topic and by search, and says when nothing matches", () => {
    render(<WithIntl locale="en"><HadithPage hadiths={SAMPLES} /></WithIntl>);
    fireEvent.click(screen.getByRole("button", { name: "Topic y" }));
    expect(screen.queryByTestId("hadith-a")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Title a" } });
    expect(screen.getByTestId("hadith-a")).toBeInTheDocument();
    expect(screen.queryByTestId("hadith-b")).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.getByRole("status")).toHaveTextContent("No hadith found");
  });

  it("copies the hadith with its source and the publisher's page", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<WithIntl locale="en"><HadithPage hadiths={SAMPLES} /></WithIntl>);
    fireEvent.click(screen.getByRole("button", { name: "Title a: copy" }));
    for (const part of ["نص a", "Sample a", "Source: Source a", "https://example.test/a"]) expect(writeText.mock.calls[0][0]).toContain(part);
    vi.unstubAllGlobals();
  });
});

describe("the hadith texts", () => {
  it("are complete, and there are some before the page is switched on", () => {
    if (FEATURES.hadith) expect(HADITHS.length).toBeGreaterThan(0);
    for (const h of HADITHS) {
      expect(h.arabic && h.url, h.id).toBeTruthy();
      for (const field of [h.topic, h.title, h.text, h.grade, h.source]) expect(field.bn && field.en, h.id).toBeTruthy();
    }
    expect(new Set(HADITHS.map((h) => h.id)).size).toBe(HADITHS.length);
  });
});
