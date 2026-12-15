import type { IServiceProvider } from "./types";

export default {
  name: "Infer",
  apiBase: "https://infer.flow7.org/v1",
  currency: "USD",
  referral: "https://infer.flow7.org/app#/keys",
  options: {
    apiBaseCustomizable: true,
    apiKeyCustomizable: true,
    modelsEndpoint: "/models",
    // The model list also has image and video generation models, which have no chat route.
    modelsFilter: (model) => !(model.relay as { kind?: string } | undefined)?.kind?.endsWith("_generation"),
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
      base: "infer.flow7.org/v1",
    },
    presencePenalty: { min: -2, max: 2, default: 0 },
    topP: { min: 0, max: 1, default: 1 },
    temperature: { min: 0, max: 2, default: 1 },
    options: {
      modelCustomizable: true,
    },
    models: [],
  },
} as IServiceProvider;
