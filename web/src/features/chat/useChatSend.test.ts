// A send that fails puts its message back in the box without losing what was typed meanwhile (useChatSend.ts,
// QuickChat.tsx use restoredDraft for it).
import { expect, test } from "bun:test";
import { restoredDraft } from "../ticket/rewindText";

test("the failed message comes back above the text typed while it was on its way", () => {
  expect(restoredDraft("message A", "message B")).toBe("message A\n\nmessage B");
  expect(restoredDraft("message A", "")).toBe("message A");
  // Two failed sends: both come back.
  expect(restoredDraft("message C", restoredDraft("message A", ""))).toBe("message C\n\nmessage A");
});
