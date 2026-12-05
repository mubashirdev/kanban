// The Edit tool's diff (tool rows and the "Allow Edit?" card) and the file path they show.
import { expect, test } from "bun:test";
import { editDiff, mainInput, shownPath } from "./toolView";

test("an edit that adds after unchanged lines shows those lines as unchanged, not removed and added again", () => {
  const d = editDiff({ name: "Edit", input: {
    old_string: "  return a + b;\n}",
    new_string: "  return a + b;\n}\n\nexport function subtract(a, b) {\n  return a - b;\n}",
  } })!;
  expect(d.lines).toEqual([
    { kind: "same", text: "  return a + b;" },
    { kind: "same", text: "}" },
    { kind: "ad", text: "" },
    { kind: "ad", text: "export function subtract(a, b) {" },
    { kind: "ad", text: "  return a - b;" },
    { kind: "ad", text: "}" },
  ]);
});

test("a changed middle line keeps the lines around it as unchanged; a Write is all added", () => {
  expect(editDiff({ name: "Edit", input: { old_string: "a\nb\nc", new_string: "a\nB\nc" } })!.lines).toEqual([
    { kind: "same", text: "a" }, { kind: "rm", text: "b" }, { kind: "ad", text: "B" }, { kind: "same", text: "c" },
  ]);
  expect(editDiff({ name: "Write", input: { content: "x\ny" } })!.lines).toEqual([{ kind: "ad", text: "x" }, { kind: "ad", text: "y" }]);
  // Removing lines: what is left on both sides stays unchanged.
  expect(editDiff({ name: "Edit", input: { old_string: "a\nb\na", new_string: "a" } })!.lines).toEqual([
    { kind: "same", text: "a" }, { kind: "rm", text: "b" }, { kind: "rm", text: "a" },
  ]);
});

test("a file in a ticket's copy of the folder shows as a path in the project", () => {
  const path = "/private/tmp/x/.ckanban-worktrees/my-board/t_20261204_abcd/src/math.ts";
  expect(shownPath(path)).toBe("src/math.ts");
  expect(shownPath("/Users/me/project/src/math.ts")).toBe("/Users/me/project/src/math.ts");
  expect(mainInput({ name: "Edit", input: { file_path: path } })).toBe("src/math.ts");
});

test("editDiff: a closing newline on the new text is not an added blank line", () => {
  expect(editDiff({ name: "Edit", input: { old_string: "  return a + b;\n}", new_string: "  return a + b;\n}\nfunction subtract() {}\n" } })!.lines).toEqual([
    { kind: "same", text: "  return a + b;" }, { kind: "same", text: "}" }, { kind: "ad", text: "function subtract() {}" },
  ]);
});
