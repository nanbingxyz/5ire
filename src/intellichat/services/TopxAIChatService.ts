import type { IChatContext } from "intellichat/types";
import TopxAI from "../../providers/TopxAI";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class TopxAIChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = TopxAI;
  }
}
