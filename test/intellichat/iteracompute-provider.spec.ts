import { describe, expect, jest, test } from "@jest/globals";
import IteraComputeChatService from "../../src/intellichat/services/IteraComputeChatService";
import type { IChatContext } from "../../src/intellichat/types";
import { getBuiltInProvider, getChatAPISchema, providers } from "../../src/providers";

jest.mock("renderer/components/MCPServerApprovalPolicyDialog", () => ({
  __esModule: true,
  default: {
    open: jest.fn(),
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

describe("IteraCompute built-in provider", () => {
  test("is registered in built-in providers with OpenAI-compatible schema", () => {
    const provider = getBuiltInProvider("IteraCompute");
    expect(provider).toBeDefined();
    expect(providers.IteraCompute).toBe(provider);
    expect(provider.apiBase).toBe("https://api.iteracompute.com/v1");
    expect(provider.currency).toBe("USD");
    expect(provider.options).toEqual({
      apiBaseCustomizable: true,
      apiKeyCustomizable: true,
      modelsEndpoint: "/models",
    });
    expect(getChatAPISchema("IteraCompute")).toEqual(["base", "key", "proxy"]);
  });

  test("IteraComputeChatService instantiates with IteraCompute provider config", () => {
    const provider = getBuiltInProvider("IteraCompute");
    const chatCtx = {
      getProvider: () => ({ ...provider, apiKey: "ic-test-key" }),
      getModel: () => ({ name: "deepseek/deepseek-v4.1-flash-1017" }),
    } as unknown as IChatContext;

    const service = new IteraComputeChatService("IteraCompute", chatCtx);
    expect(service).toBeInstanceOf(IteraComputeChatService);
    expect(service.provider.name).toBe("IteraCompute");
    expect(service.provider.apiBase).toBe("https://api.iteracompute.com/v1");
  });
});
