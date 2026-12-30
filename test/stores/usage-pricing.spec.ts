import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import type { IChatProviderConfig } from "../../src/providers/types";

jest.mock("../../src/stores/useAuthStore", () => ({
  __esModule: true,
  default: { getState: () => ({ session: null, user: null }) },
}));

jest.mock("@fluentui/react-components", () => ({}));
jest.mock("@fluentui/react-icons", () => ({ Dismiss24Regular: () => null }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock("hooks/useToast", () => ({
  __esModule: true,
  default: () => ({ notifySuccess: () => {} }),
}));

const recordedRuns: { sql: string; params: unknown[] }[] = [];
const recordedQueries: { sql: string; params: unknown[] }[] = [];

const makeRemoteProvider = (models: IChatProviderConfig["models"]): IChatProviderConfig => ({
  name: "UnoRouter",
  schema: ["apiBase", "key", "model"],
  temperature: { min: 0, max: 2, default: 1 },
  topP: { min: 0, max: 1, default: 1 },
  presencePenalty: { min: -2, max: 2, default: 0 },
  disabled: false,
  isBuiltIn: true,
  isDefault: false,
  isPremium: false,
  isReady: true,
  currency: "USD",
  apiBase: "https://example.com",
  apiKey: "test-key",
  modelsEndpoint: "/v1/models",
  models,
});

describe("unknown remote model pricing (#444)", () => {
  beforeEach(() => {
    recordedRuns.length = 0;
    recordedQueries.length = 0;
    (globalThis as unknown as { window: unknown }).window = {
      electron: {
        store: {
          get: () => undefined,
          set: () => {},
          delete: () => {},
        },
        db: {
          run: async (sql: string, params: unknown[] = []) => {
            recordedRuns.push({ sql, params });
            return true;
          },
          all: async (sql: string, params: unknown[] = []) => {
            recordedQueries.push({ sql, params });
            return [];
          },
          get: async () => undefined,
        },
      },
    };
  });

  test("keeps missing remote model prices as null and preserves explicit zero overrides", async () => {
    const { default: useProviderStore } = await import("../../src/stores/useProviderStore");
    const remote = makeRemoteProvider([
      {
        id: "free-model",
        name: "free-model",
        isReady: true,
        contextWindow: 128000,
        inputPrice: 0,
        outputPrice: 0,
        capabilities: {},
      },
    ]);
    useProviderStore.setState({
      providers: [remote],
      getAvailableProvider: () => remote,
    });

    const unknownModel = useProviderStore.getState().getAvailableModel("UnoRouter", "mystery-model");
    expect(unknownModel.inputPrice).toBeNull();
    expect(unknownModel.outputPrice).toBeNull();

    const freeModel = useProviderStore.getState().getAvailableModel("UnoRouter", "free-model");
    expect(freeModel.inputPrice).toBe(0);
    expect(freeModel.outputPrice).toBe(0);
  });

  test("preserves explicit zero price overrides for built-in models", async () => {
    const { default: useProviderStore } = await import("../../src/stores/useProviderStore");
    const { getBuiltInProvider } = await import("../../src/providers");
    const openai = getBuiltInProvider("OpenAI");
    if (!openai) {
      throw new Error("OpenAI built-in provider missing");
    }
    const target = openai.chat.models[0];
    const provider: IChatProviderConfig = {
      name: "OpenAI",
      schema: openai.chat.apiSchema,
      temperature: openai.chat.temperature,
      topP: openai.chat.topP,
      presencePenalty: openai.chat.presencePenalty,
      disabled: false,
      isBuiltIn: true,
      isDefault: false,
      isPremium: false,
      isReady: true,
      currency: "USD",
      apiBase: "https://api.openai.com",
      apiKey: "test-key",
      modelExtras: openai.chat.modelExtras || [],
      models: [
        {
          id: target.id,
          name: target.name,
          isReady: true,
          contextWindow: target.contextWindow,
          inputPrice: 0,
          outputPrice: 0,
          capabilities: {},
        },
      ],
    };

    const merged = useProviderStore
      .getState()
      .getModelsSync(provider, { withDisabled: true })
      .find((m) => m.id === target.id);
    expect(merged?.inputPrice).toBe(0);
    expect(merged?.outputPrice).toBe(0);
  });

  test("inserts null prices for unpriced remote models and tracks unpriced tokens in statistics SQL", async () => {
    const { default: useProviderStore } = await import("../../src/stores/useProviderStore");
    const remote = makeRemoteProvider([
      {
        id: "free-model",
        name: "free-model",
        isReady: true,
        contextWindow: 128000,
        inputPrice: 0,
        outputPrice: 0,
        capabilities: {},
      },
    ]);
    useProviderStore.setState({
      providers: [remote],
      getAvailableProvider: () => remote,
    });
    const { default: useUsageStore } = await import("../../src/stores/useUsageStore");

    await useUsageStore.getState().create({
      provider: "UnoRouter",
      model: "mystery-model",
      inputTokens: 1000,
      outputTokens: 500,
    });
    await useUsageStore.getState().create({
      provider: "UnoRouter",
      model: "free-model",
      inputTokens: 1000,
      outputTokens: 500,
    });

    expect(recordedRuns[0].params[5]).toBeNull();
    expect(recordedRuns[0].params[6]).toBeNull();
    expect(recordedRuns[1].params[5]).toBe(0);
    expect(recordedRuns[1].params[6]).toBe(0);

    await useUsageStore.getState().statistics(0, 9999999999);
    expect(recordedQueries[0].sql).toContain("unpricedInputTokens");
    expect(recordedQueries[0].sql).toContain("unpricedOutputTokens");
    expect(recordedQueries[0].sql).toContain("inputPrice IS NULL");
    expect(recordedQueries[0].sql).toContain("outputPrice IS NULL");
  });

  test("formats all-unpriced, mixed, free, and priced costs distinctly", async () => {
    const { formatUsageCost } = await import("../../src/renderer/pages/usage/Grid");
    expect(formatUsageCost(0, 1000, 1000, "$", 4)).toBe("—");
    expect(formatUsageCost(0.002, 2000, 1000, "$", 4)).toBe("~$0.0020+");
    expect(formatUsageCost(0, 1000, 0, "$", 4)).toBe("~$0");
    expect(formatUsageCost(0.002, 1000, 0, "$", 4)).toBe("~$0.0020");
    expect(formatUsageCost(0, 0, 0, "$", 3)).toBe("~$0");
  });

  test("resolves saved zero prices by model name while keeping display label for usage grouping", async () => {
    const { default: useProviderStore } = await import("../../src/stores/useProviderStore");
    const remote = makeRemoteProvider([
      {
        id: "free-model",
        name: "free-model",
        label: "Free alias",
        isReady: true,
        contextWindow: 128000,
        inputPrice: 0,
        outputPrice: 0,
        capabilities: {},
      },
    ]);
    useProviderStore.setState({
      providers: [remote],
      getAvailableProvider: () => remote,
    });
    const { default: useUsageStore } = await import("../../src/stores/useUsageStore");

    await useUsageStore.getState().create(
      {
        provider: "UnoRouter",
        model: "Free alias",
        inputTokens: 1000,
        outputTokens: 500,
      },
      "free-model",
    );

    expect(recordedRuns[0].params[2]).toBe("Free alias");
    expect(recordedRuns[0].params[5]).toBe(0);
    expect(recordedRuns[0].params[6]).toBe(0);
  });

  test("preserves null prices distinct from explicit zero in ModelFormDrawer helpers", async () => {
    const { formatModelPrice, getInitialModelPrice, parseModelPrice } = await import(
      "../../src/renderer/pages/providers/ModelFormDrawer"
    );

    expect(getInitialModelPrice(null, 0)).toBeNull();
    expect(getInitialModelPrice(undefined, null)).toBeNull();
    expect(getInitialModelPrice(undefined, 0)).toBe(0);
    expect(getInitialModelPrice(0, null)).toBe(0);
    expect(getInitialModelPrice(0.002, null)).toBe(0.002);

    expect(formatModelPrice(null, "USD")).toBe("");
    expect(formatModelPrice(0, "USD")).toBe("$0");
    expect(formatModelPrice(0.005, "CNY")).toBe("¥0.005");

    expect(parseModelPrice("")).toEqual({ valid: true, value: null });
    expect(parseModelPrice("   ")).toEqual({ valid: true, value: null });
    expect(parseModelPrice("$")).toEqual({ valid: true, value: null });
    expect(parseModelPrice("$0")).toEqual({ valid: true, value: 0 });
    expect(parseModelPrice("¥0.0025")).toEqual({ valid: true, value: 0.0025 });
    expect(parseModelPrice("abc")).toEqual({ valid: false });
    expect(parseModelPrice("-1")).toEqual({ valid: false });
  });
});
