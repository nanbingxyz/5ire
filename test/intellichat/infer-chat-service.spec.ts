import { afterEach, describe, expect, test } from "@jest/globals";
import InferReader from "../../src/intellichat/readers/InferReader";
import createService from "../../src/intellichat/services";
import InferChatService from "../../src/intellichat/services/InferChatService";
import type { IChat, IChatContext, IChatRequestMessage } from "../../src/intellichat/types";
import { getBuiltInProvider } from "../../src/providers";
import type { IChatModelConfig, IChatProviderConfig } from "../../src/providers/types";
import type { IProviderStore } from "../../src/stores/useProviderStore";

jest.mock("renderer/components/MCPServerApprovalPolicyDialog", () => ({
  __esModule: true,
  default: {
    open: jest.fn().mockResolvedValue(true),
  },
}));

jest.mock("stores/useInspectorStore", () => ({
  __esModule: true,
  default: {
    getState: () => ({
      trace: jest.fn(),
    }),
  },
}));

jest.mock("stores/useMCPStore", () => ({
  __esModule: true,
  default: {
    getState: () => ({
      config: {
        mcpServers: {},
      },
    }),
  },
}));

jest.mock("stores/useAuthStore", () => ({
  __esModule: true,
  default: {
    getState: () => ({
      getSession: () => null,
    }),
  },
}));

const setWindow = (value: unknown) => {
  (globalThis as { window?: unknown }).window = value;
};

class TestInferChatService extends InferChatService {
  public async makeRequestPublic(messages: IChatRequestMessage[]) {
    return this.makeRequest(messages);
  }

  public readerType() {
    return this.getReaderType();
  }
}

function createContext(): IChatContext {
  return {
    getActiveChat: () => ({ id: "chat-1" }) as IChat,
    getProvider: () =>
      ({
        name: "Infer",
        apiBase: "https://infer.flow7.org/v1",
        apiKey: "test-infer-key",
        proxy: "",
      }) as IChatProviderConfig,
    getModel: () =>
      ({
        name: "infer/gpt-6.2-sol:low-cost",
        capabilities: {},
      }) as IChatModelConfig,
    getSystemMessage: () => null,
    getTemperature: () => 1,
    getMaxTokens: () => 0,
    getChatContext: () => "",
    getCtxMessages: () => [],
    isStream: () => false,
    isReady: () => true,
  };
}

function loadStore(saved: Partial<IChatProviderConfig>[]): IProviderStore {
  setWindow({
    electron: {
      store: {
        get: (key: string) => (key === "providers" ? saved : undefined),
        set: jest.fn(),
      },
    },
  });
  let store: IProviderStore | undefined;
  jest.isolateModules(() => {
    store = require("stores/useProviderStore").default.getState();
  });
  return store as IProviderStore;
}

function loadProviders(saved: Partial<IChatProviderConfig>[]): IChatProviderConfig[] {
  return loadStore(saved).providers;
}

function mockModelList(data: Record<string, unknown>[]) {
  const fetchMock = jest.fn(async () => new Response(JSON.stringify({ object: "list", data })));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const realFetch = globalThis.fetch;

afterEach(() => {
  setWindow(undefined);
  globalThis.fetch = realFetch;
});

describe("Infer provider", () => {
  test("is an OpenAI-compatible built-in provider that asks for its own API key", () => {
    const provider = getBuiltInProvider("Infer");
    expect(provider.apiBase).toBe("https://infer.flow7.org/v1");
    expect(provider.options.modelsEndpoint).toBe("/models");
    expect(provider.chat.apiSchema).toContain("key");
    expect(provider.options.isApiKeyOptional).toBeUndefined();
  });

  test("stays not ready without an Infer key, even when another provider has one", () => {
    const infer = loadProviders([{ name: "OpenAI", apiKey: "sk-openai-key" }]).find((p) => p.name === "Infer");
    expect(infer?.apiKey).toBe("");
    expect(infer?.isReady).toBe(false);
  });

  test("is ready once its own key is saved", () => {
    const infer = loadProviders([{ name: "Infer", apiKey: "test-infer-key" }]).find((p) => p.name === "Infer");
    expect(infer?.isReady).toBe(true);
  });

  test("routes Infer chats to InferChatService", () => {
    expect(createService(createContext())).toBeInstanceOf(InferChatService);
  });

  test("sends the request to Infer with the Infer key", async () => {
    const request = jest.fn().mockResolvedValue({
      requestId: "request-1",
      isStream: false,
      status: 200,
      statusText: "OK",
      headers: {},
      text: "{}",
    });
    setWindow({ electron: { request } });

    const service = new TestInferChatService("Infer", createContext());
    await service.makeRequestPublic([{ role: "user", content: "Hello" }]);

    expect(request).toHaveBeenCalledTimes(1);
    const sent = request.mock.calls[0][0] as { url: string; headers: Record<string, string>; body: string };
    expect(sent.url).toBe("https://infer.flow7.org/v1/chat/completions");
    expect(sent.headers.Authorization).toBe("Bearer test-infer-key");
    expect(JSON.parse(sent.body).model).toBe("infer/gpt-6.2-sol:low-cost");
  });

  test("lists only chat models, without Infer's image and video generation models", async () => {
    const fetchMock = mockModelList([
      {
        id: "infer/gpt-6.2-sol:low-cost",
        object: "model",
        owned_by: "infer",
        relay: { kind: "exact", tier: "low-cost" },
      },
      {
        id: "infer/kling-3.0:stable",
        object: "model",
        owned_by: "infer",
        relay: { kind: "video_generation", tier: "stable" },
      },
      {
        id: "infer/gpt-image-2:stable",
        object: "model",
        owned_by: "infer",
        relay: { kind: "image_generation", tier: "stable" },
      },
    ]);
    const store = loadStore([{ name: "Infer", apiKey: "test-infer-key" }]);
    const infer = store.providers.find((p) => p.name === "Infer") as IChatProviderConfig;

    const models = await store.getModels(infer);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://infer.flow7.org/v1/models",
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer test-infer-key" }) }),
    );
    expect(models.map((model) => model.name)).toEqual(["infer/gpt-6.2-sol:low-cost"]);
  });

  test("leaves the model lists of providers without a filter unchanged", async () => {
    mockModelList([{ id: "model-a", relay: { kind: "video_generation" } }, { id: "model-b" }]);
    const store = loadStore([{ name: "Brocoding", apiKey: "test-key" }]);
    const brocoding = store.providers.find((p) => p.name === "Brocoding") as IChatProviderConfig;

    const models = await store.getModels(brocoding);

    expect(models.map((model) => model.name)).toEqual(["model-a", "model-b"]);
  });

  test("reads Infer's streamed delta.reasoning as reasoning text", async () => {
    const lines = [
      'data: {"choices":[{"index":0,"delta":{"reasoning":"Thinking it over."},"finish_reason":null}]}\n',
      'data: {"choices":[{"index":0,"delta":{"reasoning_content":" Done."},"finish_reason":null}]}\n',
      'data: {"choices":[{"index":0,"delta":{"content":"Hello"},"finish_reason":null}]}\n',
      'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n',
      "data: [DONE]\n",
      "",
    ];
    const encoder = new TextEncoder();
    let cursor = 0;
    const stream = {
      read: async () => ({ value: encoder.encode(lines[cursor]), done: cursor++ === lines.length - 1 }),
    } as unknown as ReadableStreamDefaultReader<Uint8Array>;
    expect(new TestInferChatService("Infer", createContext()).readerType()).toBe(InferReader);

    const progress: string[] = [];
    const result = await new InferReader(stream).read({
      onError: jest.fn(),
      onProgress: (_chunk: string, reasoning?: string) => {
        if (reasoning) progress.push(reasoning);
      },
      onToolCalls: jest.fn(),
    });

    expect(result.reasoning).toBe("Thinking it over. Done.");
    expect(result.content).toBe("Hello");
    expect(progress).toEqual(["Thinking it over.", " Done."]);
  });
});
