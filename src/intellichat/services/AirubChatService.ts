import type { IChatContext } from "intellichat/types";
import Airub from "../../providers/Airub";
import type INextChatService from "./INextCharService";
import OpenAIChatService from "./OpenAIChatService";

export default class AirubChatService extends OpenAIChatService implements INextChatService {
  constructor(name: string, chatContext: IChatContext) {
    super(name, chatContext);
    this.provider = Airub;
  }
}
