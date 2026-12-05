import { useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { useImagePaste } from "../../lib/imagePaste";
import { api, type Ticket } from "../../lib/api";
import { oldChat } from "./cacheNote";
import { type UndoInfo } from "./MessageActions";
import { messageCommand, type SlashCommand } from "./slashText";
import { type Pending } from "../../lib/pendingBubbles";
import { capMap } from "./chatMemo";
import { oldChatOk, OLD_CHAT_OK_MAX } from "./ChatParts";
import { restoredDraft } from "../ticket/rewindText";

/** A failed send that never reached the board (fetch throws a TypeError such as "Failed to fetch"). */
export const UNREACHABLE = "Couldn't reach the board. Check the connection and try again.";

/** Chat's Send: the old-chat ask, sending once and the optimistic bubble (moved from Chat.tsx). */
export function useChatSend({
  commands, draft, images, onError, onOpenTerminal, running, setDraft, setPending, setUndo, setUndone, slug, stickToBottom, stopping,
  ticket,
}: {
  commands: SlashCommand[] | null;
  draft: string;
  images: ReturnType<typeof useImagePaste>;
  onError: (m: string) => void;
  /** /terminal: resume this chat in the board's Terminal panel (the ticket menu's Open in Terminal). */
  onOpenTerminal?: () => void;
  running: boolean;
  setDraft: (next: string | ((prev: string) => string)) => void;
  setPending: Dispatch<SetStateAction<Pending[]>>;
  setUndo: Dispatch<SetStateAction<UndoInfo | null>>;
  setUndone: Dispatch<SetStateAction<string | null>>;
  slug: string;
  stickToBottom: MutableRefObject<boolean>;
  stopping: boolean;
  ticket: Ticket;
}) {
  // An old chat re-reads in full: the footer says so, and the first Send asks (Send anyway / Send in a fresh chat).
  const old = oldChat({ cache: ticket.session?.cache, running, freshSession: ticket.freshSession, now: Date.now() });
  const okKey = `${slug}/${ticket.id}`;
  const oldUnconfirmed = !!old && oldChatOk.get(okKey) !== old.at;
  const [askOld, setAskOld] = useState(false);
  const asking = askOld && oldUnconfirmed && !!draft.trim();
  /** /interrupt and /terminal act in this page; false for anything else. */
  const runLocal = (text: string): boolean => {
    const name = /^\/(interrupt|terminal)$/.exec(text.trim())?.[1];
    if (!name) return false;
    if (name === "interrupt") {
      if (!running) onError("Claude isn't working on this ticket: there is nothing to interrupt.");
      else api.interrupt(slug, ticket.id).then(() => setDraft(""), (e) => onError(e.message));
    } else if (running) onError("Wait until Claude is done: the chat can't run in two places");
    else if (!onOpenTerminal) onError("This chat can't open in the Terminal.");
    else {
      setDraft("");
      onOpenTerminal();
    }
    return true;
  };
  /** Send or Enter in the box (or a command the `/` picker runs): asks first on an old chat; Enter (or Send) again means send anyway. */
  const submit = (text: string = draft) => {
    if (!text.trim() || stopping || images.uploading || runLocal(text)) return;
    if (old && oldUnconfirmed) {
      if (!asking) {
        setAskOld(true);
        return;
      }
      oldChatOk.delete(okKey);
      oldChatOk.set(okKey, old.at);
      capMap(oldChatOk, OLD_CHAT_OK_MAX);
    }
    setAskOld(false);
    // An old chat the user confirmed (Send anyway, or Enter again): the server keeps it rather than starting fresh.
    send(text, { keep: !!old });
  };
  const sendingNow = useRef(new Set<string>());
  const sendFresh = () => {
    if (old) {
      oldChatOk.delete(okKey);
      oldChatOk.set(okKey, old.at);
      capMap(oldChatOk, OLD_CHAT_OK_MAX);
    }
    setAskOld(false);
    send(draft, { fresh: true });
  };

  const send = async (text: string, how: { fresh?: boolean; keep?: boolean } = {}) => {
    // A command goes as `/name args`, the way the server queues it and the session shows it.
    const t = messageCommand(text, commands) ? text.trim().replace(/^(\S+)\s+/, "$1 ") : text.trim();
    if (!t || stopping || images.uploading) return;
    // The same text already on its way (a double tap on a form's Send): sent once.
    if (sendingNow.current.has(t)) return;
    sendingNow.current.add(t);
    try {
      await sendOnce(t, how);
    } finally {
      sendingNow.current.delete(t);
    }
  };
  // A failed send of this text: sending it again reuses its id, so a first try that did arrive isn't delivered twice.
  const failedSend = useRef<{ text: string; id: string } | null>(null);
  const sendOnce = async (t: string, how: { fresh?: boolean; keep?: boolean }) => {
    images.clearError();
    stickToBottom.current = true;
    const steer = running;
    setPending((ps) => [...ps, { text: t, steer }]);
    setDraft("");
    setUndo(null);
    setUndone(null);
    try {
      const sendId = failedSend.current?.text === t ? failedSend.current.id : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      failedSend.current = { text: t, id: sendId };
      const r = await api.chat(slug, ticket.id, t, { ...how, sendId });
      failedSend.current = null;
      // Steering or waiting for a slot: the server queue now shows it. A reply it started keeps its plain bubble while the
      // board holds it until Claude reads it. /clear and /model: the board ran them, nothing reaches the session.
      if ((r.queued?.some((q) => q.text === t) && (steer || !r.running)) || messageCommand(t, commands)?.source === "board") setPending((ps) => ps.filter((p) => p.text !== t));
    } catch (e: any) {
      setPending((ps) => ps.filter((p) => p.text !== t));
      // Text typed while it was on its way stays, below the message that came back.
      setDraft((cur) => restoredDraft(t, cur));
      onError(e instanceof TypeError ? UNREACHABLE : e.message);
    }
  };
  return { asking, old, send, sendFresh, submit };
}
