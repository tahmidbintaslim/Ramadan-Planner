// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import { FitraSection, ZakatContent } from "./zakat-content";

afterEach(cleanup);

function setup() {
  render(
    <WithIntl>
      <ZakatContent />
    </WithIntl>,
  );
}

describe("ZakatContent", () => {
  it("starts with every field empty (no sample nisab, no ০ prefills) and placeholders", () => {
    setup();
    for (const id of ["cash", "gold", "investments", "debts", "nisab"]) {
      const input = document.getElementById(id) as HTMLInputElement;
      expect(input.value, id).toBe("");
      expect(input.placeholder, id).not.toMatch(/^[০0]$/);
    }
    expect(screen.getByLabelText(/নিসাবের পরিমাণ/)).toHaveAttribute("placeholder", "আজকের দাম অনুযায়ী লিখুন");
  });

  it("states the nisab basis without assuming a price, and calls nothing due until nisab is entered", () => {
    setup();
    const hint = screen.getByTestId("nisab-hint");
    expect(hint).toHaveTextContent("৮৭.৪৮ গ্রাম সোনা");
    expect(hint).toHaveTextContent("৬১২.৩৬ গ্রাম রুপা");
    expect(document.body.textContent).not.toMatch(/৮৫,?০০০|85,?000/);
    fireEvent.change(document.getElementById("cash")!, { target: { value: "২০০০০০" } });
    expect(screen.getByTestId("zakat-status")).toHaveAttribute("data-status", "no-nisab");
    fireEvent.change(document.getElementById("nisab")!, { target: { value: "১০০০০০" } });
    expect(screen.getByTestId("zakat-status")).toHaveAttribute("data-status", "due");
    expect(screen.getByTestId("zakat-status")).toHaveTextContent("৫,০০০.০০");
    fireEvent.change(document.getElementById("nisab")!, { target: { value: "৩০০০০০" } });
    expect(screen.getByTestId("zakat-status")).toHaveAttribute("data-status", "below");
  });
});

describe("fitra", () => {
  it("says the rate is not published, shows no rate, and multiplies the one the person types", () => {
    render(
      <WithIntl>
        <FitraSection announced={null} />
      </WithIntl>,
    );
    expect(screen.getByTestId("fitra-rate")).toHaveTextContent("এখনো প্রকাশ করেনি");
    // Last year's rate is never offered.
    expect(document.body.textContent).not.toMatch(/১১০|২,?৮০৫/);
    expect(screen.getByTestId("fitra-total")).toHaveTextContent("—");
    fireEvent.change(screen.getByLabelText("পরিবারে কতজন"), { target: { value: "৫" } });
    fireEvent.change(screen.getByLabelText("জনপ্রতি ফিতরা"), { target: { value: "১২০" } });
    expect(screen.getByTestId("fitra-total")).toHaveTextContent("৬০০.০০");
  });

  it("shows a published rate with its source and date", () => {
    render(
      <WithIntl locale="en">
        <FitraSection announced={{ hijriYear: 1448, lowest: 7, highest: 9, announced: "2027-02-20", sourceUrl: "https://islamicfoundation.gov.bd/notice" }} />
      </WithIntl>,
    );
    const rate = screen.getByTestId("fitra-rate");
    expect(rate).toHaveTextContent("7");
    expect(rate).toHaveTextContent("9");
    expect(rate).toHaveTextContent("20 February 2027");
    expect(screen.getByRole("link", { name: /Islamic Foundation/ })).toHaveAttribute("href", "https://islamicfoundation.gov.bd/notice");
    // The person still chooses their own rate.
    expect(screen.getByTestId("fitra-total")).toHaveTextContent("—");
  });
});
