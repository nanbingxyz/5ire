import type { IChatContext } from "intellichat/types";
import UncensoredLabs from "../../providers/UncensoredLabs";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class UncensoredLabsChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = UncensoredLabs;
  }
}
