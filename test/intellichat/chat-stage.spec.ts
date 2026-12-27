/** @jest-environment jsdom */
import { expect, test } from "@jest/globals";
import type { IChat } from "../../src/intellichat/types";

jest.mock("renderer/logging", () => ({ captureException: jest.fn() }));
jest.mock("utils/util", () => ({ date2unix: jest.fn() }));
jest.mock("typeid-js", () => ({ typeid: jest.fn() }));
jest.mock("intellichat/validators", () => ({ isValidTemperature: jest.fn() }));

test.each([true, false])("saving a discovered model does not reopen the previous chat (cached %s)", async (cached) => {
  const first = { id: "a", provider: "TopxAI", model: "ERROR_MODEL", summary: "A" } as IChat;
  const second = { id: "b", provider: "Other", model: "other", summary: "B" } as IChat;
  let finishSave!: () => void;
  const write = new Promise<void>((resolve) => {
    finishSave = resolve;
  });
  const run = jest.fn().mockReturnValue(write);
  Object.defineProperty(window, "electron", {
    configurable: true,
    value: {
      store: { get: (_key: string, fallback: unknown) => fallback },
      db: { run, get: async () => first },
    },
  });
  const store = jest.requireActual<typeof import("../../src/stores/useChatStore")>(
    "../../src/stores/useChatStore",
  ).default;
  store.setState({ chat: first, chats: cached ? [first, second] : [second] });

  const pending = store.getState().editStage(first.id, { provider: "TopxAI", model: "topx-cub" });
  expect(run).toHaveBeenCalledTimes(1);
  store.setState({ chat: second });
  finishSave();
  await pending;

  expect(store.getState().chat).toEqual(second);
  if (cached) {
    expect(store.getState().chats[0]).toEqual({ ...first, model: "topx-cub" });
  }
});

test("changing the temporary chat model preserves drafts and explicit stream settings", async () => {
  Object.defineProperty(window, "electron", {
    configurable: true,
    value: { store: { get: (_key: string, fallback: unknown) => fallback, set: jest.fn() } },
  });
  const store = jest.requireActual<typeof import("../../src/stores/useChatStore")>(
    "../../src/stores/useChatStore",
  ).default;
  const stage = { provider: "TopxAI", model: "old", stream: false, input: "unfinished draft" };
  store.setState({ chat: { id: "temp", ...stage }, tempStage: stage });

  await store.getState().editStage("temp", { provider: "TopxAI", model: "topx-cub" });
  const expected = { ...stage, model: "topx-cub" };
  expect(store.getState().chat).toMatchObject(expected);
  expect(store.getState().tempStage).toMatchObject(expected);

  await store.getState().editStage("temp", { input: "", stream: true });
  expect(store.getState().chat).toMatchObject({ input: "", stream: true });
});
