import { expect, test } from "bun:test";
import { popupPlace } from "./popupPlace";

// A 714px screen; with the keyboard up, iOS 27 Safari leaves 384px visible and scrolls the page up 330px.
const noKeyboard = { shift: 0, visible: 714, full: 714 };
const keyboard = { shift: 330, visible: 384, full: 714 };

test("keyboard up: the list goes above the message box, inside the part of the screen left", () => {
  expect(popupPlace({ top: 250, bottom: 376 }, 6, 340, keyboard)).toEqual({ bottom: 714 - 330 - 250 + 6, maxHeight: 238 });
});

test("a field near the top: the list goes below it, never taller than the room there", () => {
  expect(popupPlace({ top: 100, bottom: 140 }, 6, 340, noKeyboard)).toEqual({ top: 146, maxHeight: 340 });
  expect(popupPlace({ top: 60, bottom: 100 }, 6, 340, keyboard)).toEqual({ top: 330 + 106, maxHeight: 272 });
});
