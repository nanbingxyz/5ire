import type { IChatContext } from "intellichat/types";
import NexRoute from "../../providers/NexRoute";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class NexRouteChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = NexRoute;
  }
}
