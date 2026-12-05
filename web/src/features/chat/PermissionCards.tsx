import { useState } from "react";
import { api, type PermissionAsk, type PermissionMode, type PermissionSuggestion, type SessionEntry, type Ticket } from "../../lib/api";
import { DIFF_MARK, editDiff, shownPath } from "./toolView";
import { Markdown } from "./Transcript";

/** Permission modes in plain words (the run settings' picker and the plan card's "then" choice). */
export const MODE_LABELS: Record<PermissionMode, string> = {
  bypassPermissions: "Never ask",
  default: "Ask before edits and commands",
  acceptEdits: "Allow edits, ask before commands",
  plan: "Plan first",
  auto: "Auto (Claude decides what to ask)",
};

const text = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : JSON.stringify(v, null, 2));

/** What the tool would do, readable: a command, a file with its change, else the input as JSON. */
function AskInput({ ask }: { ask: PermissionAsk }) {
  const input = ask.input ?? {};
  const file = shownPath(text(input.file_path ?? input.notebook_path));
  if (ask.tool === "Bash") {
    return <>{!!input.description && <p className="ask-desc">{text(input.description)}</p>}<pre className="ask-code">{text(input.command)}</pre></>;
  }
  if (ask.tool === "Edit" || ask.tool === "MultiEdit") {
    const diff = editDiff({ name: ask.tool, input })!;
    return (
      <>
        <p className="ask-file">{file}</p>
        <pre className="ask-code ask-diff">
          {diff.lines.map((l, i) => (
            <span key={i} className={l.kind === "rm" ? "ask-del" : l.kind === "ad" ? "ask-add" : undefined}>
              {l.kind === "gap" ? l.text : `${DIFF_MARK[l.kind]} ${l.text}`}{"\n"}
            </span>
          ))}
          {diff.truncated && "…(truncated)"}
        </pre>
      </>
    );
  }
  if (ask.tool === "Write") return <><p className="ask-file">{file}</p><pre className="ask-code">{text(input.content)}</pre></>;
  return <pre className="ask-code">{text(input)}</pre>;
}

/** "Always allow Bash(npm test:*)" or "Allow edits for the rest of this chat", from Claude Code's suggestion. */
export function suggestionLabel(s: PermissionSuggestion[]): string {
  const first = s[0];
  if (first?.type === "setMode" && first.mode) return `Allow, then ${MODE_LABELS[first.mode as PermissionMode]?.toLowerCase() ?? first.mode}`;
  const rules = s.flatMap((x) => x.rules ?? []).map((r) => (r.ruleContent ? `${r.toolName}(${r.ruleContent})` : r.toolName));
  return rules.length ? `Always allow ${rules.join(", ")}` : "Always allow";
}

function useAnswer(slug: string, ticket: Ticket, ask: PermissionAsk, onError: (m: string) => void) {
  const [busy, setBusy] = useState(false);
  const answer = (decision: "allow" | "always" | "deny", extra?: { message?: string; mode?: PermissionMode }) => {
    setBusy(true);
    api.answerPermission(slug, ticket.id, ask.id, decision, extra).catch((e) => {
      setBusy(false);
      onError(e.message);
    });
  };
  return { busy, answer };
}

/** A tool Claude wants to use, waiting for the user's OK: what it would do, then Allow, Deny or Always allow. */
function ApprovalCard({ slug, ticket, ask, onError }: { slug: string; ticket: Ticket; ask: PermissionAsk; onError: (m: string) => void }) {
  const { busy, answer } = useAnswer(slug, ticket, ask, onError);
  const suggestions = ask.suggestions ?? [];
  return (
    <div className="ask-card" role="group" aria-label={`Claude asks to use ${ask.tool}`}>
      <div className="ask-title">Allow {ask.title || ask.tool}?</div>
      {ask.description && ![ask.title, ask.input?.description, shownPath(text(ask.input?.file_path ?? ask.input?.notebook_path))].includes(ask.description) && <p className="ask-desc">{ask.description}</p>}
      <AskInput ask={ask} />
      <div className="ask-actions">
        <button className="btn primary small" disabled={busy} onClick={() => answer("allow")}>Allow</button>
        {suggestions.length > 0 && <button className="btn small" disabled={busy} onClick={() => answer("always")}>{suggestionLabel(suggestions)}</button>}
        <button className="btn small" disabled={busy} onClick={() => answer("deny")}>Deny</button>
      </div>
    </div>
  );
}

/** The plan Claude wrote in plan mode: Approve (and pick how it goes on), or Keep planning with what to change. */
function PlanCard({ slug, ticket, ask, onError }: { slug: string; ticket: Ticket; ask: PermissionAsk; onError: (m: string) => void }) {
  const { busy, answer } = useAnswer(slug, ticket, ask, onError);
  const [mode, setMode] = useState<PermissionMode>("default");
  const [note, setNote] = useState("");
  return (
    <div className="ask-card plan-card" role="group" aria-label="Claude's plan">
      <div className="ask-title">Claude's plan</div>
      <div className="plan-body"><Markdown text={text(ask.input?.plan)} /></div>
      <label className="plan-then">
        Then
        <select value={mode} onChange={(e) => setMode(e.target.value as PermissionMode)}>
          {(["default", "acceptEdits", "bypassPermissions"] as const).map((m) => <option key={m} value={m}>{MODE_LABELS[m]}</option>)}
        </select>
      </label>
      <textarea className="plan-note" rows={2} placeholder="What should change? (for Keep planning)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="ask-actions">
        <button className="btn primary small" disabled={busy} onClick={() => answer("allow", { mode })}>Approve</button>
        <button className="btn small" disabled={busy} onClick={() => answer("deny", { message: note.trim() || "Keep planning: the user didn't approve this plan yet." })}>Keep planning</button>
      </div>
    </div>
  );
}

export function PermissionCards({ slug, ticket, onError }: { slug: string; ticket: Ticket; onError: (m: string) => void }) {
  return (
    <>
      {(ticket.permissionAsks ?? []).map((a) => a.tool === "ExitPlanMode"
        ? <PlanCard key={a.id} slug={slug} ticket={ticket} ask={a} onError={onError} />
        : <ApprovalCard key={a.id} slug={slug} ticket={ticket} ask={a} onError={onError} />)}
    </>
  );
}

/** Claude's latest to-do list (TodoWrite) as a checklist. */
export function TodoCard({ todos }: { todos: NonNullable<SessionEntry["todos"]> }) {
  const done = todos.filter((t) => t.status === "completed").length;
  return (
    <div className="todo-card" aria-label="Claude's to-do list">
      <div className="todo-title">To-do · {done}/{todos.length} done</div>
      <ul>
        {todos.map((t, i) => (
          <li key={i} className={`todo-${t.status}`}>
            <span aria-hidden>{t.status === "completed" ? "☑" : t.status === "in_progress" ? "◐" : "☐"}</span>
            <span>{t.status === "in_progress" && t.activeForm ? t.activeForm : t.content}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A thinking block, folded (like Claude Code's). */
export function ThinkingBlock({ text: t }: { text: string }) {
  return (
    <details className="ev ev-thinking chat-thinking">
      <summary>Thinking</summary>
      <div className="thinking-body"><Markdown text={t} /></div>
    </details>
  );
}
