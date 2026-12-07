import { useEffect, useState } from "react";
import { api, type Profile, type Ticket } from "../../lib/api";
import { EFFORTS, modelLabel, modelOptions, resolveRun } from "../../lib/models";
import { Select } from "../../components/Select";

/**
 * "Opus 5.5 ▾  medium ▾" in the chat's message box: this ticket's model and effort, like the line under Claude's own
 * message box. Each opens a list (a bottom sheet on a phone); "" is the board's default. A new model switches the
 * running chat at once (routes.rs apply_live); effort has no live switch, so it applies when the next run starts.
 */
export function RunPicker({ profile, ticket, running, onError }: { profile: Profile; ticket: Ticket; running: boolean; onError: (msg: string) => void }) {
  // Claude Code's own default model and effort, for "Board default (…)" when the board sets none.
  const [claude, setClaude] = useState<{ model?: string | null; effort?: string | null } | null>(null);
  useEffect(() => {
    if (!profile.model || !profile.effort) api.claudeDefaults().then(setClaude, () => {});
  }, [profile.model, profile.effort]);
  const save = (patch: { model?: string | null; effort?: string | null }) =>
    api.updateTicket(profile.slug, ticket.id, patch).catch((e) => onError(`Not saved: ${e.message}`));
  const board = resolveRun({ main: ticket.main }, profile, claude);
  const runs = resolveRun(ticket, profile, claude);
  const model = ticket.model ?? "";
  // "ultracode" saved as the effort (the first version) reads as xhigh.
  const effort = ticket.effort === "ultracode" ? "xhigh" : ticket.effort ?? "";
  const effortWhen = running ? "From your next message after this run" : "From your next message";
  return (
    <span className="run-pick">
      <Select className="run-pick-item" ariaLabel={`Model: ${modelLabel(runs.model)}`} value={model} onChange={(v) => save({ model: v || null })}
        note={<><b>Model</b>{running ? "A new model switches the running chat now" : "From your next message"}</>}
        renderValue={() => modelLabel(runs.model)}
        options={[{ value: "", label: `Board default (${board.model ? modelLabel(board.model) : "Claude's default"})` }, ...modelOptions(ticket.model)]} />
      <Select className="run-pick-item" ariaLabel={`Effort: ${runs.effort ?? "default"}`} value={effort} onChange={(v) => save({ effort: v || null })}
        note={<><b>Effort</b>{effortWhen}</>}
        renderValue={() => runs.effort ?? "default effort"}
        options={[{ value: "", label: `Board default (${board.effort ?? "Claude's default"})` }, ...EFFORTS.map((e) => ({ value: e, label: e }))]} />
    </span>
  );
}
