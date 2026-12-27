import type { IChatContext } from "intellichat/types";
import HaryAI from "../../providers/HaryAI";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class HaryAIChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = HaryAI;
  }
}
