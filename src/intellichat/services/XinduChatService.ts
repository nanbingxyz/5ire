import type { IChatContext, IChatRequestMessage, IChatRequestPayload } from "intellichat/types";
import { urlJoin } from "utils/util";
import Xindu, { isXinduNonChatModel } from "../../providers/Xindu";
import OpenAIChatService from "./OpenAIChatService";

export default class XinduChatService extends OpenAIChatService {
  constructor(name: string, context: IChatContext) {
    super(name, context);
    this.provider = Xindu;
  }

  protected async makePayload(messages: IChatRequestMessage[], msgId?: string): Promise<IChatRequestPayload> {
    if (!this.context.getProvider().apiKey?.trim()) {
      throw new Error("Xindu requires an API key");
    }
    const model = this.context.getModel();
    if (isXinduNonChatModel(model?.name)) {
      throw new Error("Select a Chat Completions model from your Xindu key group");
    }
    const payload = await super.makePayload(messages, msgId);
    // Match the body to the transport selected for this chat while honoring model.noStreaming.
    const stream = Boolean(this.context.isStream() && !model?.noStreaming);
    return { ...payload, stream };
  }

  protected async makeRequest(messages: IChatRequestMessage[], msgId?: string): Promise<Response> {
    const payload = await this.makePayload(messages, msgId);
    const provider = this.context.getProvider();
    const url = urlJoin("/chat/completions", provider.apiBase.trim());
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.apiKey.trim()}`,
    };
    return this.makeHttpRequest(url, headers, payload, Boolean(payload.stream));
  }
}
