import type { IChatContext } from "intellichat/types";
import Infer from "../../providers/Infer";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class InferChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Infer;
  }
}
