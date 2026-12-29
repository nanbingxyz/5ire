/**
 * @jest-environment jsdom
 */
import { describe, expect, test } from "@jest/globals";
// @ts-expect-error markdown-it has no bundled types.
import MarkdownIt from "markdown-it";
import { parseChartOption } from "../../src/libs/markdownit-plugins/chartOption";
import markdownItEChartsPlugin from "../../src/libs/markdownit-plugins/markdownItEChartsPlugin";
import markdownItMermaidPlugin from "../../src/libs/markdownit-plugins/markdownItMermaidPlugin";

const markdown = new MarkdownIt().use(markdownItEChartsPlugin).use(markdownItMermaidPlugin);

function renderFence(language: string, source: string) {
  const doc = document.createElement("template");
  doc.innerHTML = markdown.render(["```" + language, source, "```"].join("\n"));
  return doc.content;
}

describe("diagram Markdown fences", () => {
  test("renders ECharts source as text and retains the original option data", () => {
    const source = "{title: {text: '<b>Sales & revenue</b>'}, series: []}";
    const output = renderFence("echarts", source);
    expect(output.querySelector("code")?.textContent).toBe(source);
    expect(output.querySelector("b")).toBeNull();
    expect(decodeURIComponent(output.querySelector("div")?.dataset.echartsConfig ?? "")).toBe(source);
  });

  test("renders Mermaid source as text for later diagram generation", () => {
    const source = 'graph LR\n  A["<b>Sales & revenue</b>"] --> B';
    const output = renderFence("mermaid", source);
    expect(output.querySelector("pre[data-mermaid-source]")?.textContent).toBe(source);
    expect(output.querySelector("b")).toBeNull();
  });
});

describe("parseChartOption", () => {
  test("accepts a JSON5 object only", () => {
    expect(parseChartOption("{series: [],}")).toEqual({ series: [] });
    expect(() => parseChartOption("[1, 2]")).toThrow();
    expect(() => parseChartOption("Chart options: {series: []}")).toThrow();
  });

  test("keeps chart data and restricts HTML tooltips, Data View, and links in nested options", () => {
    const input = `{
      baseOption: {
        tooltip: {renderMode: 'html'},
        toolbox: {feature: {dataView: {show: true}, restore: {show: true}}},
        title: {text: 'Sales', link: '/local-file', sublink: 'https://example.com'},
        series: [{type: 'bar', data: [1, 2]}],
      },
      options: [{tooltip: [{renderMode: 'html'}]}],
    }`;
    expect(parseChartOption(input)).toEqual({
      baseOption: {
        tooltip: { renderMode: "richText" },
        toolbox: { feature: { restore: { show: true } } },
        title: { text: "Sales", sublink: "https://example.com" },
        series: [{ type: "bar", data: [1, 2] }],
      },
      options: [{ tooltip: [{ renderMode: "richText" }] }],
    });
  });
});
