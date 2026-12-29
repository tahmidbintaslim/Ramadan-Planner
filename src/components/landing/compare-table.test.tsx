// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import { CompareTable } from "./compare-table";

afterEach(cleanup);

it("fills every cell, links each app's listing, and shows the picked app on a phone", () => {
  render(
    <WithIntl>
      <CompareTable />
    </WithIntl>,
  );
  const rows = screen.getAllByRole("row");
  const [head, ...body] = rows;
  expect(within(head).getAllByRole("link").map((a) => a.getAttribute("href"))).toHaveLength(5);
  expect(head.querySelectorAll("img")).toHaveLength(5);
  for (const row of body) {
    const cells = within(row).getAllByRole("cell");
    expect(cells).toHaveLength(6);
    // A missing translation would render its key.
    for (const cell of cells) expect(cell.textContent).toMatch(/^[^a-zA-Z.]+$/);
  }
  const shown = () => within(body[0]).getAllByRole("cell").slice(1).map((c) => !c.className.includes("hidden")).indexOf(true);
  expect(shown()).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Muslim Pro" }));
  expect(shown()).toBe(2);
});
