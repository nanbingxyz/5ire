import Debug from 'debug';
import { IChatResponseMessage } from 'intellichat/types';
import IChatReader from './IChatReader';
import OpenAIReader from './OpenAIReader';

const debug = Debug('5ire:intellichat:OllamaReader');

export default class OllamaReader extends OpenAIReader implements IChatReader {
  /**
   * Ollama sends every tool call as a complete object (no index), so the
   * arguments of different calls must not be concatenated.
   *
   * 5ire runs one tool per turn (as AnthropicChatService does with
   * disable_parallel_tool_use), and OllamaChatService.makeToolMessages records
   * only that call in the history. So only the first call, the one
   * `parseTools` reports, is read; later calls in the same response are not
   * executed this turn.
   */
  private toolArgsRead = false;

  protected parseToolArgs(respMsg: IChatResponseMessage) {
    if (this.toolArgsRead) {
      debug('skipping arguments of a later tool call');
      return null;
    }
    const argument = super.parseToolArgs(respMsg);
    this.toolArgsRead = argument !== null;
    if ((respMsg.toolCalls?.length ?? 0) > 1) {
      debug('skipping %d later tool call(s) in the same chunk', respMsg.toolCalls!.length - 1);
    }
    return argument;
  }

  protected parseReply(chunk: string): IChatResponseMessage {
    const data = JSON.parse(chunk);
    const content = data.message.content ?? '';
    const reasoning = data.message.thinking;
    if (data.done) {
      return {
        content,
        reasoning,
        isEnd: true,
        inputTokens: data.prompt_eval_count,
        outputTokens: data.eval_count,
      };
    }
    return {
      content,
      reasoning,
      isEnd: false,
      toolCalls: data.message.tool_calls,
    };
  }
}
