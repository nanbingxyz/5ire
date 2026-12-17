import type { IChatContext } from "intellichat/types";
import Hopscotch from "../../providers/Hopscotch";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class HopscotchChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Hopscotch;
  }
}
