import type { IChatResponseMessage } from "intellichat/types";
import type IChatReader from "./IChatReader";
import OpenAIReader from "./OpenAIReader";

/**
 * Infer streams thinking text as `delta.reasoning`. Fall back to it when a chunk has no
 * `delta.reasoning_content`, so reasoning-only chunks still reach the callbacks.
 */
export default class InferReader extends OpenAIReader implements IChatReader {
  protected parseReply(chunk: string): IChatResponseMessage {
    const reply = super.parseReply(chunk);
    if (!reply.reasoning) {
      const reasoning = JSON.parse(chunk).choices?.[0]?.delta?.reasoning;
      if (typeof reasoning === "string") {
        reply.reasoning = reasoning;
      }
    }
    return reply;
  }
}
