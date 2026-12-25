// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { WithIntl } from "@/components/prayer/test-utils";
import { toggleBookmark } from "@/lib/quran-bookmarks";
import { writeLastRead } from "@/lib/quran-last-read";
import { QuranSurahList } from "./quran-surah-list";

window.scrollTo = (() => {}) as typeof window.scrollTo;

beforeEach(() => {
  // No API in tests: the embedded first-ten list is used.
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function renderList(locale: "bn" | "en" = "bn") {
  const node: ReactNode = (
    <WithIntl locale={locale}>
      <QuranSurahList />
    </WithIntl>
  );
  const root = createRootRoute({ component: Outlet });
  const index = createRoute({ getParentRoute: () => root, path: "/", component: () => node });
  const router = createRouter({
    routeTree: root.addChildren([index]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  await act(async () => {
    render(<RouterProvider router={router} />);
  });
  await screen.findByTestId("surah-list");
}

describe("Quran list", () => {
  it("shows the title and caption, and one linked row per surah with a Bengali-digit badge", async () => {
    await renderList();
    expect(screen.getByRole("heading", { level: 1, name: "কুরআন" })).toBeInTheDocument();
    const rows = within(screen.getByTestId("surah-list")).getAllByRole("link");
    expect(rows).toHaveLength(10);
    expect(rows[1]).toHaveAttribute("href", "/quran/2");
    expect(rows[1]).toHaveTextContent("আল-বাকারা");
    expect(rows[1]).toHaveTextContent("মাদানি · ২৮৬ আয়াত");
    expect(rows[0]).toHaveTextContent("মাক্কি · ৭ আয়াত");
    expect(within(rows[1]).getAllByText("২").length).toBeGreaterThan(0);
  });

  it("the para tab lists all 30 with links to where each begins", async () => {
    await renderList();
    fireEvent.click(screen.getByRole("button", { name: "পারা" }));
    const rows = within(screen.getByTestId("juz-list")).getAllByRole("link");
    expect(rows).toHaveLength(30);
    expect(rows[1]).toHaveTextContent("পারা ২");
    expect(rows[1]).toHaveTextContent("আল-বাকারা · আয়াত ১৪২");
    expect(rows[1].getAttribute("href")).toContain("ayah-142");
    expect(rows[29]).toHaveAttribute("href", "/quran/78");
  });

  it("the bookmarks tab explains itself when empty, then lists marked ayahs and removes them", async () => {
    await renderList("en");
    fireEvent.click(screen.getByRole("button", { name: "Bookmarks" }));
    expect(screen.getByText(/No bookmarks yet/)).toBeInTheDocument();
    act(() => void toggleBookmark({ surah: 2, ayah: 255 }));
    const list = screen.getByTestId("bookmark-list");
    expect(within(list).getByRole("link")).toHaveTextContent("Al-Baqara");
    expect(within(list).getByRole("link").getAttribute("href")).toContain("ayah-255");
    fireEvent.click(within(list).getByRole("button", { name: "Remove bookmark" }));
    expect(screen.getByText(/No bookmarks yet/)).toBeInTheDocument();
  });

  it("filters by name or number and reports the count", async () => {
    await renderList();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "বাকারা" } });
    expect(within(screen.getByTestId("surah-list")).getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("১টি পাওয়া গেছে");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "৩" } });
    expect(within(screen.getByTestId("surah-list")).getAllByRole("link")[0]).toHaveAttribute("href", "/quran/3");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "৯৯৯" } });
    expect(screen.getByText("কোনো সূরা পাওয়া যায়নি", { exact: false })).toBeInTheDocument();
  });

  it("a reference goes straight to that ayah", async () => {
    await renderList();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "২:২৫৫" } });
    const link = within(screen.getByTestId("reference-result")).getByRole("link");
    expect(link).toHaveTextContent("আল-বাকারা");
    expect(link).toHaveTextContent("আয়াত ২৫৫");
    expect(link).toHaveAttribute("href", "/quran/2#ayah-255");
  });

  it("words are searched in the translations once the typing stops, marked, each with its reference", async () => {
    const found = { total: 1, results: [{ surah: 2, ayah: 153, bengali: "নমুনা বাক্যে ধৈর্যের কথা", english: "" }] };
    vi.mocked(fetch).mockImplementation(async (url) =>
      String(url).includes("q=") ? Response.json(found) : Promise.reject(new Error("offline")),
    );
    await renderList();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ধৈর্য" } });
    const link = within(await screen.findByTestId("ayah-results")).getByRole("link");
    expect(link).toHaveTextContent("আল-বাকারা ২:১৫৩");
    expect(link).toHaveAttribute("href", "/quran/2#ayah-153");
    expect(link.querySelector("mark")).toHaveTextContent("ধৈর্যের");
    expect(vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes("q="))).toHaveLength(1);
  });

  it("renders in English", async () => {
    await renderList("en");
    expect(screen.getByRole("heading", { level: 1, name: "Quran" })).toBeInTheDocument();
    expect(screen.getAllByTestId("surah-list")[0]).toHaveTextContent("Meccan · 7 Ayahs");
  });
});

describe("Last read card", () => {
  it("is hidden when nothing has been read", async () => {
    await renderList();
    expect(screen.queryByTestId("last-read-card")).toBeNull();
  });

  it("is hidden for corrupt storage", async () => {
    localStorage.setItem("rp_quran_last_read", "{broken");
    await renderList();
    expect(screen.queryByTestId("last-read-card")).toBeNull();
  });

  it("shows the surah, the ayah and a continue link to that ayah", async () => {
    writeLastRead({ surah: 2, ayah: 255 });
    await renderList();
    const card = await screen.findByTestId("last-read-card");
    expect(card).toHaveTextContent("যেখানে থেমেছিলেন");
    expect(within(card).getByRole("heading", { name: "আল-বাকারা" })).toBeInTheDocument();
    expect(card).toHaveTextContent("আয়াত ২৫৫");
    const link = within(card).getByRole("link", { name: /আজ এখান থেকে আবার শুরু করুন/ });
    expect(link.getAttribute("href")).toContain("/quran/2");
    expect(link.getAttribute("href")).toContain("ayah-255");
  });

  it("clamps a stale ayah to the surah length", async () => {
    writeLastRead({ surah: 1, ayah: 200 });
    await renderList();
    const card = await screen.findByTestId("last-read-card");
    expect(card).toHaveTextContent("আয়াত ৭");
    expect(within(card).getByRole("link", { name: /আজ এখান থেকে আবার শুরু করুন/ }).getAttribute("href")).toContain("ayah-7");
  });

  it("falls back to the surah number when its name is not loaded", async () => {
    writeLastRead({ surah: 67, ayah: 1 });
    await renderList();
    const card = await screen.findByTestId("last-read-card");
    expect(within(card).getByRole("heading", { name: "সূরা ৬৭" })).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: /আজ এখান থেকে আবার শুরু করুন/ })).toHaveAttribute("href", "/quran/67");
  });
});
