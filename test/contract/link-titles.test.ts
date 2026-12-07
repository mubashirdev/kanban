// Outside-in contract: a ticket whose title the New ticket form made from a link (`autoTitle: true`). The ticket's own
// run may replace that placeholder title (its rules ask it to); a typed title stays the user's, and any new title
// ends the placeholder.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Daemon, startDaemon } from "./daemon";

let d: Daemon;
const SLUG = "links";
const base = `/api/profiles/${SLUG}`;
const ownRun = (id: string) => ({ "x-ckanban-run": `${SLUG}/${id}` });

beforeAll(async () => {
  d = await startDaemon();
  expect((await d.api("POST", "/api/profiles", { name: "Links", path: d.project })).status).toBe(201);
}, 60_000);

afterAll(async () => {
  await d?.stop();
}, 30_000);

test("the own run renames a placeholder title once; a typed title stays the user's", async () => {
  const made = await d.api("POST", `${base}/tickets`, { title: "PR kanban#55", autoTitle: true, body: "https://github.com/a/kanban/pull/55" });
  expect(made.status).toBe(201);
  expect(made.data.autoTitle).toBe(true);
  const id = made.data.id;
  const file = join(d.home, "profiles", SLUG, "tickets", id, "ticket.md");
  expect(readFileSync(file, "utf8")).toContain("autoTitle: true");

  const renamed = await d.api("PATCH", `${base}/tickets/${id}`, { title: "PR review: quick reply buttons" }, ownRun(id));
  expect(renamed.status).toBe(200);
  expect(renamed.data).toMatchObject({ title: "PR review: quick reply buttons", autoTitle: false });
  // The placeholder is gone, so the run can't rename it again.
  expect((await d.api("PATCH", `${base}/tickets/${id}`, { title: "Again" }, ownRun(id))).status).toBe(403);

  const typed = await d.api("POST", `${base}/tickets`, { title: "My own words" });
  expect(typed.data.autoTitle).toBeUndefined();
  expect((await d.api("PATCH", `${base}/tickets/${typed.data.id}`, { title: "x" }, ownRun(typed.data.id))).status).toBe(403);
  // The placeholder mark allows the title only, nothing else.
  const other = await d.api("POST", `${base}/tickets`, { title: "Slack thread", autoTitle: true });
  expect((await d.api("PATCH", `${base}/tickets/${other.data.id}`, { title: "Fix: import", body: "x" }, ownRun(other.data.id))).status).toBe(403);
});
