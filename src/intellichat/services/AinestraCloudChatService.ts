import type { IChatContext } from "intellichat/types";
import AinestraCloud from "../../providers/AinestraCloud";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class AinestraCloudChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = AinestraCloud;
  }
}
