import type { IChatContext } from "intellichat/types";
import Infer from "../../providers/Infer";
import InferReader from "../readers/InferReader";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class InferChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Infer;
  }

  // eslint-disable-next-line class-methods-use-this
  protected getReaderType() {
    return InferReader;
  }
}
