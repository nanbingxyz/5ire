import { expect, test } from "@jest/globals";
import TopxAI from "../../src/providers/TopxAI";

test("TopxAI lists chat models and skips image, video and decision endpoints", () => {
  const models = [
    { id: "topx-cub", supported_endpoint_types: ["anthropic", "openai"] },
    { id: "topx-image", supported_endpoint_types: ["openai", "image-generation"] },
    { id: "topx-video", supported_endpoint_types: ["video-generation"] },
    { id: "topx-decision", supported_endpoint_types: ["systemone"] },
    { id: "custom-chat" },
  ];
  const chatModels = models.filter(TopxAI.options.isChatModel);
  expect(chatModels.map((model) => model.id)).toEqual(["topx-cub", "custom-chat"]);
});
