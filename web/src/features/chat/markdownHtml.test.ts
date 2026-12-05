// What the user typed shows as typed: HTML in their message is text (markdownHtml.ts).
import { expect, test } from "bun:test";
import { markdownHtml } from "./markdownHtml";

test("HTML in the user's message is escaped; markdown still renders", () => {
  const html = markdownHtml("<script>alert(2)</script>\n<img src=x onerror=alert(1)> **bold**\n\n![image](/api/attachments/a.png)", true);
  expect(html).toContain("&lt;script&gt;alert(2)&lt;/script&gt;");
  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(html).toContain("<strong>bold</strong>");
  expect(html).toContain('<img src="/api/attachments/a.png" alt="image">');
  expect(html).not.toContain("<script>");
  // The HTML block's lines stay lines.
  expect(markdownHtml("<div>\na\n</div>", true).trim()).toBe("<p>&lt;div&gt;<br>a<br>&lt;/div&gt;</p>");
});

test("Claude's replies still render HTML (sanitized later)", () => {
  expect(markdownHtml("<b>hi</b>")).toContain("<b>hi</b>");
});
