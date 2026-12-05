import { closestCenter, pointerWithin, rectIntersection, type Announcements, type CollisionDetection, type Over } from "@dnd-kit/core";
import { COLUMNS } from "./columns";

// Prefer whatever is under the pointer (a card beats its column); outside every column the drop is cancelled.
export const collision: CollisionDetection = (args) => {
  // Keyboard drags have no pointer: take what the moved card overlaps most (a card, else the column).
  if (!args.pointerCoordinates) {
    const overlap = rectIntersection(args);
    if (overlap.length) return [overlap[0]];
    return closestCenter(args);
  }
  const hits = pointerWithin(args);
  if (hits.length) {
    const card = hits.find((h) => !String(h.id).startsWith("col:"));
    return [card ?? hits[0]];
  }
  return [];
};

// Screen readers hear the card's title and the column's name, not their ids.
const columnName = (over: Over | null) => COLUMNS.find((c) => c.id === over?.data.current?.status)?.label;
export const DRAG_ANNOUNCEMENTS: Announcements = {
  onDragStart: ({ active }) => `Picked up "${active.data.current?.title}".`,
  onDragOver: ({ active, over }) => over ? `"${active.data.current?.title}" is over ${columnName(over)}.` : `"${active.data.current?.title}" is outside the columns.`,
  onDragEnd: ({ active, over }) => over ? `Dropped "${active.data.current?.title}" in ${columnName(over)}.` : `"${active.data.current?.title}" was put back.`,
  onDragCancel: ({ active }) => `Move cancelled. "${active.data.current?.title}" was put back.`,
};
