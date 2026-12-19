/** @jest-environment jsdom */
import { afterEach, describe, expect, jest, test } from "@jest/globals";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ERROR_MODEL } from "../../src/consts";
import type { IChat, IChatContext } from "../../src/intellichat/types";
import type { IChatModelConfig, IChatProviderConfig } from "../../src/providers/types";

const mockProviderStore: {
  providers: IChatProviderConfig[];
  getAvailableProviders: () => IChatProviderConfig[];
  getModels: jest.Mock<
    (provider: IChatProviderConfig, options?: { signal?: AbortSignal }) => Promise<IChatModelConfig[]>
  >;
} = {
  providers: [],
  getAvailableProviders: () => mockProviderStore.providers,
  getModels: jest.fn(),
};

const mockChatStore: {
  editStage: (chatId: string, stage: { provider?: string; model?: string }) => void;
} = {
  editStage: () => {},
};

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));
jest.mock("mousetrap", () => ({
  bind: jest.fn(),
  unbind: jest.fn(),
}));
jest.mock("renderer/logging", () => ({
  captureException: jest.fn(),
}));
jest.mock("renderer/components/Spinner", () => () => null);
jest.mock("renderer/components/ToolStatusIndicator", () => () => null);
jest.mock("stores/useProviderStore", () => () => mockProviderStore);
jest.mock("stores/useChatStore", () => (selector: (s: typeof mockChatStore) => unknown) => selector(mockChatStore));
jest.mock("@fluentui/react-icons", () => ({
  ChevronDownRegular: () => null,
}));
jest.mock("@fluentui/react-components", () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children);
  return {
    Menu: Pass,
    MenuTrigger: Pass,
    MenuList: Pass,
    MenuPopover: Pass,
    Field: Pass,
    Input: () => React.createElement("input"),
    Button: ({ children, title }: { children?: React.ReactNode; title?: string }) =>
      React.createElement("button", { type: "button", title }, children),
    MenuItem: ({
      children,
      onClick,
      disabled,
    }: {
      children?: React.ReactNode;
      onClick?: () => void;
      disabled?: boolean;
    }) => React.createElement("button", { type: "button", role: "menuitem", onClick, disabled }, children),
  };
});

import ModelCtrl from "../../src/renderer/pages/chat/Editor/Toolbar/ModelCtrl";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("ModelCtrl single-fetch & stateful editStage behavior", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    container?.remove();
    container = null;
    mockProviderStore.getModels.mockReset();
  });

  test("fetches once on mount, once on provider switch with stateful editStage, and zero times on model switch", async () => {
    const prevProvider = {
      name: "Previous",
      apiBase: "https://prev.example/v1",
      apiKey: "prev-key",
      modelsEndpoint: "/models",
      isReady: true,
      models: [],
    } as unknown as IChatProviderConfig;
    const xinduProvider = {
      name: "Xindu",
      apiBase: "https://xindu.xyz/v1",
      apiKey: "xindu-key",
      modelsEndpoint: "/models",
      isReady: true,
      models: [],
    } as unknown as IChatProviderConfig;

    const priorModel = { id: "m1", name: "prior-model", isReady: true } as unknown as IChatModelConfig;
    const xinduModelA = { id: "x1", name: "gpt-6.1-sol", isReady: true } as unknown as IChatModelConfig;
    const xinduModelB = { id: "x2", name: "deepseek-chat", isReady: true } as unknown as IChatModelConfig;

    mockProviderStore.providers = [prevProvider, xinduProvider];
    mockProviderStore.getModels.mockImplementation(async (p) => {
      if (p.name === "Previous") return [priorModel];
      return [xinduModelA, xinduModelB];
    });

    let chat: IChat = { id: "chat-1", provider: "Previous", model: "prior-model" } as IChat;
    const allModels: Record<string, IChatModelConfig> = {
      "prior-model": priorModel,
      "gpt-6.1-sol": xinduModelA,
      "deepseek-chat": xinduModelB,
    };
    const makeCtx = (): IChatContext =>
      ({
        getProvider: () => (chat.provider === "Xindu" ? xinduProvider : prevProvider),
        getModel: () => allModels[chat.model || ""] || priorModel,
      }) as unknown as IChatContext;

    const edits: Array<[string, { provider?: string; model?: string }]> = [];
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    const renderCtrl = () => {
      root?.render(React.createElement(ModelCtrl, { chat, ctx: makeCtx() }));
    };

    mockChatStore.editStage = (chatId, stage) => {
      edits.push([chatId, stage]);
      chat = {
        ...chat,
        provider: stage.provider ?? chat.provider,
        model: stage.model ?? chat.model,
      };
      renderCtrl();
    };

    // 1. Mount: must call getModels(Previous) exactly ONCE (no mount double-fetch).
    await act(async () => {
      renderCtrl();
    });
    expect(mockProviderStore.getModels).toHaveBeenCalledTimes(1);
    expect(edits).toHaveLength(0);

    // 2. Switch provider to Xindu: must call getModels(Xindu) ONCE and NOT loop when editStage mutates chat.
    await act(async () => {
      const items = [...(container?.querySelectorAll('[role="menuitem"]') || [])] as HTMLButtonElement[];
      const xinduBtn = items.find((el) => el.textContent?.includes("Xindu"));
      xinduBtn?.click();
    });
    expect(mockProviderStore.getModels).toHaveBeenCalledTimes(2);
    expect(edits).toEqual([["chat-1", { provider: "Xindu", model: "gpt-6.1-sol" }]]);

    // 3. Switch model within Xindu: must call editStage and trigger ZERO extra getModels calls.
    await act(async () => {
      const items = [...(container?.querySelectorAll('[role="menuitem"]') || [])] as HTMLButtonElement[];
      const deepseekBtn = items.find((el) => el.textContent?.includes("deepseek-chat"));
      deepseekBtn?.click();
    });
    expect(mockProviderStore.getModels).toHaveBeenCalledTimes(2);
    expect(edits).toEqual([
      ["chat-1", { provider: "Xindu", model: "gpt-6.1-sol" }],
      ["chat-1", { provider: "Xindu", model: "deepseek-chat" }],
    ]);
  });

  test("restores previous selection without calling editStage when discovery fails or returns empty/ERROR_MODEL", async () => {
    const prevProvider = { name: "Previous", isReady: true, models: [] } as unknown as IChatProviderConfig;
    const xinduProvider = { name: "Xindu", isReady: true, models: [] } as unknown as IChatProviderConfig;
    const priorModel = { id: "m1", name: "prior-model", isReady: true } as unknown as IChatModelConfig;
    mockProviderStore.providers = [prevProvider, xinduProvider];

    const edits: unknown[] = [];
    mockChatStore.editStage = (...args) => edits.push(args);

    for (const outcome of ["error_model", "empty", "throw"] as const) {
      mockProviderStore.getModels.mockImplementation(async (p) => {
        if (p.name === "Previous") return [priorModel];
        if (outcome === "error_model") return [{ name: ERROR_MODEL, isReady: false } as unknown as IChatModelConfig];
        if (outcome === "empty") return [];
        throw new Error("network boom");
      });

      container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);
      const chat = { id: "chat-err", provider: "Previous", model: "prior-model" } as IChat;
      const ctx = { getProvider: () => prevProvider, getModel: () => priorModel } as unknown as IChatContext;

      await act(async () => {
        root?.render(React.createElement(ModelCtrl, { chat, ctx }));
      });
      await act(async () => {
        const items = [...(container?.querySelectorAll('[role="menuitem"]') || [])] as HTMLButtonElement[];
        items.find((el) => el.textContent?.includes("Xindu"))?.click();
      });

      const titles = [...container.querySelectorAll("button[title]")].map((b) => b.textContent);
      expect(titles).toEqual(["Previous", "prior-model"]);
      expect(edits).toHaveLength(0);

      await act(async () => {
        root?.unmount();
      });
      root = null;
      container.remove();
      container = null;
    }
  });

  test("aborts in-flight fetch on unmount", async () => {
    const xinduProvider = { name: "Xindu", isReady: true, models: [] } as unknown as IChatProviderConfig;
    const model = { id: "x1", name: "gpt-6.1-sol", isReady: true } as unknown as IChatModelConfig;
    mockProviderStore.providers = [xinduProvider];
    let capturedSignal: AbortSignal | undefined;
    mockProviderStore.getModels.mockImplementation((_p, opt) => {
      capturedSignal = opt?.signal;
      return new Promise<IChatModelConfig[]>(() => {});
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    const chat = { id: "chat-abort", provider: "Xindu", model: "gpt-6.1-sol" } as IChat;
    const ctx = { getProvider: () => xinduProvider, getModel: () => model } as unknown as IChatContext;

    await act(async () => {
      root?.render(React.createElement(ModelCtrl, { chat, ctx }));
    });
    expect(capturedSignal?.aborted).toBe(false);

    await act(async () => {
      root?.unmount();
    });
    root = null;
    expect(capturedSignal?.aborted).toBe(true);
  });

  test("aborts pending K2 reload when active provider reverts K1 -> K2 -> K1 and disables model items while loading", async () => {
    const providerK1 = { name: "K1", apiKey: "k1", isReady: true, models: [] } as unknown as IChatProviderConfig;
    const providerK2 = { name: "K2", apiKey: "k2", isReady: true, models: [] } as unknown as IChatProviderConfig;
    const modelK1 = { id: "m1", name: "k1-model", isReady: true } as unknown as IChatModelConfig;
    const modelK2 = { id: "m2", name: "k2-model", isReady: true } as unknown as IChatModelConfig;
    mockProviderStore.providers = [providerK1, providerK2];

    let resolveK2: ((models: IChatModelConfig[]) => void) | undefined;
    let k2Signal: AbortSignal | undefined;
    mockProviderStore.getModels.mockImplementation((p, opt) => {
      if (p.name === "K1") return Promise.resolve([modelK1]);
      k2Signal = opt?.signal;
      return new Promise<IChatModelConfig[]>((resolve) => {
        resolveK2 = resolve;
      });
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    let chat: IChat = { id: "chat-race", provider: "K1", model: "k1-model" } as IChat;
    const renderWith = (active: IChatProviderConfig, model: IChatModelConfig) => {
      const ctx = { getProvider: () => active, getModel: () => model } as unknown as IChatContext;
      root?.render(React.createElement(ModelCtrl, { chat, ctx }));
    };

    // 1. Initial K1 load completes.
    await act(async () => {
      renderWith(providerK1, modelK1);
    });
    expect(mockProviderStore.getModels).toHaveBeenCalledTimes(1);

    // 2. External change switches active provider to K2 (remains pending).
    chat = { id: "chat-race", provider: "K2", model: "k2-model" } as IChat;
    await act(async () => {
      renderWith(providerK2, modelK2);
    });
    expect(mockProviderStore.getModels).toHaveBeenCalledTimes(2);
    expect(k2Signal?.aborted).toBe(false);

    // Model MenuItems must be disabled while discovery is pending.
    const modelMenuItem = [...(container?.querySelectorAll('[role="menuitem"]') || [])].find((el) =>
      el.textContent?.includes("k1-model"),
    ) as HTMLButtonElement | undefined;
    expect(modelMenuItem?.disabled).toBe(true);

    // 3. External change switches back to K1 BEFORE K2 finishes: K2 must be aborted!
    chat = { id: "chat-race", provider: "K1", model: "k1-model" } as IChat;
    await act(async () => {
      renderWith(providerK1, modelK1);
    });
    expect(k2Signal?.aborted).toBe(true);

    // Even if K2 resolves late now, K1 stays active.
    await act(async () => {
      resolveK2?.([modelK2]);
    });
    const titles = [...(container?.querySelectorAll("button[title]") || [])].map((b) => b.textContent);
    expect(titles).toEqual(["K1", "k1-model"]);
  });

  test("stages discovered default when context has no model, and invalidates pending provider switch on external model change", async () => {
    const providerA = { name: "A", apiKey: "ka", isReady: true, models: [] } as unknown as IChatProviderConfig;
    const providerB = { name: "B", apiKey: "kb", isReady: true, models: [] } as unknown as IChatProviderConfig;
    const modelA1 = { id: "a1", name: "a1-model", isDefault: true, isReady: true } as unknown as IChatModelConfig;
    const modelA2 = { id: "a2", name: "a2-model", isReady: true } as unknown as IChatModelConfig;
    const modelB1 = { id: "b1", name: "b1-model", isDefault: true, isReady: true } as unknown as IChatModelConfig;
    mockProviderStore.providers = [providerA, providerB];

    let resolveB: ((models: IChatModelConfig[]) => void) | undefined;
    let bSignal: AbortSignal | undefined;
    mockProviderStore.getModels.mockImplementation((p, opt) => {
      if (p.name === "A") return Promise.resolve([modelA1, modelA2]);
      bSignal = opt?.signal;
      return new Promise<IChatModelConfig[]>((resolve) => {
        resolveB = resolve;
      });
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    let chat: IChat = { id: "chat-empty-model", provider: "A" } as IChat;
    const modelsByName: Record<string, IChatModelConfig> = {
      "a1-model": modelA1,
      "a2-model": modelA2,
      "b1-model": modelB1,
    };
    const edits: Array<[string, { provider?: string; model?: string }]> = [];
    const renderCtrl = () => {
      const ctx = {
        getProvider: () => (chat.provider === "B" ? providerB : providerA),
        getModel: () => (chat.model ? modelsByName[chat.model] : undefined),
      } as unknown as IChatContext;
      root?.render(React.createElement(ModelCtrl, { chat, ctx }));
    };

    mockChatStore.editStage = (chatId, stage) => {
      edits.push([chatId, stage]);
      chat = {
        ...chat,
        provider: stage.provider ?? chat.provider,
        model: stage.model ?? chat.model,
      };
      renderCtrl();
    };

    // 1. Mount with no saved model in context -> stages discovered default once without extra fetches.
    await act(async () => {
      renderCtrl();
    });
    expect(mockProviderStore.getModels).toHaveBeenCalledTimes(1);
    expect(edits).toEqual([["chat-empty-model", { provider: "A", model: "a1-model" }]]);

    // 2. User initiates toolbar switch to provider B (stays pending).
    await act(async () => {
      const items = [...(container?.querySelectorAll('[role="menuitem"]') || [])] as HTMLButtonElement[];
      items.find((el) => el.textContent?.includes("B"))?.click();
    });
    expect(mockProviderStore.getModels).toHaveBeenCalledTimes(2);
    expect(bSignal?.aborted).toBe(false);

    // 3. Before B resolves, external dialog selects A/a2-model.
    await act(async () => {
      mockChatStore.editStage("chat-empty-model", { provider: "A", model: "a2-model" });
    });
    expect(bSignal?.aborted).toBe(true);
    expect(mockProviderStore.getModels).toHaveBeenCalledTimes(2);

    // 4. Late resolution of B must not overwrite A/a2-model.
    await act(async () => {
      resolveB?.([modelB1]);
    });
    const titles = [...(container?.querySelectorAll("button[title]") || [])].map((b) => b.textContent);
    expect(titles).toEqual(["A", "a2-model"]);
  });
});
