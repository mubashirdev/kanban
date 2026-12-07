import { expect, test } from "bun:test";
import { linkTitle } from "./newTicketText";

test("linkTitle: a short name for the description's first link, else its first line", () => {
  expect(linkTitle("review https://github.com/respond-io/service/pull/4512 please")).toBe("PR service#4512");
  expect(linkTitle("https://github.com/acme/web/issues/45")).toBe("Issue web#45");
  expect(linkTitle("see https://linear.app/respondio/issue/rio-123/agent-replies-twice")).toBe("RIO-123");
  expect(linkTitle("https://respondio.slack.com/archives/C029/p1700 has the PR https://github.com/a/b/pull/1")).toBe("Slack thread");
  expect(linkTitle("![shot](/a.png)\n## [Fix the import](http://x) today\nmore")).toBe("Fix the import today");
  expect(linkTitle("x".repeat(100))).toHaveLength(80);
  expect(linkTitle("  \n")).toBe("New ticket");
});
