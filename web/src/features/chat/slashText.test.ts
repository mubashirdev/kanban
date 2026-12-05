import { expect, test } from "bun:test";
import { argQuery, currentArgs, matchArgs, matchCommands, type SlashCommand } from "./slashText";

const c = (name: string, kind: SlashCommand["kind"], source: SlashCommand["source"], description = ""): SlashCommand => ({ name, kind, source, description });
const list = [
  c("superpowers:brainstorming", "skill", "plugin", "Explore ideas"),
  c("caveman:caveman", "skill", "plugin", "Terse mode"),
  c("simplify", "skill", "claude"),
  c("review-pr", "skill", "user", "Review a GitHub PR"),
  c("model", "builtin", "board", "Switch model"),
  c("mode", "builtin", "board", "Set when Claude asks"),
  c("compact", "builtin", "claude", "Summarise the conversation"),
  c("remote", "command", "project", "Talks to the model server"),
];
const names = (l: SlashCommand[]) => l.map((x) => x.name);

test("no query: commands first, then the user's own, each plugin, then Claude Code's", () => {
  expect(names(matchCommands(list, ""))).toEqual([
    "compact", "mode", "model", "remote", "review-pr", "caveman:caveman", "superpowers:brainstorming", "simplify",
  ]);
});

test("a query ranks exact, prefix, substring, then description", () => {
  expect(names(matchCommands(list, "mode"))).toEqual(["mode", "model", "remote", "caveman:caveman"]);
  expect(names(matchCommands(list, "mo"))).toEqual(["mode", "model", "remote", "caveman:caveman"]);
  expect(names(matchCommands(list, "brain"))).toEqual(["superpowers:brainstorming"]);
  expect(names(matchCommands(list, "rvw"))).toEqual(["review-pr"]);
});

test("argument suggestions after /model, /effort and /mode", () => {
  expect(argQuery("/model ", 7)).toEqual({ command: "model", query: "" });
  expect(argQuery("/effort ultra", 13)).toEqual({ command: "effort", query: "ultra" });
  expect(argQuery("/review-pr ", 11)).toBeNull();
  expect(matchArgs("effort", "ultra").map((a) => a.value)).toEqual(["ultracode on", "ultracode off"]);
  expect(matchArgs("mode", "plan")).toEqual([]);
  expect(currentArgs({ effort: "ultracode" })).toEqual({ model: ["default"], effort: ["xhigh", "ultracode on"], mode: ["bypassPermissions"] });
});
