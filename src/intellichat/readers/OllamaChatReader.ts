import Debug from 'debug';
import { IChatResponseMessage } from 'intellichat/types';
import IChatReader from './IChatReader';
import OpenAIReader from './OpenAIReader';

const debug = Debug('5ire:intellichat:OllamaReader');

export default class OllamaReader extends OpenAIReader implements IChatReader {
  /**
   * Ollama sends every tool call as a complete object (no index), so the
   * arguments of different calls must not be concatenated. Only the first call
   * is tracked, which is the one `parseTools` reports.
   */
  private toolArgsRead = false;

  protected parseToolArgs(respMsg: IChatResponseMessage) {
    if (this.toolArgsRead) {
      return null;
    }
    const argument = super.parseToolArgs(respMsg);
    this.toolArgsRead = argument !== null;
    return argument;
  }

  protected parseReply(chunk: string): IChatResponseMessage {
    const data = JSON.parse(chunk);
    if (data.done) {
      return {
        content: data.message.content,
        isEnd: true,
        inputTokens: data.prompt_eval_count,
        outputTokens: data.eval_count,
      };
    }
    return {
      content: data.message.content,
      isEnd: false,
      toolCalls: data.message.tool_calls,
    };
  }
}
