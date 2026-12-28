import type { IChatContext } from "intellichat/types";
import Voight from "../../providers/Voight";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class VoightChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Voight;
  }
}
