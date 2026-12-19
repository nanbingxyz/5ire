import { describe, expect, test } from "@jest/globals";
import AnthropicReader from "../../src/intellichat/readers/AnthropicReader";
import OpenAIReader from "../../src/intellichat/readers/OpenAIReader";

class MockReader {
  private cursor = 0;
  constructor(private chunks: string[]) {}
  public async read() {
    if (this.cursor >= this.chunks.length) {
      return { value: undefined, done: true };
    }
    return { value: new TextEncoder().encode(this.chunks[this.cursor++]), done: false };
  }
}

const asStream = (chunks: string[]) => new MockReader(chunks) as unknown as ReadableStreamDefaultReader<Uint8Array>;

describe("tool calls without arguments", () => {
  test("OpenAIReader returns empty arguments for a tool that streams no argument text", async () => {
    const body = [
      `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", function: { name: "get_time", arguments: "" } }] } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "tool_calls" }] })}\n\n`,
      "data: [DONE]\n\n",
    ];
    const errors: unknown[] = [];
    const result = await new OpenAIReader(asStream(body)).read({
      onError: (e) => errors.push(e),
      onProgress: () => {},
      onToolCalls: () => {},
    });
    expect(errors).toEqual([]);
    expect(result.tool).toEqual({ id: "call_1", name: "get_time", args: {} });
  });

  test("AnthropicReader returns empty arguments when the only input_json_delta is empty", async () => {
    const body = [
      `data: ${JSON.stringify({ type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_1", name: "get_time", input: {} } })}\n\n`,
      `data: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: "" } })}\n\n`,
      `data: ${JSON.stringify({ type: "message_stop" })}\n\n`,
    ];
    const errors: unknown[] = [];
    const result = await new AnthropicReader(asStream(body)).read({
      onError: (e) => errors.push(e),
      onProgress: () => {},
      onToolCalls: () => {},
    });
    expect(errors).toEqual([]);
    expect(result.tool).toEqual({ id: "toolu_1", name: "get_time", args: {} });
  });
});
