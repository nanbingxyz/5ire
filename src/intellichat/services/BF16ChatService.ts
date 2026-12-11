import type { IChatContext } from "intellichat/types";
import BF16 from "../../providers/BF16";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class BF16ChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = BF16;
  }
}
