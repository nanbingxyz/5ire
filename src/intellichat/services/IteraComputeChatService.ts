import type { IChatContext } from "intellichat/types";
import IteraCompute from "../../providers/IteraCompute";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class IteraComputeChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = IteraCompute;
  }
}
