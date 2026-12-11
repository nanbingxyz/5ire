import type { IChatContext } from "intellichat/types";
import Atlara from "../../providers/Atlara";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class AtlaraChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Atlara;
  }
}
