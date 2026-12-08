import type { IChatContext } from "intellichat/types";
import InferenceNet from "../../providers/InferenceNet";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class InferenceNetChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = InferenceNet;
  }
}
