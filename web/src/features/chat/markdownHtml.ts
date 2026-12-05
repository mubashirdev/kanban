import { marked } from "marked";

// Only ~~text~~ is strikethrough: GFM also takes single ~, so "~$1.5 ... (~$30" came out struck through.
marked.use({ tokenizer: { del: (src) => (src.startsWith("~~") ? false : undefined) } });

// What the user typed shows as typed: HTML in it is text, not tags (markdown, pictures and code still render).
const NO_HTML = new marked.Renderer();
NO_HTML.html = ({ text, block }) => {
  const shown = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // An HTML block keeps its lines, like a paragraph with line breaks.
  return block ? `<p>${shown.trimEnd().replace(/\n/g, "<br>")}</p>` : shown;
};

/** Markdown to HTML before sanitizing (Transcript.tsx Markdown); `noHtml`: raw HTML in the text shows as text. */
export function markdownHtml(text: string, noHtml?: boolean): string {
  return marked.parse(text, { async: false, breaks: true, ...(noHtml && { renderer: NO_HTML }) }) as string;
}
