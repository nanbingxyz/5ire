// Regression: a provider saved under its old name (UberLLM) is edited after the
// rename to MartLLM; after a restart, an existing chat that still says UberLLM
// must use the edited settings, and only one saved entry may remain.
jest.mock("stores/useAuthStore", () => ({
  __esModule: true,
  default: { getState: () => ({ getSession: () => null }) },
}));

type Saved = Record<string, any>;

const disk: Saved = {};
(global as any).window = {
  electron: {
    store: {
      get: (key: string) => (key in disk ? JSON.parse(JSON.stringify(disk[key])) : undefined),
      set: (key: string, value: any) => {
        disk[key] = JSON.parse(JSON.stringify(value));
      },
    },
  },
};

// A fresh app start: the store module is loaded again from what is on disk.
const start = () => {
  let store: any;
  jest.isolateModules(() => {
    store = require("stores/useProviderStore").default;
  });
  return store.getState();
};

describe("renamed provider settings", () => {
  beforeEach(() => {
    for (const k of Object.keys(disk)) delete disk[k];
    disk.providers = [{ name: "UberLLM", apiKey: "old-key", models: [] }];
  });

  test("editing MartLLM updates the migrated entry and an old chat uses it after a restart", () => {
    start().updateProvider("MartLLM", { apiKey: "new-key" });

    expect(disk.providers.map((p: Saved) => p.name)).toEqual(["MartLLM"]);
    expect(disk.providers[0].apiKey).toBe("new-key");

    const chatProvider = start().getAvailableProvider("UberLLM");
    expect(chatProvider.name).toBe("MartLLM");
    expect(chatProvider.apiKey).toBe("new-key");
  });

  test("an edit made under the old name lands on the same entry", () => {
    start().updateProvider("UberLLM", { apiKey: "newer-key" });
    expect(disk.providers).toHaveLength(1);
    expect(start().getAvailableProvider("MartLLM").apiKey).toBe("newer-key");
  });

  test("a duplicate left by the old code is cleaned up at start, MartLLM wins", () => {
    disk.providers = [
      { name: "UberLLM", apiKey: "stale", models: [] },
      { name: "MartLLM", apiKey: "edited", models: [] },
    ];
    const state = start();
    expect(disk.providers.map((p: Saved) => p.name)).toEqual(["MartLLM"]);
    expect(state.getAvailableProvider("UberLLM").apiKey).toBe("edited");
  });

  test("a custom provider can not take the retired name UberLLM", () => {
    const state = start();
    expect(state.isProviderDuplicated("UberLLM")).toBe(true);
    expect(state.isProviderDuplicated("MartLLM")).toBe(true);
    expect(state.isProviderDuplicated("My Provider")).toBe(false);
  });
});
