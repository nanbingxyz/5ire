import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { shell } from "electron";
import { openSafeExternal } from "../../src/main/services/open-external";

jest.mock("electron", () => ({ shell: { openExternal: jest.fn() } }));

describe("openSafeExternal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test.each([
    "https://example.com/",
    "http://localhost:8080/",
    "mailto:user@example.com",
  ])("opens an allowed URL: %s", async (url) => {
    await openSafeExternal(url);
    expect(shell.openExternal).toHaveBeenCalledWith(url);
  });

  test.each([
    "file:///report.txt",
    "smb://files.example.com/share",
    "/relative",
    "",
    null,
  ])("ignores a URL outside the allowlist: %s", async (url) => {
    await openSafeExternal(url);
    expect(shell.openExternal).not.toHaveBeenCalled();
  });
});
