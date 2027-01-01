// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import { PEACE_API_URL } from "@/config/peace-api";
import { BENGALI_WITHHELD } from "@/lib/quran-text";
import { MeaningSearch } from "./meaning-search";

// The results link to the reader; these tests need no router.
vi.mock("@/components/shared/link", () => ({ Link: (props: ComponentProps<"a">) => <a {...props} /> }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const AYAH = {
  id: "q:2:153",
  kind: "quran",
  reference: "Al-Baqarah 2:153",
  referenceBengali: "সূরা আল-বাকারা ২:১৫৩",
  arabic: "يَا أَيُّهَا الَّذِينَ آمَنُوا",
  english: "O you who have believed",
  bengali: "হে মুমিনগণ",
};
const HADITH = { id: "h:malik:7", kind: "hadith", reference: "Muwatta Malik", arabic: null, english: "Whoever tries to be patient", bengali: null };

function stubFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function search(locale: "bn" | "en" = "bn") {
  render(
    <WithIntl locale={locale}>
      <MeaningSearch query="ধৈর্য" />
    </WithIntl>,
  );
}

describe("MeaningSearch", () => {
  it("sends nothing until it is asked, then shows ayahs only, under the notice, linked to the reader", async () => {
    const fetchMock = stubFetch({ matches: [AYAH, HADITH] });
    search();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "অর্থ দিয়ে খুঁজুন" }));

    const list = await screen.findByTestId("meaning-results");
    expect(fetchMock).toHaveBeenCalledWith(PEACE_API_URL, expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ query: "ধৈর্য", kinds: ["quran"], limit: 6 });
    expect(screen.getByText(/কোনো ফতোয়া নয়/)).toBeInTheDocument();
    const links = within(list).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/quran/2#ayah-153");
    expect(links[0]).toHaveTextContent("সূরা আল-বাকারা ২:১৫৩");
    expect(links[0]).toHaveTextContent("হে মুমিনগণ");
    expect(screen.getByText(/তানযিল থেকে/)).toBeInTheDocument();
    // Hadith wait for a scholar: never shown, even if the API returns one.
    expect(screen.queryByText("Whoever tries to be patient")).not.toBeInTheDocument();
  });

  it("withholds a damaged Bengali translation, as the reader does", async () => {
    stubFetch({ matches: [{ ...AYAH, bengali: "হে 2453;মুমিনগণ" }] });
    search();
    fireEvent.click(screen.getByRole("button", { name: "অর্থ দিয়ে খুঁজুন" }));
    expect(await screen.findByText(BENGALI_WITHHELD)).toBeInTheDocument();
  });

  it("says when nothing is found, and when the API is rate limited, and can be tried again", async () => {
    stubFetch({ error: "rate_limited" }, 429);
    search("en");
    fireEvent.click(screen.getByRole("button", { name: "Search by meaning" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many searches right now");
    stubFetch({ matches: [HADITH] });
    fireEvent.click(screen.getByRole("button", { name: "Search by meaning" }));
    expect(await screen.findByText(/Nothing found by meaning/)).toBeInTheDocument();
  });

  it("says it is searching, and gives up with an error instead of waiting forever", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => AbortSignal.abort());
    let give!: () => void;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => new Promise((_, reject) => {
        give = () => init.signal?.aborted && reject(init.signal.reason);
      })),
    );
    search();
    fireEvent.click(screen.getByRole("button", { name: "অর্থ দিয়ে খুঁজুন" }));
    expect(screen.getByText(/খোঁজা হচ্ছে/)).toBeInTheDocument();
    give();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    timeout.mockRestore();
  });

  it("writes a Bengali reference with Bengali digits, whatever the API sends", async () => {
    stubFetch({ matches: [{ ...AYAH, referenceBengali: "সূরা আল-বাকারা 2:153" }] });
    search();
    fireEvent.click(screen.getByRole("button", { name: "অর্থ দিয়ে খুঁজুন" }));
    expect(await screen.findByText("সূরা আল-বাকারা ২:১৫৩")).toBeInTheDocument();
  });
});
