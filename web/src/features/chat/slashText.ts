import { fuzzyMatch } from "../../lib/fuzzy";
import { aliasLabel, MODELS } from "../../lib/models";

/** A slash command a ticket chat can run (GET <ticket>/commands). */
export interface SlashCommand {
  name: string;
  kind: "skill" | "command" | "builtin";
  /** claude: bundled with Claude Code; board: the board runs it itself. */
  source: "user" | "project" | "plugin" | "claude" | "board";
  description: string;
}

/** Picker sections, like Claude Code's: commands first, then the user's own skills, each plugin's, then Claude Code's. */
export function slashGroup(c: SlashCommand): { order: number; label: string } {
  if (c.kind === "builtin") return { order: 0, label: "Commands" };
  if (c.source === "user" || c.source === "project") return { order: 1, label: "Your skills and commands" };
  if (c.source === "plugin") return { order: 2, label: `Plugin · ${c.name.slice(0, c.name.indexOf(":"))}` };
  return { order: 3, label: "Claude Code skills" };
}

/** The `/query` being typed: only as the message's first word, with the caret still in it. */
export function slashQuery(value: string, caret: number): string | null {
  if (!value.startsWith("/")) return null;
  const word = value.slice(1, caret);
  return /^[\w.:-]*$/.test(word) && !/\s/.test(value.slice(0, caret)) ? word : null;
}

/**
 * Matches for the query. No query: every command by section. Otherwise ranked like Claude Code's menu: exact name,
 * then name prefix, then name substring, then description; built-ins win ties. Fuzzy matches only when nothing else fits.
 */
export function matchCommands(list: SlashCommand[], query: string): SlashCommand[] {
  const q = query.toLowerCase();
  const group = (c: SlashCommand) => slashGroup(c);
  if (!q) return [...list].sort((a, b) => group(a).order - group(b).order || group(a).label.localeCompare(group(b).label) || a.name.localeCompare(b.name));
  const scored = list.flatMap((c) => {
    const name = c.name.toLowerCase();
    // Plugin skills match on their own name too: "/brain" finds superpowers:brainstorming.
    const short = name.slice(name.lastIndexOf(":") + 1);
    // A skill's own name beats its plugin's: "/re" means retro before respond-io:anything.
    const score = short.startsWith(q) ? 0 : 1;
    const tier = name === q || short === q ? 0 : short.startsWith(q) || name.startsWith(q) ? 1 : name.includes(q) ? 2 : c.description.toLowerCase().includes(q) ? 3 : -1;
    return tier < 0 ? [] : [{ c, tier, score }];
  });
  const found = scored.length ? scored : list.flatMap((c) => {
    const m = fuzzyMatch(c.name.toLowerCase(), q);
    return m ? [{ c, tier: 4, score: m.score }] : [];
  });
  return found
    .sort((a, b) => a.tier - b.tier || a.score - b.score || group(a.c).order - group(b.c).order || a.c.name.localeCompare(b.c.name))
    .map((s) => s.c);
}

/** Built-ins that take nothing after their name: Tab completes them without a trailing space. */
const NO_ARGS = new Set(["plan", "interrupt", "terminal", "context"]);
export const takesArgs = (c: SlashCommand) => !(c.kind === "builtin" && NO_ARGS.has(c.name));

export interface SlashArg { value: string; description: string }

/** What the board's /model, /effort and /mode accept (chat/slash.rs), offered after `/model ` and the rest. */
export const SLASH_ARGS: Record<string, SlashArg[]> = {
  model: [...MODELS.map((m) => ({ value: m, description: aliasLabel(m) ?? m })), { value: "default", description: "The board's model" }],
  effort: [
    { value: "low", description: "Quickest, least thinking" },
    { value: "medium", description: "Balanced" },
    { value: "high", description: "Thinks harder" },
    { value: "xhigh", description: "Thinks much harder" },
    { value: "max", description: "Most thinking, slowest" },
    { value: "ultracode on", description: "Helper agents for every big task (uses much more of your plan)" },
    { value: "ultracode off", description: "No helper-agent workflows" },
    { value: "default", description: "The board's effort" },
  ],
  mode: [
    { value: "default", description: "Ask before edits and commands" },
    { value: "acceptEdits", description: "Allow edits, ask before commands" },
    { value: "plan", description: "Plan first, change nothing until you approve" },
    { value: "auto", description: "Claude decides what to ask" },
    { value: "bypassPermissions", description: "Never ask" },
  ],
};

/** The argument being typed after `/model `, `/effort ` or `/mode `, with the caret at the end of the message. */
export function argQuery(value: string, caret: number): { command: string; query: string } | null {
  if (value.slice(caret).trim()) return null;
  const m = /^\/(\w+)\s+([^\n]*)$/.exec(value.slice(0, caret));
  return m && SLASH_ARGS[m[1]] ? { command: m[1], query: m[2] } : null;
}

/** Arguments starting with the query; none once it names one exactly (nothing left to pick, Enter sends). */
export function matchArgs(command: string, query: string): SlashArg[] {
  const q = query.trim().toLowerCase();
  const list = SLASH_ARGS[command] ?? [];
  if (list.some((a) => a.value.toLowerCase() === q)) return [];
  return list.filter((a) => a.value.toLowerCase().startsWith(q));
}

/** The values the ticket uses now, marked in the argument list (unset: the board default). */
export function currentArgs(t: { model?: string | null; effort?: string | null; ultracode?: boolean | null; permissionMode?: string | null }): Record<string, string[]> {
  // "ultracode" saved as the effort (the first version) reads as xhigh with ultracode on.
  const ultra = t.ultracode ?? (t.effort === "ultracode" ? true : null);
  return {
    model: [t.model || "default"],
    effort: [(t.effort === "ultracode" ? "xhigh" : t.effort) || "default", ...(ultra === null ? [] : [ultra ? "ultracode on" : "ultracode off"])],
    mode: [t.permissionMode || "bypassPermissions"],
  };
}

/** The command a sent message starts with, if it's one the chat knows. */
export function messageCommand(text: string, list: SlashCommand[] | null): SlashCommand | null {
  const name = /^\/([\w.:-]+)(?=\s|$)/.exec(text.trim())?.[1];
  return (name && list?.find((c) => c.name === name)) || null;
}

/** The note under a sent command: what ran it. */
export function commandNote(c: SlashCommand | null): string {
  if (!c) return "Runs command";
  if (c.source === "board") return "Board command";
  const from = c.source === "claude" ? "Claude Code" : c.source;
  return c.kind === "skill" ? `Runs skill · ${from}` : c.kind === "command" ? `Runs command · ${from}` : "Claude Code command";
}

/** Tag shown on the right of a picker row. */
export function sourceLabel(c: SlashCommand): string {
  return c.source === "claude" ? "claude code" : c.source;
}

/** What may sit right before a `/` that starts a skill name in free text: start, whitespace or an opening bracket/quote (not "a/b"). */
const BEFORE_SLASH = /[\s([{"'`]/;
const NAME_CHAR = /[\w.:-]/;

/** The `/query` the caret is in anywhere in a description, if any: `start` is the index of the `/`. */
export function inlineSlashQuery(value: string, caret: number): { start: number; query: string } | null {
  let i = caret;
  while (i > 0 && caret - i < 80 && NAME_CHAR.test(value[i - 1])) i--;
  if (i === 0 || value[i - 1] !== "/") return null;
  const at = i - 1;
  if (at > 0 && !BEFORE_SLASH.test(value[at - 1])) return null;
  return { start: at, query: value.slice(i, caret) };
}

/** Replace the `/query` at `start` (and the rest of that word) with `/name `; caret goes after the space. */
export function insertInlineCommand(value: string, start: number, name: string): { value: string; caret: number } {
  let end = start + 1;
  while (end < value.length && NAME_CHAR.test(value[end])) end++;
  const head = `/${name}`;
  const rest = value.slice(end);
  const sep = /^\s/.test(rest) ? "" : " ";
  return { value: value.slice(0, start) + head + sep + rest, caret: start + head.length + 1 };
}

/** Text split into plain parts and `/name` mentions of known commands (trailing punctuation stays text). */
export function splitCommandMentions(text: string, known: (name: string) => boolean): (string | { name: string })[] {
  const out: (string | { name: string })[] = [];
  const re = /\/([A-Za-z0-9][\w:-]*(?:\.[\w:-]+)*)/g;
  let last = 0;
  for (let m: RegExpExecArray | null; (m = re.exec(text)); ) {
    if (m.index > 0 && !BEFORE_SLASH.test(text[m.index - 1])) continue;
    // Part of a path ("/skills/x") rather than a mention.
    if (text[m.index + m[0].length] === "/" || !known(m[1])) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({ name: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
