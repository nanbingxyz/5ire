import { describe, expect, jest, test } from "@jest/globals";
import OllamaReader from "../../src/intellichat/readers/OllamaChatReader";

describe("OllamaReader", () => {
  test("keeps streamed thinking separate from the answer and counts tokens", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of [
          { message: { content: "", thinking: "Working " }, done: false },
          { message: { thinking: "it out." }, done: false },
          { message: { content: "The answer." }, done: false },
          {
            message: { content: "" },
            done: true,
            prompt_eval_count: 12,
            eval_count: 4,
          },
        ]) {
          controller.enqueue(encoder.encode(JSON.stringify(chunk) + "\n"));
        }
        controller.close();
      },
    });
    const onError = jest.fn();
    const onProgress = jest.fn();
    const response = await new OllamaReader(stream.getReader()).read({
      onError,
      onProgress,
      onToolCalls: jest.fn(),
    });

    expect(onError).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenCalledWith("", "Working ");
    expect(onProgress).toHaveBeenCalledWith("", "it out.");
    expect(response).toMatchObject({
      content: "The answer.",
      reasoning: "Working it out.",
      inputTokens: 12,
      outputTokens: 4,
    });
  });
});
