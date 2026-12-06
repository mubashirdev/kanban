// The shared outputs list: repeated asks within GAP_MS become one ask when the gap ends.
import { expect, test } from "bun:test";
import { GAP_MS, recentOutputs } from "./outputsOnce";

test("asks in a burst share one ask after the gap, which sees the newest list", async () => {
  let asks = 0;
  const board = async () => [{ name: `file${++asks}`, size: 1, updatedAt: "" }];
  const get = (reuseMs = 0) => recentOutputs(board, "b", "t1", reuseMs);
  expect((await get())[0].name).toBe("file1");
  // Opening the chat right after reuses the panel's list.
  expect((await get(5000))[0].name).toBe("file1");
  // Three more asks inside the gap: one ask when it ends serves all of them.
  const burst = await Promise.all([get(), get(), get()]);
  expect(burst.map((l) => l[0].name)).toEqual(["file2", "file2", "file2"]);
  expect(asks).toBe(2);
}, GAP_MS + 2000);
