import type { IChatResponseMessage } from "intellichat/types";
import BaseReader from "./BaseReader";
import type IChatReader from "./IChatReader";
import type { ITool } from "./IChatReader";

/**
 * OpenAIReader handles parsing of streaming and non-streaming responses from OpenAI's chat API.
 * It processes OpenAI's specific JSON format with choices and delta/message objects.
 */
export default class OpenAIReader extends BaseReader implements IChatReader {
  /**
   * Parse an OpenAI response chunk into a structured message.
   * Extracts content, reasoning, and tool calls from the choices[0].delta object.
   * @throws {Error} If the response contains an error field
   */
  protected parseReply(chunk: string): IChatResponseMessage {
    const data = JSON.parse(chunk);
    if (data.error) {
      throw new Error(data.error.message || data.error);
    }
    if (data.choices.length === 0) {
      return {
        content: "",
        reasoning: "",
        isEnd: false,
        toolCalls: [],
      };
    }
    const choice = data.choices[0];
    const message = choice.delta ?? choice.message ?? {};
    return {
      content: message.content || "",
      reasoning: message.reasoning_content || "",
      isEnd: Boolean(!choice.delta && choice.message),
      toolCalls: message.tool_calls,
    };
  }

  /**
   * Extract tool information from the first tool call in the response.
   * Returns the tool's id and function name, or null if no tool calls exist.
   */
  protected parseTools(respMsg: IChatResponseMessage): ITool | null {
    if (respMsg.toolCalls && respMsg.toolCalls.length > 0) {
      return {
        id: respMsg.toolCalls[0].id,
        name: respMsg.toolCalls[0].function.name,
      };
    }
    return null;
  }

  /**
   * Extract tool arguments from the first tool call in the response.
   * Returns the argument index and the arguments string, or null if the message
   * contains no tool calls.
   */
  protected parseToolArgs(respMsg: IChatResponseMessage): {
    index: number;
    args: string;
  } | null {
    try {
      if (!respMsg.toolCalls || respMsg.toolCalls.length === 0) {
        return null;
      }
      const toolCalls = respMsg.toolCalls[0];
      return {
        index: toolCalls.index || 0,
        args: toolCalls.function?.arguments || "",
      };
    } catch (err) {
      console.error("parseToolArgs", err);
    }
    return null;
  }
}
