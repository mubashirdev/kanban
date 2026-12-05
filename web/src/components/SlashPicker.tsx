import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { api } from "../lib/api";
import { useLayer } from "../lib/layers";
import { argQuery, inlineSlashQuery, insertInlineCommand, matchArgs, matchCommands, SLASH_ARGS, slashGroup, slashQuery, sourceLabel, takesArgs, type SlashCommand } from "../features/chat/slashText";

const GAP = 6;

/** The textarea's combobox attributes while a picker's list is open (SlashPicker, SnippetPicker). */
export const comboAria = (listId: string, activeId: string | undefined) => ({
  role: "combobox", "aria-expanded": true, "aria-controls": listId, "aria-activedescendant": activeId, "aria-autocomplete": "list" as const,
});
const STALE_MS = 30_000;

// Per ticket (its worktree decides the project skills) or per board; refetched when older than STALE_MS.
const cache = new Map<string, { at: number; list: SlashCommand[] }>();
/** Requests on their way, so the chat and the description box opening together ask once. */
const asking = new Map<string, Promise<SlashCommand[]>>();

/** What `/` can run in this ticket's chat, or in the board's folder without a ticket. null while loading. */
export function useSlashCommands(slug: string, ticketId?: string): SlashCommand[] | null {
  const key = `${slug}/${ticketId ?? ""}`;
  const [list, setList] = useState<SlashCommand[] | null>(() => cache.get(key)?.list ?? null);
  useEffect(() => {
    setList(cache.get(key)?.list ?? null);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < STALE_MS) return;
    let live = true;
    let req = asking.get(key);
    if (!req) {
      req = ticketId ? api.commands(slug, ticketId) : api.boardCommands(slug);
      asking.set(key, req);
      const mine = req;
      void mine.then((l) => cache.set(key, { at: Date.now(), list: l }), () => {}).finally(() => {
        if (asking.get(key) === mine) asking.delete(key);
      });
    }
    req.then((l) => {
      if (live) setList(l);
    }).catch(() => {});
    return () => { live = false; };
  }, [key]);
  return list;
}

/**
 * `/name` picker for the chat composer, like Claude Code's: typing `/` as the message's first character lists
 * built-in commands first, then skills and custom commands in sections. ↑↓ choose, Tab completes the name, Enter runs it
 * (`onRun`), Esc closes. After `/model `, `/effort ` or `/mode ` it lists their values, the current one marked.
 * `inline` (descriptions): `/` opens it at any word start, and the pick (Enter or Tab) replaces just that word.
 * Wire `handlers` onto the textarea and call `onKeyDown` first in its key handler (true = handled).
 */
export function useSlashPicker({ commands, ref, setValue, inline = false, onRun, current }: {
  commands: SlashCommand[] | null;
  ref: RefObject<HTMLTextAreaElement | null>;
  setValue: (v: string) => void;
  inline?: boolean;
  /** Chat: sends a picked command (Enter). Without it, Enter inserts like Tab. */
  onRun?: (text: string) => void;
  /** Values the ticket uses now, per command (currentArgs). */
  current?: Record<string, string[]>;
}) {
  // arg: the command whose value is being typed (`/model so`), else the `/name` itself is.
  const [q, setQ] = useState<{ start: number; query: string; arg?: string } | null>(null);
  const query = q?.query ?? null;
  const [active, setActive] = useState(0);
  // Esc closes the picker for this one `/` (chat: until the message no longer starts with "/").
  const dismissed = useRef<number | null>(null);
  const caret = useRef<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();

  const args = q?.arg ? matchArgs(q.arg, q.query) : [];
  const matches = query !== null && !q?.arg && commands ? matchCommands(commands, query) : [];
  const count = q?.arg ? args.length : matches.length;
  const open = query !== null && count > 0;

  useLayer(() => {
    if (q) dismissed.current = q.start;
    setQ(null);
  }, { active: open });

  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current === null || !el) return;
    el.focus();
    el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  // Keep the chosen row in view while arrowing through a long list.
  useLayoutEffect(() => {
    list.current?.querySelector(".slash-item.on")?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const update = () => {
    const el = ref.current;
    if (!el || el.selectionStart !== el.selectionEnd) return setQ(null);
    let next: { start: number; query: string; arg?: string } | null;
    if (inline) next = inlineSlashQuery(el.value, el.selectionStart);
    else {
      const word = slashQuery(el.value, el.selectionStart);
      const arg = word === null ? argQuery(el.value, el.selectionStart) : null;
      next = word !== null ? { start: 0, query: word } : arg ? { start: 0, query: arg.query, arg: arg.command } : null;
    }
    // Chat: a dismissed picker stays closed until the message no longer starts with "/".
    if (inline ? !next || next.start !== dismissed.current : !el.value.startsWith("/")) dismissed.current = null;
    if (next && next.start === dismissed.current) return setQ(null);
    if (next?.start !== q?.start || next?.query !== query || next?.arg !== q?.arg) {
      // A value list starts on the ticket's current value, so Enter right away changes nothing.
      const mine = next?.arg ? current?.[next.arg] ?? [] : [];
      setActive(Math.max(0, next?.arg ? matchArgs(next.arg, next.query).findIndex((a) => mine.includes(a.value)) : 0));
    }
    setQ(next);
  };

  const fill = (text: string) => {
    caret.current = text.length;
    setValue(text);
    setQ(null);
  };

  /** Tab or a click fills the box; Enter runs the pick (a command with values opens their list instead). */
  const pick = (i: number, run: boolean) => {
    const el = ref.current;
    if (!el || !q) return;
    if (q.arg) {
      const a = args[i];
      if (!a) return;
      const text = `/${q.arg} ${a.value}`;
      if (run && onRun) {
        setQ(null);
        onRun(text);
      } else fill(text);
      return;
    }
    const c = matches[i];
    if (!c) return;
    if (inline) {
      const r = insertInlineCommand(el.value, q.start, c.name);
      caret.current = r.caret;
      setValue(r.value);
      setQ(null);
      return;
    }
    // Replace the first word, keep whatever was typed after it.
    const rest = el.value.replace(/^\/\S*\s?/, "");
    if (run && onRun && !(c.kind === "builtin" && SLASH_ARGS[c.name])) {
      setQ(null);
      onRun(rest.trim() ? `/${c.name} ${rest}` : `/${c.name}`);
      return;
    }
    const head = `/${c.name}${takesArgs(c) || rest ? " " : ""}`;
    caret.current = head.length;
    setValue(head + rest);
    setQ(null);
  };

  const onKeyDown = (e: React.KeyboardEvent): boolean => {
    if (!open || e.nativeEvent.isComposing) return false;
    const go = (d: number) => setActive((a) => (a + d + count) % count);
    const plain = !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey;
    if (e.key === "ArrowDown") go(1);
    else if (e.key === "ArrowUp") go(-1);
    else if (e.key === "Enter" && plain) pick(active, true);
    else if (e.key === "Tab" && plain) pick(active, false);
    else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  };

  let popup: React.ReactNode = null;
  const el = ref.current;
  if (open && el) {
    const rect = el.getBoundingClientRect();
    // Descriptions can sit in a narrow panel: wide enough to read what a skill does anyway.
    const width = Math.min(560, window.innerWidth - 16, Math.max(inline ? 380 : 300, rect.width - 24));
    const style: CSSProperties = { left: Math.min(rect.left + 12, window.innerWidth - width - 8), width };
    if (rect.top > 300) style.bottom = window.innerHeight - rect.top + GAP;
    else style.top = rect.bottom + GAP;
    const row = (i: number, key: string, name: ReactNode, title: string, description: string, tag: string) => (
      <div key={key} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={`slash-item${i === active ? " on" : ""}`}
        onMouseEnter={() => setActive(i)} onClick={() => pick(i, false)}>
        <b title={title}>{name}</b>
        <span title={description}>{description}</span>
        {tag && <em className="snippet-scope">{tag}</em>}
      </div>
    );
    let body: ReactNode;
    if (q?.arg) {
      const mine = current?.[q.arg] ?? [];
      body = args.map((a, i) => row(i, a.value, <span className="slash-name">{a.value}</span>, a.value, a.description, mine.includes(a.value) ? "current" : ""));
    } else {
      // Section headers only for the full list; a filtered list is one ranking, best first.
      let last = "";
      body = matches.map((c, i) => {
        const label = slashGroup(c).label;
        const header = !query && label !== last ? <div key={`h-${label}`} className="slash-group" role="presentation">{label}</div> : null;
        last = label;
        const description = c.description || (c.source === "claude" ? "Claude Code skill" : "");
        return [header, row(i, c.name, <>
          {/* A long plugin namespace gives way first: the skill's own name stays readable. */}
          <span className="slash-ns">/{c.name.includes(":") ? c.name.slice(0, c.name.lastIndexOf(":") + 1) : ""}</span>
          <span className="slash-name">{c.name.slice(c.name.lastIndexOf(":") + 1)}</span>
        </>, `/${c.name}`, description, sourceLabel(c))];
      });
    }
    popup = createPortal(
      <div ref={list} id={listId} className="snippet-pop slash-pop" role="listbox" aria-label={q?.arg ? `/${q.arg} values` : "Slash commands"} style={style} onMouseDown={(e) => e.preventDefault()}>
        {body}
        <div className="snippet-foot">{q?.arg ? "↑↓ choose · Enter applies · Tab fills · Esc closes" : onRun ? `↑↓ choose · Enter runs · Tab completes · Esc closes · ${count} available` : `Type to filter · ${count} available`}</div>
      </div>,
      document.body,
    );
  }

  return {
    popup,
    onKeyDown,
    /** Spread on the textarea; re-checks the `/query` whenever the text or caret moves. */
    handlers: { onSelect: update, onBlur: () => setQ(null) },
    /** While the list is open, spread on the textarea: it owns the list, so screen readers follow ↑↓ (null: closed). */
    aria: open ? comboAria(listId, `${listId}-${active}`) : null,
  };
}
