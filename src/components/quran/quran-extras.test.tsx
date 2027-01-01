// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import { AyahWords, TafsirSheet } from "./quran-extras";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const open = (answer: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(answer);
  vi.stubGlobal("fetch", fetchMock);
  render(<WithIntl><TafsirSheet surah={2} ayah={5} onClose={() => {}} /></WithIntl>);
  return fetchMock;
};

describe("TafsirSheet", () => {
  it("shows the tafsir and the notes with their sources, bold where the publisher has it", async () => {
    const fetchMock = open(Response.json({ short: "নমুনা", notes: { meaning: "অর্থ [১]", text: "<b>শিরোনাম</b> টীকা <i>x" } }));
    expect(await screen.findByText("নমুনা")).toHaveAttribute("lang", "bn");
    expect(screen.getByText("শিরোনাম").tagName).toBe("B");
    expect(screen.getByText(/টীকা <i>x/)).toBeInTheDocument();
    expect(screen.getAllByText(/QuranEnc\.com/)).toHaveLength(2);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/quran?surah=2&extra=tafsir&ayah=5");
  });

  it("says so when the text is damaged at its source, or cannot load", async () => {
    open(Response.json({ short: null, notes: null }));
    expect(await screen.findByText(/উৎসের লেখায় ত্রুটি/)).toBeInTheDocument();
    cleanup();
    open(new Response(null, { status: 503 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("লোড করা যায়নি");
  });
});

it("a <b> without its end does not make the rest of the notes bold", async () => {
  open(Response.json({ short: "নমুনা", notes: { meaning: "অর্থ", text: "<b> এক <b>দুই</b> তিন" } }));
  expect((await screen.findByText("দুই")).tagName).toBe("B");
  expect(screen.getByText(/এক/).tagName).toBe("P");
  expect(screen.getByText(/তিন/)).not.toHaveTextContent("<b>");
});

it("AyahWords puts each meaning under its word, in its own language", () => {
  render(<AyahWords words={[{ arabic: "ع", sound: "s", meaning: "অর্থ", lang: "bn" }]} />);
  expect(screen.getByRole("listitem")).toHaveTextContent("عঅর্থ");
  expect(screen.getByText("অর্থ")).toHaveAttribute("lang", "bn");
});
