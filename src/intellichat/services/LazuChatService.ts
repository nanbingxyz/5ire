import type { IChatContext } from "intellichat/types";
import Lazu from "../../providers/Lazu";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class LazuChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Lazu;
  }
}
