// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./sheet";

const watchers: { onclose: (() => void) | null; destroy: () => void }[] = [];
class FakeCloseWatcher {
  onclose: (() => void) | null = null;
  destroy = vi.fn();
  constructor() {
    watchers.push(this);
  }
}
vi.stubGlobal("CloseWatcher", FakeCloseWatcher);
afterEach(() => {
  cleanup();
  watchers.length = 0;
});

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <WithIntl>
      <button onClick={() => setOpen(true)}>open</button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetTitle>title</SheetTitle>
          <SheetDescription>text</SheetDescription>
        </SheetContent>
      </Sheet>
    </WithIntl>
  );
}
const openSheet = () => {
  render(<Page />);
  const opener = screen.getByText("open");
  opener.focus();
  fireEvent.click(opener);
  return opener;
};

it("takes the back button only while a sheet is open, and closes it", async () => {
  render(<Page />);
  expect(watchers).toHaveLength(0);
  fireEvent.click(screen.getByText("open"));
  await waitFor(() => expect(watchers).toHaveLength(1));
  act(() => watchers[0].onclose?.());
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(watchers[0].destroy).toHaveBeenCalled();
});

it("gives focus back to the button that opened it", async () => {
  const opener = openSheet();
  fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(opener));
});
