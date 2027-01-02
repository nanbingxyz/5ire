/**
 * Optional LongMemory provider.
 *
 * Runtime requirements and setup:
 * - Node.js >= 20 (the official `longmemory` package is ESM-only).
 * - The optional npm dependency declared in `optionalDependencies`:
 *     npm install longmemory
 *   Nothing is loaded unless `LONGMEMORY_ENABLED=true` is set (or `enabled` is
 *   passed explicitly), so the default chat path does not depend on it.
 * - Memories are persisted with LongMemory's SQLite store. Set
 *   `LONGMEMORY_DB_PATH` to choose the database file (defaults to
 *   `./longmemory.db`). The SQLite store uses the native better-sqlite3 binding
 *   shipped with the installed package, so the usual Node.js native-module
 *   requirements apply. `LONGMEMORY_TENANT_ID` and `LONGMEMORY_USER_ID` are
 *   optional and default to `5ire` and `local-user`.
 *
 * Only the verified SDK surface is used: `createMemory`, `ingest`, `recall`,
 * `close` and the option keys `store`, `db_path`, `tenant_id`, `user_id`,
 * `text`, `mode`, `user_id`.
 *
 * Deletion caveat: deleting a chat or message in 5ire only removes the local
 * `chats`/`messages` rows. longmemory@2.1.6 exposes no verified delete API, so
 * the text previously ingested for that chat or message stays in the SQLite
 * database and can still be returned by `recall`. To erase stored memories,
 * disable LongMemory (`LONGMEMORY_ENABLED=false`) and remove the database file
 * at `db_path` (by default the app user data folder's
 * `LongMemory/longmemory.db`, or `LONGMEMORY_DB_PATH` when set).
 */

export type LongMemoryStore = "sqlite";

export interface LongMemoryOptions {
  enabled?: boolean;
  store?: LongMemoryStore;
  db_path?: string;
  tenant_id?: string;
  user_id?: string;
}

export interface LongMemoryConfig {
  enabled: boolean;
  store: LongMemoryStore;
  db_path: string;
  tenant_id: string;
  user_id: string;
}

export interface LongMemoryIngest {
  text: string;
  user_id?: string;
}

export interface LongMemoryRecallInput {
  text: string;
  mode?: "strict";
}

export interface LongMemoryRecallResult {
  context?: {
    text?: string;
  };
  items?: unknown[];
  [key: string]: unknown;
}

interface LongMemoryClient {
  ingest: (entry: { user_id: string; text: string }) => Promise<unknown>;
  recall: (query: { text: string; mode: "strict" }) => Promise<LongMemoryRecallResult>;
  close: () => Promise<void>;
}

interface LongMemoryModule {
  createMemory: (options: {
    store: LongMemoryStore;
    db_path: string;
    tenant_id: string;
    user_id: string;
  }) => Promise<LongMemoryClient>;
}

const getEnv = (key: string): string | undefined => {
  if (typeof process === "undefined" || !process.env) {
    return undefined;
  }
  return process.env[key];
};

const isEnabled = (value: string | undefined): boolean => {
  return ["1", "true", "yes", "on"].includes((value || "").trim().toLowerCase());
};

// Keep the optional dependency lazy. The function wrapper preserves a native
// `import()` when the project is compiled to CommonJS (for example by Jest),
// where TypeScript would otherwise rewrite it to `require()` and fail to load
// the ESM-only package.
const importLongMemory = (): Promise<unknown> => {
  return new Function("return import('longmemory')")();
};

export function resolveLongMemoryConfig(options: LongMemoryOptions = {}): LongMemoryConfig {
  return {
    enabled: options.enabled ?? isEnabled(getEnv("LONGMEMORY_ENABLED")),
    store: options.store ?? "sqlite",
    db_path: options.db_path ?? getEnv("LONGMEMORY_DB_PATH") ?? "./longmemory.db",
    tenant_id: options.tenant_id ?? getEnv("LONGMEMORY_TENANT_ID") ?? "5ire",
    user_id: options.user_id ?? getEnv("LONGMEMORY_USER_ID") ?? "local-user",
  };
}

export class LongMemoryProvider {
  readonly config: LongMemoryConfig;
  #memory: Promise<LongMemoryClient> | null = null;

  constructor(options: LongMemoryOptions = {}) {
    this.config = resolveLongMemoryConfig(options);
  }

  get enabled() {
    return this.config.enabled;
  }

  #getMemory() {
    if (!this.#memory) {
      this.#memory = importLongMemory()
        .then((module) => {
          const { createMemory } = module as unknown as LongMemoryModule;
          return createMemory({
            store: this.config.store,
            db_path: this.config.db_path,
            tenant_id: this.config.tenant_id,
            user_id: this.config.user_id,
          });
        })
        .catch((error) => {
          this.#memory = null;
          throw error;
        });
    }
    return this.#memory;
  }

  async ingest(entry: LongMemoryIngest) {
    if (!this.enabled) {
      return null;
    }
    const memory = await this.#getMemory();
    return memory.ingest({
      user_id: entry.user_id ?? this.config.user_id,
      text: entry.text,
    });
  }

  async recall(input: LongMemoryRecallInput) {
    if (!this.enabled) {
      return null;
    }
    const memory = await this.#getMemory();
    return memory.recall({
      text: input.text,
      mode: input.mode ?? "strict",
    });
  }

  async close() {
    if (!this.#memory) {
      return;
    }
    const pending = this.#memory;
    this.#memory = null;
    const memory = await pending.catch(() => null);
    if (memory) {
      await memory.close();
    }
  }
}

export function createLongMemoryProvider(options: LongMemoryOptions = {}) {
  return new LongMemoryProvider(options);
}
