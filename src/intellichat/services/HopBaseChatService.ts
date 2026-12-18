import type { IChatContext } from "intellichat/types";
import HopBase from "../../providers/HopBase";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class HopBaseChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = HopBase;
  }
}
