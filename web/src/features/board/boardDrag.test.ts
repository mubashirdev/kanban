import { expect, test } from "bun:test";
import type { Active, Over } from "@dnd-kit/core";
import { collision, DRAG_ANNOUNCEMENTS } from "./boardDrag";

const rect = { top: 0, left: 0, width: 100, height: 100, right: 100, bottom: 100 };
const column = { id: "col:review", key: "col:review", data: { current: { status: "review" } }, rect: { current: rect }, disabled: false, node: { current: null } };

test("a pointer drop outside every column hits nothing, so the drag is cancelled", () => {
  const args = {
    active: { id: "t_1" }, collisionRect: rect, droppableRects: new Map([["col:review", rect]]),
    droppableContainers: [column], pointerCoordinates: { x: 500, y: 500 },
  } as unknown as Parameters<typeof collision>[0];
  expect(collision(args)).toEqual([]);
  expect(collision({ ...args, pointerCoordinates: { x: 50, y: 50 } }).map((hit) => hit.id)).toEqual(["col:review"]);
});

test("drag announcements name the card's title and the column, not their ids", () => {
  const active = { id: "t_20261204_89pn", data: { current: { status: "backlog", title: "Fix login" } } } as unknown as Active;
  const over = { id: "col:review", data: { current: { status: "review" } } } as unknown as Over;
  expect(DRAG_ANNOUNCEMENTS.onDragStart({ active })).toBe('Picked up "Fix login".');
  expect(DRAG_ANNOUNCEMENTS.onDragEnd({ active, over })).toBe('Dropped "Fix login" in Review.');
  expect(DRAG_ANNOUNCEMENTS.onDragEnd({ active, over: null })).not.toContain("t_20261204_89pn");
  expect(DRAG_ANNOUNCEMENTS.onDragCancel({ active, over })).toContain("Fix login");
});
