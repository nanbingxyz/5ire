import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import { LongMemoryProvider, resolveLongMemoryConfig } from "../../src/providers/LongMemory";

const isLongMemoryInstalled = () => {
  try {
    require.resolve("longmemory");
    return true;
  } catch {
    return false;
  }
};

const resolveNodeExecutable = () => {
  const electronDirectory = resolve(__dirname, "../../node_modules/electron");

  try {
    const executable = readFileSync(join(electronDirectory, "path.txt"), "utf8").trim();
    return {
      executable: join(electronDirectory, "dist", executable),
      env: { ELECTRON_RUN_AS_NODE: "1" },
    };
  } catch {
    return { executable: process.execPath, env: {} };
  }
};

describe("LongMemory provider", () => {
  let folder: string;
  let dbPath: string;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "5ire-longmemory-"));
    dbPath = join(folder, "longmemory.db");
  });

  afterAll(() => {
    rmSync(folder, { force: true, recursive: true });
  });

  it("stays disabled by default", async () => {
    const previous = process.env.LONGMEMORY_ENABLED;
    delete process.env.LONGMEMORY_ENABLED;

    try {
      const provider = new LongMemoryProvider({
        db_path: dbPath,
        tenant_id: "acme",
        user_id: "alice",
      });

      await expect(provider.ingest({ text: "I prefer TypeScript" })).resolves.toBeNull();
      await expect(provider.recall({ text: "What language?", mode: "strict" })).resolves.toBeNull();
      await provider.close();
    } finally {
      if (previous === undefined) {
        delete process.env.LONGMEMORY_ENABLED;
      } else {
        process.env.LONGMEMORY_ENABLED = previous;
      }
    }
  });

  it("can be explicitly disabled", async () => {
    const provider = new LongMemoryProvider({
      enabled: false,
      db_path: dbPath,
      tenant_id: "acme",
      user_id: "alice",
    });

    await expect(provider.ingest({ text: "I prefer TypeScript" })).resolves.toBeNull();
    await expect(provider.recall({ text: "What language?", mode: "strict" })).resolves.toBeNull();
    await provider.close();
  });

  it("resolves its sqlite configuration", () => {
    const config = resolveLongMemoryConfig({
      enabled: true,
      db_path: dbPath,
      tenant_id: "acme",
      user_id: "alice",
    });

    expect(config).toEqual({
      enabled: true,
      store: "sqlite",
      db_path: dbPath,
      tenant_id: "acme",
      user_id: "alice",
    });
  });

  const persistenceIt = isLongMemoryInstalled() ? it : it.skip;

  persistenceIt("persists and recalls memories with the sqlite store", () => {
    const scriptPath = join(folder, "exercise-longmemory.ts");
    const providerPath = resolve(__dirname, "../../src/providers/LongMemory.ts");

    // Run the adapter in a Node.js process so the ESM-only package and its
    // native SQLite binding are loaded exactly as they are at runtime, instead
    // of through Jest's CommonJS module sandbox.
    writeFileSync(
      scriptPath,
      `
import { LongMemoryProvider } from ${JSON.stringify(providerPath)};

const options = {
  enabled: true,
  db_path: ${JSON.stringify(dbPath)},
  tenant_id: "acme",
  user_id: "alice",
};

async function main() {
  const first = new LongMemoryProvider(options);
  try {
    await first.ingest({ text: "I prefer TypeScript" });
    const result = await first.recall({ text: "What language?", mode: "strict" });
    if (!result?.context?.text?.includes("TypeScript")) {
      throw new Error("The first recall did not return the ingested memory");
    }
  } finally {
    await first.close();
  }

  const second = new LongMemoryProvider(options);
  try {
    const result = await second.recall({ text: "What language?", mode: "strict" });
    if (!result?.context?.text?.includes("TypeScript")) {
      throw new Error("The persisted memory was not recalled after reopening");
    }
    console.log("persisted:" + result.context.text);
  } finally {
    await second.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
`,
      "utf8",
    );

    const { executable, env } = resolveNodeExecutable();
    const output = execFileSync(executable, ["--import", "tsx", scriptPath], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: { ...process.env, ...env },
      timeout: 60000,
    });

    expect(output).toContain("persisted");
    expect(output).toContain("TypeScript");
  }, 60000);
});
