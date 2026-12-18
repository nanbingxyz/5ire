import type { IChatContext } from "intellichat/types";
import GenMagic from "../../providers/GenMagic";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class GenMagicChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = GenMagic;
  }
}
