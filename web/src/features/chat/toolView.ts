/** The part of a tool call these helpers read (kept free of api.ts so server tests can import them). */
type ToolCall = { name: string; input: Record<string, unknown> };

/** What the Input section shows (and Copy copies): the tool's main argument, or all of its input as JSON. */
export function mainInput(d: ToolCall): string {
  const str = (k: string) => (typeof d.input[k] === "string" && d.input[k] ? (d.input[k] as string) : null);
  switch (d.name) {
    case "Bash": return str("command") ?? json(d.input);
    case "Read": case "Edit": case "MultiEdit": case "Write": case "NotebookEdit": {
      const file = str("file_path") ?? str("notebook_path");
      return file ? shownPath(file) : json(d.input);
    }
    case "WebFetch": return str("url") ?? json(d.input);
    case "WebSearch": return str("query") ?? json(d.input);
  }
  return json(d.input);
}

const json = (v: unknown) => JSON.stringify(v, null, 2);

/** A file in a ticket's copy of the folder (`…/.ckanban-worktrees/<board>/<ticket>/src/a.ts`) as a path in the project (`src/a.ts`). */
export const shownPath = (path: string) => path.replace(/^.*\/\.ckanban-worktrees\/[^/]+\/[^/]+\//, "");

/** rm / ad: removed and added lines; same: an unchanged line around them; gap: between two edits. */
export type DiffLine = { kind: "rm" | "ad" | "same" | "gap"; text: string };

/** The sign before a diff line, as in a unified diff. */
export const DIFF_MARK = { rm: "-", ad: "+", same: " " } as const;

/** Same cap as tool output: a huge Write shouldn't freeze the chat. */
export const DIFF_MAX = 8000;

/** Edit / MultiEdit / Write as removed and added lines, the lines both sides share at the start and end as unchanged; null for other tools. */
export function editDiff(d: ToolCall): { lines: DiffLine[]; truncated: boolean } | null {
  const pairs: { old: string; new: string }[] = [];
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  if (d.name === "Edit") pairs.push({ old: s(d.input.old_string), new: s(d.input.new_string) });
  else if (d.name === "MultiEdit" && Array.isArray(d.input.edits)) for (const e of d.input.edits as any[]) pairs.push({ old: s(e?.old_string), new: s(e?.new_string) });
  else if (d.name === "Write") pairs.push({ old: "", new: s(d.input.content) });
  else return null;
  const lines: DiffLine[] = [];
  let size = 0;
  for (const [i, p] of pairs.entries()) {
    if (i) lines.push({ kind: "gap", text: "⋯" });
    // A closing newline ends the last line; it isn't a line of its own.
    const old = p.old ? p.old.replace(/\n$/, "").split("\n") : [];
    const fresh = p.new ? p.new.replace(/\n$/, "").split("\n") : [];
    let head = 0;
    while (head < old.length && head < fresh.length && old[head] === fresh[head]) head++;
    let tail = 0;
    while (tail < old.length - head && tail < fresh.length - head && old.at(-1 - tail) === fresh.at(-1 - tail)) tail++;
    const runs = [
      ["same", old.slice(0, head)], ["rm", old.slice(head, old.length - tail)], ["ad", fresh.slice(head, fresh.length - tail)],
      ["same", old.slice(old.length - tail)],
    ] as const;
    for (const [kind, text] of runs) {
      for (const line of text) {
        if (size > DIFF_MAX) return { lines, truncated: true };
        size += line.length + 1;
        lines.push({ kind, text: line });
      }
    }
  }
  return { lines, truncated: false };
}
