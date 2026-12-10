import { describe, expect, test } from "@jest/globals";
import OllamaReader from "../../src/intellichat/readers/OllamaChatReader";

const call = (name: string, args: Record<string, unknown>) =>
  JSON.stringify({
    message: {
      content: "",
      tool_calls: [{ function: { name, arguments: args } }],
    },
    done: false,
  });

describe("OllamaReader tool calls", () => {
  test("does not merge the arguments of parallel tool calls", async () => {
    const encoded = new TextEncoder().encode(
      `${call("search", { query: "a" })}\n${call("fetch", { url: "https://example.org/" })}\n`,
    );
    const chunks = [
      { value: encoded, done: false },
      { value: undefined, done: true },
    ];
    const stream = { read: async () => chunks.shift() };
    const errors: unknown[] = [];
    const result = await new OllamaReader(stream as unknown as ReadableStreamDefaultReader<Uint8Array>).read({
      onError: (e) => errors.push(e),
      onProgress: () => {},
      onToolCalls: () => {},
    });
    expect(errors).toEqual([]);
    expect(result.tool?.name).toBe("search");
    expect(result.tool?.args).toEqual({ query: "a" });
  });

  test("uses the first call when both arrive in one tool_calls array", async () => {
    const both = JSON.stringify({
      message: {
        content: "",
        tool_calls: [
          { function: { name: "search", arguments: { query: "a" } } },
          { function: { name: "fetch", arguments: { url: "https://example.org/" } } },
        ],
      },
      done: false,
    });
    const done = JSON.stringify({
      message: { content: "" },
      done: true,
      prompt_eval_count: 3,
      eval_count: 4,
    });
    const chunks = [
      { value: new TextEncoder().encode(`${both}\n${done}\n`), done: false },
      { value: undefined, done: true },
    ];
    const errors: unknown[] = [];
    const result = await new OllamaReader({
      read: async () => chunks.shift(),
    } as unknown as ReadableStreamDefaultReader<Uint8Array>).read({
      onError: (e) => errors.push(e),
      onProgress: () => {},
      onToolCalls: () => {},
    });
    expect(errors).toEqual([]);
    expect(result.tool?.name).toBe("search");
    expect(result.tool?.args).toEqual({ query: "a" });
    expect(result.outputTokens).toBe(4);
  });
});
