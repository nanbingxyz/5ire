import type { IChatContext } from "intellichat/types";
import MartLLM from "../../providers/MartLLM";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class MartLLMChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = MartLLM;
  }
}
