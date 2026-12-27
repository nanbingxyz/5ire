import type { IServiceProvider } from "./types";

export default {
  name: "TopxAI",
  apiBase: "https://api.topxai.xyz/v1",
  currency: "USD",
  options: {
    apiBaseCustomizable: true,
    apiKeyCustomizable: true,
    modelsEndpoint: "/models",
    isChatModel: ({ supported_endpoint_types: endpoints }) => {
      // Custom OpenAI-compatible servers may omit endpoint metadata.
      if (!Array.isArray(endpoints)) return true;
      return endpoints.includes("openai") && !endpoints.includes("image-generation");
    },
  },
  chat: {
    apiSchema: ["base", "key", "proxy"],
    docs: {
      temperature:
        "Higher values will make the output more creative and unpredictable, while lower values will make it more precise.",
      presencePenalty:
        "Positive values penalize new tokens based on whether they appear in the text so far, increasing the model's likelihood to talk about new topics.",
      topP: "An alternative to sampling with temperature, called nucleus sampling, where the model considers the results of the tokens with topP probability mass.",
    },
    placeholders: {
      base: "api.topxai.xyz/v1",
    },
    presencePenalty: { min: -2, max: 2, default: 0 },
    topP: { min: 0, max: 1, default: 1 },
    temperature: { min: 0, max: 2, default: 1 },
    options: {
      modelCustomizable: true,
    },
    models: [],
  },
} satisfies IServiceProvider;
