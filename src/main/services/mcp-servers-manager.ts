import { eq } from "drizzle-orm";
import { BrowserWindow, dialog, type MessageBoxSyncOptions } from "electron";
import { isEqual } from "lodash";
import { default as memoize } from "memoizee";
import { Database } from "@/main/database";
import type { Server } from "@/main/database/types";
import { Environment } from "@/main/environment";
import { Container } from "@/main/internal/container";
import { Stateful } from "@/main/internal/stateful";
import { Logger } from "@/main/services/logger";

/**
 * Manages MCP (Machine Control Protocol) servers including creation, deletion,
 * activation, deactivation, and real-time monitoring of server states.
 *
 * This class provides methods to perform CRUD operations on MCP servers and
 * maintains live queries to track server state changes in real-time.
 */
export class MCPServersManager extends Stateful.Persistable<MCPServersManager.State> {
  #logger = Container.inject(Logger).scope("MCPServersManager");
  #database = Container.inject(Database);

  /**
   * Initializes the MCPServersManager instance.
   *
   * Memoizes the liveServers and liveActiveServers methods to cache their results
   * and avoid redundant computations. The memoization is configured to use
   * primitive values as cache keys and handle promises.
   */
  constructor() {
    super({
      name: "mcp-servers-manager",
      directory: Container.inject(Environment).storiesFolder,
      defaults: {
        shortIds: new Map(),
        nextShortId: 0,
      },
    });

    this.liveServers = memoize(this.liveServers.bind(this), {
      primitive: true,
      promise: true,
    });
    this.liveActiveServers = memoize(this.liveActiveServers.bind(this), {
      primitive: true,
      promise: true,
    });
  }

  /**
   * Initializes the manager by populating the short ID map from existing servers in the database.
   * This ensures that servers created in previous sessions are assigned a short ID.
   */
  async init() {
    const client = this.#database.client;
    const schema = this.#database.schema;

    await client
      .select({ id: schema.server.id })
      .from(schema.server)
      .execute()
      .then((servers) => {
        for (const server of servers) {
          this.update((draft) => {
            if (!draft.shortIds.has(server.id)) {
              draft.shortIds.set(server.id, draft.nextShortId++);
            }
          });
        }
      });
  }

  /**
   * Creates a new MCP server in the database.
   *
   * @param options - The options for creating the server
   */
  async createServer(options: MCPServersManager.CreateServerOptions) {
    const client = this.#database.client;
    const schema = this.#database.schema;

    if (options.transport !== "stdio") {
      try {
        new URL(options.endpoint);
      } catch {
        throw new Error("Invalid remote server url");
      }
    }

    if (options.projectId) {
      await client
        .select()
        .from(schema.project)
        .where(eq(schema.project.id, options.projectId))
        .then(async ([project]) => {
          if (!project) {
            throw new Error("Project not found");
          }
        });
    }

    if (options.transport === "stdio" && options.active !== false) {
      this.#confirmLocalCommand(options.endpoint);
    }

    await client
      .insert(schema.server)
      .values(options)
      .returning()
      .execute()
      .then(([server]) => {
        this.update((draft) => {
          if (!draft.shortIds.has(server.id)) {
            draft.shortIds.set(server.id, draft.nextShortId++);
          }
        });
      });
  }

  /**
   * Deletes an existing MCP server from the database.
   *
   * @param options - The options for deleting the server
   */
  async deleteServer(options: MCPServersManager.DeleteServerOptions) {
    const client = this.#database.client;
    const schema = this.#database.schema;

    await client.delete(schema.server).where(eq(schema.server.id, options.id)).execute();

    this.update((draft) => {
      draft.shortIds.delete(options.id);
    });
  }

  /**
   * Updates an existing MCP server in the database.
   *
   * @param options - The options for updating the server
   */
  async updateServer(options: MCPServersManager.UpdateServerOptions) {
    const client = this.#database.client;
    const schema = this.#database.schema;

    await client.transaction(async (tx) => {
      const [server] = await tx.select().from(schema.server).where(eq(schema.server.id, options.id));
      if (
        server?.active &&
        server.transport === "stdio" &&
        (server.endpoint !== options.endpoint || !isEqual(server.config, options.config))
      ) {
        this.#confirmLocalCommand(options.endpoint);
      }

      await tx
        .update(schema.server)
        .set({
          label: options.label,
          config: options.config,
          endpoint: options.endpoint,
          approvalPolicy: options.approvalPolicy,
          description: options.description,
        })
        .where(eq(schema.server.id, options.id));
    });
  }

  /**
   * Activates an existing MCP server in the database.
   *
   * @param options - The options for activating the server
   */
  async activateServer(options: MCPServersManager.ActivateServerOptions) {
    const client = this.#database.client;
    const schema = this.#database.schema;

    await client.transaction(async (tx) => {
      const [server] = await tx.select().from(schema.server).where(eq(schema.server.id, options.id));
      if (server?.active === false && server.transport === "stdio") {
        this.#confirmLocalCommand(server.endpoint);
      }

      await tx.update(schema.server).set({ active: true }).where(eq(schema.server.id, options.id));
    });
  }

  #confirmLocalCommand(endpoint: string) {
    const options: MessageBoxSyncOptions = {
      type: "warning",
      title: "Local MCP server",
      message: "Allow 5ire to run this local MCP command?",
      detail: endpoint,
      buttons: ["Cancel", "Allow"],
      cancelId: 0,
      defaultId: 0,
      noLink: true,
    };
    const window = BrowserWindow.getFocusedWindow();
    const response = window ? dialog.showMessageBoxSync(window, options) : dialog.showMessageBoxSync(options);
    if (response !== 1) throw new Error("Local MCP command was not approved");
  }

  /**
   * Deactivates an existing MCP server in the database.
   *
   * @param options - The options for deactivating the server
   */
  async deactivateServer(options: MCPServersManager.DeactivateServerOptions) {
    const client = this.#database.client;
    const schema = this.#database.schema;

    await client.update(schema.server).set({ active: false }).where(eq(schema.server.id, options.id)).execute();
  }

  /**
   * Creates a live query select object with aliased columns for server data.
   *
   * This method prepares the column selection for live queries by aliasing
   * the server table columns to ensure consistent property names in the results.
   *
   * @returns An object mapping aliased column names to their respective column references
   */
  #createLiveQuerySelect() {
    const schema = this.#database.schema;

    return Database.utils.aliasedColumns({
      id: schema.server.id,
      createTime: schema.server.createTime,
      updateTime: schema.server.updateTime,
      label: schema.server.label,
      description: schema.server.description,
      transport: schema.server.transport,
      approvalPolicy: schema.server.approvalPolicy,
      active: schema.server.active,
      projectId: schema.server.projectId,
      config: schema.server.config,
      endpoint: schema.server.endpoint,
    });
  }

  /**
   * Listen to server changes in real-time
   * Returns an object with subscribe method, refresh function and initial results
   * that continuously pushes updates of servers
   *
   * @returns Object containing:
   * - subscribe: Function to add a subscriber that receives updates
   * - refresh: Function to manually refresh the data
   * - initialResults: Initial set of server data
   */
  async liveServers() {
    const schema = this.#database.schema;
    const client = this.#database.client;
    const driver = this.#database.driver;
    const logger = this.#logger.scope("LiveServers");

    const query = client.select(this.#createLiveQuerySelect()).from(schema.server).orderBy(schema.server.createTime);

    const sql = query.toSQL();
    const subscribers = new Set<(results: typeof live.initialResults) => void>();

    const live = await driver.live.query<Awaited<ReturnType<(typeof query)["execute"]>>[number]>({
      query: sql.sql,
      params: sql.params,
      callback: (results) => {
        for (const subscriber of subscribers) {
          subscriber(results);
        }
      },
    });

    logger.debug("Live query started");

    return {
      subscribe: (subscriber: (results: typeof live.initialResults) => void) => {
        subscribers.add(subscriber);
        return () => {
          subscribers.delete(subscriber);
        };
      },
      refresh: live.refresh,
      initialResults: live.initialResults,
    };
  }

  /**
   * Listen to active server changes in real-time
   * Returns an object with subscribe method, refresh function and initial results
   * that continuously pushes updates of active servers
   *
   * @returns Object containing:
   * - subscribe: Function to add a subscriber that receives updates
   * - refresh: Function to manually refresh the data
   * - initialResults: Initial set of active server data
   */
  async liveActiveServers() {
    const schema = this.#database.schema;
    const client = this.#database.client;
    const driver = this.#database.driver;
    const logger = this.#logger.scope("LiveActiveServers");

    const query = client
      .select(this.#createLiveQuerySelect())
      .from(schema.server)
      .where(eq(schema.server.active, true))
      .orderBy(schema.server.createTime);

    const sql = query.toSQL();
    const subscribers = new Set<(results: typeof live.initialResults) => void>();

    const live = await driver.live.query<Awaited<ReturnType<(typeof query)["execute"]>>[number]>({
      query: sql.sql,
      params: sql.params,
      callback: (results) => {
        for (const subscriber of subscribers) {
          subscriber(results);
        }
      },
    });

    logger.debug("Live query started");

    return {
      subscribe: (subscriber: (results: typeof live.initialResults) => void) => {
        subscribers.add(subscriber);
        return () => {
          subscribers.delete(subscriber);
        };
      },
      refresh: live.refresh,
      initialResults: live.initialResults,
    };
  }

  /**
   * Retrieves the short ID for a given server ID.
   * @param id The full ID of the server.
   * @returns The numeric short ID.
   * @throws An error if the short ID for the given server ID is not found.
   */
  getShortId(id: string) {
    const shortId = this.state.shortIds.get(id);

    if (shortId === undefined) {
      throw new Error(`Short ID for server with ID "${id}" not found.`);
    }

    return shortId;
  }

  /**
   * Retrieves the full server ID from a given short ID.
   * @param shortId The numeric short ID of the server.
   * @returns The full server ID, or undefined if not found.
   */
  getIdFromShortId(shortId: number) {
    for (const [id, sId] of this.state.shortIds.entries()) {
      if (sId === shortId) {
        return id;
      }
    }
  }
}

export namespace MCPServersManager {
  /**
   * Options for creating a new MCP server.
   */
  export type CreateServerOptions = Pick<Server, "label" | "config" | "endpoint" | "transport" | "approvalPolicy"> & {
    /**
     * The project ID to associate with the server.
     */
    projectId?: string;
    /**
     * The description of the server.
     */
    description?: string;
    /**
     * Whether the server should be active.
     */
    active?: boolean;
  };

  /**
   * Options for updating a MCP server.
   */
  export type UpdateServerOptions = Omit<CreateServerOptions, "projectId" | "active" | "transport"> & {
    /**
     * The ID of the server to update.
     */
    id: string;
  };

  /**
   * Options for deleting a MCP server.
   */
  export type DeleteServerOptions = {
    /**
     * The ID of the server to delete.
     */
    id: string;
  };

  /**
   * Options for listing MCP servers.
   */
  export type ListServersOptions = {
    /**
     * The ID of the project to list servers for
     */
    projectId?: string;
    /**
     * Whether to include servers that are not associated with a project
     */
    includeGlobal?: boolean;
  };

  /**
   * Options for activating a MCP server.
   */
  export type ActivateServerOptions = {
    /**
     * The ID of the server to activate.
     */
    id: string;
  };

  /**
   * Options for deactivating a MCP server.
   */
  export type DeactivateServerOptions = {
    /**
     * The ID of the server to deactivate.
     */
    id: string;
  };

  /**
   * Defines the persisted state for the MCPServersManager.
   */
  export type State = {
    /**
     * A map from the full server ID to a shorter, unique numeric ID.
     */
    shortIds: Map<string, number>;
    /**
     * The next available short ID to be assigned.
     */
    nextShortId: number;
  };
}
