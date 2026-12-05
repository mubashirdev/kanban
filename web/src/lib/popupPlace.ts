import type { CSSProperties } from "react";

/** What the screen looks like right now: how far iOS scrolled the page up (keyboard), the visible height, the full height. */
export interface ScreenView {
  shift: number;
  visible: number;
  full: number;
}

/**
 * Where a fixed popup for a text field goes (the / and @ lists): on the side of the field with more room on screen,
 * never taller than that room, so a phone keyboard never covers it. While iOS shows its keyboard, fixed boxes are
 * placed against the full-height page that is scrolled up by `shift`.
 */
export function popupPlace(field: { top: number; bottom: number }, gap: number, maxHeight: number, view: ScreenView): CSSProperties {
  const above = field.top - 2 * gap;
  const below = view.visible - field.bottom - 2 * gap;
  if (above >= below) return { bottom: view.full - view.shift - field.top + gap, maxHeight: Math.min(maxHeight, above) };
  return { top: view.shift + field.bottom + gap, maxHeight: Math.min(maxHeight, below) };
}
