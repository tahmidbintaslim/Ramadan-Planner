import { expect, it } from "vitest";
import { popupScreen } from "./settings-popup";

it("knows which links open in the popup", () => {
  expect(popupScreen("/settings")).toBe("list");
  expect(popupScreen("/settings/account")).toBe("account");
  expect(popupScreen("/reminders")).toBe("reminders");
  for (const page of ["/privacy", "/support", "/sign-in", "/settings/nope", "/settings/toString"]) expect(popupScreen(page)).toBeNull();
});
