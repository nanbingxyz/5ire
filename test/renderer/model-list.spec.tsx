/** @jest-environment jsdom */
import { afterEach, describe, expect, jest, test } from "@jest/globals";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ERROR_MODEL } from "../../src/consts";
import type { IChatModelConfig, IChatProviderConfig } from "../../src/providers/types";

const mockStore: {
  provider: IChatProviderConfig;
  getModels: jest.Mock<
    (
      provider: IChatProviderConfig,
      options?: { withDisabled?: boolean; signal?: AbortSignal },
    ) => Promise<IChatModelConfig[]>
  >;
} = {
  provider: {
    name: "Xindu",
    apiBase: "https://xindu.xyz/v1",
    apiKey: "older-key",
    modelsEndpoint: "/models",
    models: [],
  } as unknown as IChatProviderConfig,
  getModels: jest.fn(),
};

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));
jest.mock("hooks/useUI", () => () => ({ heightStyle: (n: number) => `${n}px` }));
jest.mock(
  "stores/useProviderStore",
  () => (selector?: (s: typeof mockStore) => unknown) => (selector ? selector(mockStore) : mockStore),
);
jest.mock("renderer/components/TooltipIcon", () => () => null);
jest.mock("../../src/renderer/pages/providers/ModelFormDrawer", () => () => null);
jest.mock("../../src/renderer/pages/providers/ModelCapabilityTag", () => () => null);
jest.mock("@fluentui/react-icons", () => ({
  AddCircleFilled: () => null,
  AddCircleRegular: () => null,
  CaretRight16Regular: () => null,
  bundleIcon: () => () => null,
}));
jest.mock("@fluentui/react-components", () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children);
  return {
    Button: Pass,
    Combobox: Pass,
    List: Pass,
    ListItem: Pass,
    Option: Pass,
    Skeleton: Pass,
    SkeletonItem: () => React.createElement("div", { "data-testid": "skeleton" }),
  };
});

import ModelList from "../../src/renderer/pages/providers/ModelList";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("ModelList race & lifecycle handling", () => {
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
    mockStore.getModels.mockReset();
  });

  test("aborts stale key-group fetch and keeps newer response even when older resolves last", async () => {
    const pending: Array<{
      key: string;
      signal?: AbortSignal;
      resolve: (models: IChatModelConfig[]) => void;
    }> = [];

    mockStore.provider = {
      name: "Xindu",
      apiBase: "https://xindu.xyz/v1",
      apiKey: "older",
      modelsEndpoint: "/models",
      models: [],
    } as unknown as IChatProviderConfig;

    mockStore.getModels.mockImplementation((provider, opt) => {
      return new Promise<IChatModelConfig[]>((resolve) => {
        pending.push({ key: provider.apiKey || "", signal: opt?.signal, resolve });
      });
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(React.createElement(ModelList));
    });
    expect(pending).toHaveLength(1);
    expect(pending[0].key).toBe("older");

    mockStore.provider = { ...mockStore.provider, apiKey: "newer" };
    await act(async () => {
      root?.render(React.createElement(ModelList));
    });
    expect(pending).toHaveLength(2);
    expect(pending[0].signal?.aborted).toBe(true);
    expect(pending[1].signal?.aborted).toBe(false);

    await act(async () => {
      pending[1].resolve([
        { id: "m-new", name: "newer-group-model", isReady: true } as unknown as IChatModelConfig,
        { id: "m-err", name: ERROR_MODEL, isReady: false } as unknown as IChatModelConfig,
      ]);
    });
    await act(async () => {
      pending[0].resolve([{ id: "m-old", name: "older-group-model", isReady: true } as unknown as IChatModelConfig]);
    });

    expect(container.textContent).toContain("newer-group-model");
    expect(container.textContent).not.toContain("older-group-model");
    expect(container.textContent).not.toContain(ERROR_MODEL);
  });

  test("aborts in-flight discovery on unmount", async () => {
    let capturedSignal: AbortSignal | undefined;
    mockStore.getModels.mockImplementation((_p, opt) => {
      capturedSignal = opt?.signal;
      return new Promise<IChatModelConfig[]>(() => {});
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(React.createElement(ModelList));
    });
    expect(capturedSignal?.aborted).toBe(false);

    await act(async () => {
      root?.unmount();
    });
    root = null;
    expect(capturedSignal?.aborted).toBe(true);
  });
});
