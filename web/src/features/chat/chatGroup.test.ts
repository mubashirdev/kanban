import { expect, test } from "bun:test";
import type { SessionEntry } from "../../lib/api";
import { group, runsOfSteps } from "./ChatParts";

const entry = (uuid: string, kind: string, role = "assistant") => ({ uuid, kind, role, text: uuid }) as unknown as SessionEntry;

test("group: thinking folds into the steps around it, so a run of work is one block", () => {
  const blocks = group([entry("think1", "thinking"), entry("tool1", "tool"), entry("think2", "thinking"), entry("tool2", "tool"), entry("reply", "text")]);
  expect(blocks.map((b) => (b.kind === "entry" ? b.e.uuid : `${b.kind}:${b.items.map((t) => t.uuid).join(",")}`)))
    .toEqual(["tools:think1,tool1,think2,tool2", "reply"]);
});

test("group: thinking with no step after it stays on its own", () => {
  const blocks = group([entry("reply", "text"), entry("think", "thinking"), entry("reply2", "text")]);
  expect(blocks.map((b) => b.kind)).toEqual(["entry", "entry", "entry"]);
});

test("runsOfSteps: each thought alone, tool calls in between kept together", () => {
  const runs = runsOfSteps([entry("t1", "thinking"), entry("a", "tool"), entry("b", "tool"), entry("t2", "thinking"), entry("c", "tool")]);
  expect(runs.map((r) => r.map((e) => e.uuid).join(","))).toEqual(["t1", "a,b", "t2", "c"]);
});
