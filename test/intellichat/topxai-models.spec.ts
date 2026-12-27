import { expect, test } from "@jest/globals";
import TopxAI from "../../src/providers/TopxAI";

const nonChat = [
  { id: "topx-image", supported_endpoint_types: ["openai", "image-generation"] },
  { id: "topx-video", supported_endpoint_types: ["video-generation"] },
  { id: "topx-decision", supported_endpoint_types: ["systemone"] },
];

test("TopxAI lists chat models and accepts custom servers without endpoint metadata", () => {
  const models = [
    { id: "topx-cub", supported_endpoint_types: ["anthropic", "openai"] },
    ...nonChat,
    { id: "custom-chat" },
  ];
  const chatModels = models.filter(TopxAI.options.isChatModel);
  expect(chatModels.map((model) => model.id)).toEqual(["topx-cub", "custom-chat"]);
});

test("a key with only image, video or decision access has no chat models", () => {
  expect(nonChat.filter(TopxAI.options.isChatModel)).toEqual([]);
});
