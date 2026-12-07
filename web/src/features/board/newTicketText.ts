// Plain helpers for the New ticket form, kept apart from the component so tests can import them.

/** The quiet line in the New ticket form when the new ticket will be a main ticket (http.ts: top level, not added to a feature, not continuing a Claude Code chat). */
export const MAIN_HINT = "You talk to this ticket. For bigger work Claude splits it into tasks that run on their own, and the Tasks tab shows the progress.";
export const mainHint = (partOf: string | undefined, sessionId: string | undefined) => (partOf || sessionId ? null : MAIN_HINT);

/** A model as the New ticket chip says it: "Sonnet" for an alias, a full id as it is. */
export const modelWord = (m: string) => {
  const a = /^(opus|sonnet|haiku|fable)(\[1m\])?$/i.exec(m.trim());
  return a ? a[1][0].toUpperCase() + a[1].slice(1).toLowerCase() + (a[2] ? " (1M)" : "") : m;
};

/** The New ticket form's small chip: only what runs ("Opus · high", "Default model"), and whether both are the board's. */
export function runsOn(o: { model: string; effort: string; boardModel: string | null; boardEffort: string | null }): { what: string; boardDefault: boolean } {
  const m = o.model || o.boardModel;
  const e = o.effort || o.boardEffort;
  return { what: [m ? modelWord(m) : "Default model", e].filter(Boolean).join(" · "), boardDefault: !o.model && !o.effort };
}

// The first link of each kind the placeholder title can name, with its short name.
const LINK_NAMES: [RegExp, (m: RegExpExecArray) => string][] = [
  [/github\.com\/[\w.-]+\/([\w.-]+)\/pull\/(\d+)/i, (m) => `PR ${m[1]}#${m[2]}`],
  [/github\.com\/[\w.-]+\/([\w.-]+)\/issues\/(\d+)/i, (m) => `Issue ${m[1]}#${m[2]}`],
  [/linear\.app\/[^/\s]+\/issue\/([a-z][a-z0-9]*-\d+)/i, (m) => m[1].toUpperCase()],
  [/[\w-]+\.slack\.com\/archives\//i, () => "Slack thread"],
];

/**
 * The title a ticket gets when the user leaves it blank: a short name for the description's first link (a PR, an
 * issue, a Linear issue, a Slack thread) or its first line. A placeholder: the ticket's first run renames it.
 */
export function linkTitle(body: string): string {
  let first: { at: number; name: string } | null = null;
  for (const [re, name] of LINK_NAMES) {
    const m = re.exec(body);
    if (m && (!first || m.index < first.at)) first = { at: m.index, name: name(m) };
  }
  if (first) return first.name;
  const plain = body.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  const line = plain.split("\n").map((l) => l.replace(/^[\s#>*-]+/, "").trim()).find(Boolean) ?? "";
  return line.length > 80 ? `${line.slice(0, 79)}…` : line || "New ticket";
}
