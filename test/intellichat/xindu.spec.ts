import { afterEach, describe, expect, jest, test } from "@jest/globals";
import { ERROR_MODEL } from "../../src/consts";
import OpenAIReader from "../../src/intellichat/readers/OpenAIReader";
import XinduChatService from "../../src/intellichat/services/XinduChatService";
import type { IChat } from "../../src/intellichat/types";
import * as providerRegistry from "../../src/providers";
import type { IChatModelConfig, IChatProviderConfig, IServiceProvider } from "../../src/providers/types";
import Xindu, { isXinduChatModel, listXinduChatModels } from "../../src/providers/Xindu";

jest.mock("renderer/components/MCPServerApprovalPolicyDialog", () => ({}));
jest.mock("stores/useInspectorStore", () => ({ getState: () => ({ trace: jest.fn() }) }));
jest.mock("stores/useMCPStore", () => ({}));
jest.mock("stores/useAuthStore", () => ({ getState: () => ({ getSession: () => null }) }));
jest.mock("typeid-js", () => ({ typeid: () => ({ toString: () => "mod_test" }) }));

function catalog(...ids: unknown[]) {
  return Response.json({ data: ids.map((id) => ({ id })) });
}

function createMemoryElectronStore() {
  const backing = new Map<string, unknown>();
  return {
    get: (key: string) => backing.get(key),
    set: (key: string, val: unknown) => {
      backing.set(key, val);
    },
  };
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Xindu key-scoped catalog", () => {
  test("registers without a static fallback or anonymous discovery", async () => {
    const fetch = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("unexpected request"));
    expect(providerRegistry.getBuiltInProvider("Xindu")).toBe(Xindu);
    expect(Xindu.chat.models).toEqual([]);
    expect(await listXinduChatModels({ apiBase: Xindu.apiBase, apiKey: "   " })).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("limits the list to Chat Completions while supporting broad vendor chat families", async () => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        catalog(
          "gpt-6.1-sol",
          "gpt-image-2",
          "claude-sonnet-5",
          "gemini-3.8-flash",
          "grok-3",
          "meta-llama/Llama-4-Scout",
          "mistral-large-latest",
          "gpt-5-codex",
          "gpt-6.1-sol",
          "Qwen/Qwen3-Coder",
          "qwen3-embedding",
          "sora-2",
          "deepseek-chat",
          "glm-4",
          "kimi-k2",
          null,
          7,
        ),
      );
    const signal = new AbortController().signal;
    const models = await listXinduChatModels({ apiBase: `${Xindu.apiBase}/`, apiKey: " example " }, signal);
    expect(models).toEqual([
      "gpt-6.1-sol",
      "claude-sonnet-5",
      "gemini-3.8-flash",
      "grok-3",
      "meta-llama/Llama-4-Scout",
      "mistral-large-latest",
      "Qwen/Qwen3-Coder",
      "deepseek-chat",
      "glm-4",
      "kimi-k2",
    ]);
    expect(fetch).toHaveBeenCalledWith(
      "https://xindu.xyz/v1/models",
      expect.objectContaining({
        headers: { Authorization: "Bearer example" },
        cache: "no-store",
        redirect: "error",
        signal,
      }),
    );
  });

  test("respects explicit supported_endpoint_types metadata including empty arrays and codex overrides", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        data: [
          { id: "custom-chat-alias", supported_endpoint_types: ["OPENAI"] },
          { id: "gpt-5-codex", supported_endpoint_types: ["openai-chat-completions"] },
          { id: "empty-endpoints-model", supported_endpoint_types: [] },
          { id: "responses-only-model", supported_endpoint_types: ["openai-response"] },
          { id: "gpt-image-2", supported_endpoint_types: ["openai"] },
          { id: "o5-mini" },
        ],
      }),
    );
    const models = await listXinduChatModels({ apiBase: Xindu.apiBase, apiKey: "example" });
    expect(models).toEqual(["custom-chat-alias", "gpt-5-codex", "o5-mini"]);
    expect(isXinduChatModel({ id: "gpt-6.1-sol", supported_endpoint_types: [] })).toBe(false);
    expect(isXinduChatModel("gpt-5-codex")).toBe(false);
  });

  test("keeps account models apart, preserves apiKey when filling initial apiBase, and clears on cross-origin edits", async () => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(catalog("gpt-6.1-sol"))
      .mockResolvedValueOnce(catalog("deepseek-chat"))
      .mockResolvedValueOnce(Response.json({ code: "API_KEY_REQUIRED" }, { status: 401 }))
      .mockResolvedValueOnce(catalog("gpt-image-2"));
    const original = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { electron: { store: createMemoryElectronStore() } },
    });
    try {
      const { default: useProviderStore } = jest.requireActual<typeof import("../../src/stores/useProviderStore")>(
        "../../src/stores/useProviderStore",
      );
      const { getModels, getAvailableProvider, createProvider, updateProvider } = useProviderStore.getState();
      const provider = getAvailableProvider("Xindu");
      expect(provider.isReady).toBe(false);
      const ids = async (apiKey: string) => (await getModels({ ...provider, apiKey })).map((m) => m.name);
      expect(await ids("first")).toEqual(["gpt-6.1-sol"]);
      expect(await ids("next")).toEqual(["deepseek-chat"]);
      expect(await ids("")).toEqual([]);
      expect(await ids("invalid")).toEqual([ERROR_MODEL]);
      expect(await ids("image-only")).toEqual([]);

      // F9: Setting an initial apiBase on a custom provider whose prior apiBase was empty must preserve apiKey.
      createProvider("MyCustom");
      updateProvider("MyCustom", { apiKey: "custom-secret" });
      updateProvider("MyCustom", { apiBase: "https://custom.example/v1" });
      expect(getAvailableProvider("MyCustom").apiKey).toBe("custom-secret");
      updateProvider("MyCustom", { apiBase: "https://another.example/v1" });
      expect(getAvailableProvider("MyCustom").apiKey).toBe("");

      updateProvider("Xindu", { apiKey: "first" });
      updateProvider("Xindu", { apiBase: "https://xindu.xyz/v1/" });
      expect(getAvailableProvider("Xindu").apiKey).toBe("first");
      updateProvider("Xindu", { apiBase: "https://different.example/v1" });
      expect(getAvailableProvider("Xindu").apiKey).toBe("");
      expect(await getModels(getAvailableProvider("Xindu"))).toEqual([]);
      // Cross-origin apiBase edits also protect other built-in providers from key leakage.
      updateProvider("Brocoding", { apiKey: "bro-secret" });
      updateProvider("Brocoding", { apiBase: "https://brocod.ing/v2" });
      expect(getAvailableProvider("Brocoding").apiKey).toBe("bro-secret");
      updateProvider("Brocoding", { apiBase: "https://other.example/v1" });
      expect(getAvailableProvider("Brocoding").apiKey).toBe("");
      expect(fetch).toHaveBeenCalledTimes(4);
    } finally {
      if (original) Object.defineProperty(globalThis, "window", original);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });

  test("enforces keyScopedModels cache bypass even when a provider omits a custom fetchModels hook", async () => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ data: [{ id: "group-a-model" }, { id: "text-embed-1" }] }))
      .mockResolvedValueOnce(Response.json({ data: [{ id: "group-b-model" }] }))
      .mockResolvedValueOnce(Response.json({ error: "unauthorized" }, { status: 401 }));
    const original = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { electron: { store: createMemoryElectronStore() } },
    });
    jest.spyOn(providerRegistry, "getBuiltInProvider").mockImplementation((name) => {
      if ((name as string) === "GenericKeyScoped") {
        return {
          name: "OpenAI",
          apiBase: "https://scoped.example/v1",
          currency: "USD",
          options: {
            modelsEndpoint: "/models",
            keyScopedModels: true,
          },
          chat: { ...Xindu.chat },
        } as IServiceProvider;
      }
      return Xindu;
    });
    try {
      const { default: useProviderStore } = jest.requireActual<typeof import("../../src/stores/useProviderStore")>(
        "../../src/stores/useProviderStore",
      );
      const { getModels } = useProviderStore.getState();
      const baseCfg = {
        name: "GenericKeyScoped",
        apiBase: "https://scoped.example/v1/",
        modelsEndpoint: "/models",
        models: [],
      } as unknown as IChatProviderConfig;

      expect(await getModels({ ...baseCfg, apiKey: "   " })).toEqual([]);
      expect((await getModels({ ...baseCfg, apiKey: "key-a" })).map((m) => m.name)).toEqual(["group-a-model"]);
      expect((await getModels({ ...baseCfg, apiKey: "key-b" })).map((m) => m.name)).toEqual(["group-b-model"]);
      expect((await getModels({ ...baseCfg, apiKey: "bad-key" })).map((m) => m.name)).toEqual([ERROR_MODEL]);
      expect(fetch).toHaveBeenCalledTimes(3);
      expect(fetch).toHaveBeenNthCalledWith(
        1,
        "https://scoped.example/v1/models",
        expect.objectContaining({
          cache: "no-store",
          redirect: "error",
          headers: expect.objectContaining({ Authorization: "Bearer key-a" }),
        }),
      );
    } finally {
      if (original) Object.defineProperty(globalThis, "window", original);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });

  test("rejects malformed catalogs without echoing server content", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ error: "private details" }));
    await expect(listXinduChatModels({ apiBase: Xindu.apiBase, apiKey: "example" })).rejects.toThrow(
      "Invalid Xindu model catalog",
    );
  });
});

class TestXinduChat extends XinduChatService {
  send = jest.fn(async () => new Response());
  protected makeHttpRequest = this.send;
  run() {
    return this.makeRequest([{ role: "user", content: "hello" }]);
  }
}

function service(stream: boolean, apiKey = "example", name = "gpt-6.1-sol", noStreaming = false) {
  const provider = { name: Xindu.name, apiBase: `${Xindu.apiBase}/`, apiKey } as IChatProviderConfig;
  return new TestXinduChat(Xindu.name, {
    getProvider: () => provider,
    getModel: () => ({ name, noStreaming, capabilities: {} }) as IChatModelConfig,
    getActiveChat: () => ({ id: "test" }) as IChat,
    getChatContext: () => "",
    isReady: () => true,
    getSystemMessage: () => null,
    getCtxMessages: () => [],
    getTemperature: () => 1,
    getMaxTokens: () => 0,
    isStream: () => stream,
  });
}

describe("Xindu chat transport", () => {
  test.each([true, false])("uses the configured stream mode (%s) in both HTTP and payload", async (stream) => {
    const client = service(stream);
    await client.run();
    expect(client.send).toHaveBeenCalledWith(
      "https://xindu.xyz/v1/chat/completions",
      expect.objectContaining({ Authorization: "Bearer example" }),
      expect.objectContaining({ model: "gpt-6.1-sol", messages: [{ role: "user", content: "hello" }], stream }),
      stream,
    );
  });

  test("disables streaming when model.noStreaming is true even if chat context requests streaming", async () => {
    const client = service(true, "example", "o3-mini", true);
    await client.run();
    expect(client.send).toHaveBeenCalledWith(
      "https://xindu.xyz/v1/chat/completions",
      expect.objectContaining({ Authorization: "Bearer example" }),
      expect.objectContaining({ model: "o3-mini", stream: false }),
      false,
    );
  });

  test("OpenAIReader parses both streaming choice.delta and non-streaming choice.message responses", async () => {
    const nonStreamBody = new Response(
      JSON.stringify({
        choices: [{ message: { role: "assistant", content: "non-stream reply", reasoning_content: "step 1" } }],
      }),
    ).body;
    expect(nonStreamBody).not.toBeNull();
    const errors: unknown[] = [];
    const chunks: string[] = [];
    const reader = new OpenAIReader((nonStreamBody as ReadableStream<Uint8Array>).getReader());
    const result = await reader.read({
      onError: (err) => errors.push(err),
      onProgress: (chunk) => chunks.push(chunk),
      onToolCalls: () => {},
    });
    expect(errors).toEqual([]);
    expect(result.content).toBe("non-stream reply");
    expect(result.reasoning).toBe("step 1");

    const nonStreamToolBody = new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "tool_calls",
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "call_1",
                  type: "function",
                  function: { name: "lookup_docs", arguments: '{"query":"5ire"}' },
                },
              ],
            },
          },
        ],
      }),
    ).body;
    const toolCallsSeen: Array<string | null> = [];
    const toolReader = new OpenAIReader((nonStreamToolBody as ReadableStream<Uint8Array>).getReader());
    const toolResult = await toolReader.read({
      onError: (err) => errors.push(err),
      onProgress: () => {},
      onToolCalls: (name) => toolCallsSeen.push(name),
    });
    expect(errors).toEqual([]);
    expect(toolCallsSeen).toEqual(["lookup_docs"]);
    expect(toolResult.tool).toEqual({
      id: "call_1",
      name: "lookup_docs",
      args: { query: "5ire" },
    });
  });

  test("does not send a chat with a missing key or an incompatible saved model", async () => {
    const missing = service(true, " ");
    const image = service(true, "example", "gpt-image-2");
    const customAlias = service(false, "example", "my-group/custom-alias");
    const chatCodex = service(false, "example", "gpt-5-codex");
    await expect(missing.run()).rejects.toThrow("API key");
    await expect(image.run()).rejects.toThrow("Chat Completions");
    await customAlias.run();
    await chatCodex.run();
    expect(missing.send).not.toHaveBeenCalled();
    expect(image.send).not.toHaveBeenCalled();
    expect(customAlias.send).toHaveBeenCalledTimes(1);
    expect(chatCodex.send).toHaveBeenCalledTimes(1);
  });
});
