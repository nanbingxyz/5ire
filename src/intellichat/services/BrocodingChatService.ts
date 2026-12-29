import type { IChatContext } from "intellichat/types";
import Brocoding from "../../providers/Brocoding";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class BrocodingChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Brocoding;
  }
}
