import type { IChatContext } from "intellichat/types";
import Morse from "../../providers/Morse";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class MorseChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Morse;
  }
}
