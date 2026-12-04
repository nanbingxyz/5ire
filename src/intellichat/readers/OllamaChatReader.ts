import Debug from 'debug';
import { IChatResponseMessage } from 'intellichat/types';
import IChatReader from './IChatReader';
import OpenAIReader from './OpenAIReader';

const debug = Debug('5ire:intellichat:OllamaReader');

export default class OllamaReader extends OpenAIReader implements IChatReader {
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
