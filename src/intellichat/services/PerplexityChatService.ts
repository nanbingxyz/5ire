import { IChatContext, IChatRequestMessage } from 'intellichat/types';
import { urlJoin } from 'utils/util';
import OpenAIChatService from './OpenAIChatService';
import Perplexity from '../../providers/Perplexity';
import INextChatService from './INextCharService';

export default class PerplexityChatService
  extends OpenAIChatService
  implements INextChatService
{
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Perplexity;
  }

  protected async makeRequest(
    messages: IChatRequestMessage[],
    msgId?: string,
  ): Promise<Response> {
    const provider = this.context.getProvider();
    const payload = await this.makePayload(messages, msgId);
    const url = urlJoin('/chat/completions', provider.apiBase.trim());
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey.trim()}`,
    };
    try {
      if (new URL(url).hostname.toLowerCase() === 'api.perplexity.ai') {
        headers['X-Pplx-Integration'] = '5ire';
      }
    } catch {
      // Ignore malformed custom base URLs
    }
    const isStream = this.context.isStream();
    return this.makeHttpRequest(url, headers, payload, isStream);
  }
}
