import { dirname, join } from "node:path";
import { ensureDirSync } from "fs-extra";
import { Environment } from "@/main/environment";
import { Container } from "@/main/internal/container";
import { Logger } from "@/main/services/logger";
import {
  createLongMemoryProvider,
  type LongMemoryIngest,
  type LongMemoryProvider,
  type LongMemoryRecallInput,
} from "@/providers/LongMemory";

/**
 * Owns the optional LongMemory provider in the main process.
 *
 * LongMemory needs a Node.js runtime (ESM dynamic import and a native SQLite
 * binding) and the launch environment, neither of which is available in the
 * sandboxed renderer. The renderer reaches this service through the preload
 * bridge instead.
 */
export class LongMemory {
  #environment = Container.inject(Environment);
  #logger = Container.inject(Logger).scope("LongMemory");
  #provider: LongMemoryProvider;
  #storageReady = false;

  constructor() {
    const folder = join(this.#environment.userDataFolder, "LongMemory");

    this.#provider = createLongMemoryProvider({
      db_path: process.env.LONGMEMORY_DB_PATH || join(folder, "longmemory.db"),
    });
  }

  get enabled() {
    return this.#provider.enabled;
  }

  #ensureStorage() {
    if (this.#storageReady) {
      return;
    }

    ensureDirSync(dirname(this.#provider.config.db_path));
    this.#storageReady = true;
  }

  async ingest(entry: LongMemoryIngest) {
    if (!this.enabled) {
      return null;
    }

    try {
      this.#ensureStorage();
      return await this.#provider.ingest(entry);
    } catch (error) {
      this.#logger.error("Failed to ingest LongMemory entry:", error);
      throw error;
    }
  }

  async recall(input: LongMemoryRecallInput) {
    if (!this.enabled) {
      return null;
    }

    try {
      this.#ensureStorage();
      return await this.#provider.recall(input);
    } catch (error) {
      this.#logger.error("Failed to recall LongMemory entry:", error);
      throw error;
    }
  }

  async close() {
    await this.#provider.close();
  }
}
