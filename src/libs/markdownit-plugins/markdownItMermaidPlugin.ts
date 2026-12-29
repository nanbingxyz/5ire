// @ts-expect-error markdown-it has no bundled types.
import type MarkdownIt from "markdown-it";

export default function markdownItMermaidPlugin(md: MarkdownIt) {
  const defaultFence = md.renderer.rules.fence;

  md.renderer.rules.fence = (tokens: Array<{ content: string; info: string }>, index: number, ...rest: unknown[]) => {
    const token = tokens[index];
    const firstLine = token.content.trim().split("\n", 1)[0].trim();
    const isImplicitDiagram =
      firstLine === "gantt" || firstLine === "sequenceDiagram" || /^graph (?:TB|BT|RL|LR|TD);?$/.test(firstLine);

    if (token.info.trim() !== "mermaid" && !isImplicitDiagram) {
      return defaultFence(tokens, index, ...rest);
    }

    return `<pre class="mermaid" data-mermaid-source>${md.utils.escapeHtml(token.content.trim())}</pre>\n`;
  };
}
