import type { IChatContext } from "intellichat/types";
import ImpactRelay from "../../providers/ImpactRelay";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class ImpactRelayChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = ImpactRelay;
  }
}
