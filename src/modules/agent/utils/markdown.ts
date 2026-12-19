import { Renderer, marked } from "marked";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const SAFE_HREF = /^(?:https?:|mailto:|#|\/)/i;

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

marked.use({
  renderer: {
    html: ({ text }) => escapeHtml(text),
    link({ href, tokens }) {
      const target = SAFE_HREF.test(href ?? "") ? (href ?? "#") : "#";
      return `<a href="${escapeHtml(target)}" target="_blank" rel="noreferrer">${this.parser.parseInline(tokens)}</a>`;
    },
    table(token) {
      const inner = Renderer.prototype.table.call(this, token);
      return `<div class="ts-md-scroll">${inner}</div>`;
    },
  },
});

export const renderMarkdown = (source: string) =>
  marked.parse(source, { async: false, gfm: true, breaks: true }) as string;
