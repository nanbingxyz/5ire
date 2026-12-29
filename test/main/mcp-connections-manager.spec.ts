import { randomUUID } from "node:crypto";
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, jest, test } from "@jest/globals";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

jest.mock("electron", () => ({ app: { getVersion: () => "0.0.0-test", getPath: () => "/tmp" } }));
jest.mock("@/main/services/logger", () => {
  const scoped = (): unknown => ({
    scope: scoped,
    info: () => {},
    debug: () => {},
    warning: () => {},
    error: () => {},
    capture: () => {},
  });
  return { Logger: class {}, __scoped: scoped };
});
jest.mock("@/main/database", () => ({
  Database: Object.assign(class {}, { utils: { aliasedColumns: (columns: unknown) => columns } }),
}));
jest.mock("@/main/services/mcp-servers-manager", () => ({ MCPServersManager: class {} }));
jest.mock("@/main/services/mcp-content-converter", () => ({ MCPContentConverter: class {} }));

import { Database } from "@/main/database";
import { Container } from "@/main/internal/container";
import { Logger } from "@/main/services/logger";
import { MCPConnectionsManager } from "@/main/services/mcp-connections-manager";
import { MCPContentConverter } from "@/main/services/mcp-content-converter";
import { MCPServersManager } from "@/main/services/mcp-servers-manager";
import { MCPToolsManager } from "@/main/services/mcp-tools-manager";

/**
 * A Streamable HTTP MCP server that can "restart": `forgetSessions()` drops every
 * session, so requests with an old `Mcp-Session-Id` get HTTP 404, as after a real
 * server restart or redeploy.
 */
async function startServer() {
  const transports = new Map<string, StreamableHTTPServerTransport>();
  let initializeCount = 0;

  const http: HttpServer = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : undefined;
    const sessionId = req.headers["mcp-session-id"] as string | undefined;

    if (sessionId) {
      const transport = transports.get(sessionId);
      if (!transport) {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Session not found" } }));
        return;
      }
      await transport.handleRequest(req, res, body);
      return;
    }

    initializeCount++;
    const server = new McpServer({ name: "restartable", version: "1.0.0" });
    server.tool("echo", { text: z.string() }, async ({ text }) => ({ content: [{ type: "text", text }] }));
    server.tool("quote", { includeText: z.boolean() }, async ({ includeText }) => ({
      content: includeText ? [{ type: "text", text: "ACME costs 12.50" }] : [],
      structuredContent: { symbol: "ACME", price: 12.5 },
    }));
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      enableJsonResponse: true,
      onsessioninitialized: (id) => {
        transports.set(id, transport);
      },
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  });

  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  const { port } = http.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/mcp`,
    initializeCount: () => initializeCount,
    forgetSessions: () => transports.clear(),
    close: () =>
      new Promise<void>((resolve) => {
        http.closeAllConnections();
        http.close(() => resolve());
      }),
  };
}

function setup(endpoint: string) {
  const row = { id: "srv-1", transport: "http", projectId: null, config: {}, endpoint, __op__: "INSERT" };
  const query: Record<string, unknown> = { toSQL: () => ({ sql: "", params: [] }) };
  for (const method of ["from", "where", "orderBy"]) query[method] = () => query;
  const fakeDatabase = {
    schema: { server: {} },
    client: { select: () => query },
    driver: { live: { changes: async () => ({ initialChanges: [row], subscribe: () => {} }) } },
  };

  const scoped = (jest.requireMock("@/main/services/logger") as { __scoped: () => unknown }).__scoped;
  Container.singleton(Logger, scoped as never);
  Container.singleton(Database, () => fakeDatabase as never);
  Container.singleton(MCPServersManager, () => ({ getShortId: () => 1 }) as never);
  Container.singleton(MCPContentConverter, () => ({}) as never);
  Container.singleton(MCPConnectionsManager, () => new MCPConnectionsManager());
  Container.singleton(MCPToolsManager, () => new MCPToolsManager());

  return {
    connections: Container.inject(MCPConnectionsManager),
    tools: Container.inject(MCPToolsManager),
  };
}

async function waitFor(check: () => boolean, timeoutMs = 5000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe("MCPConnectionsManager", () => {
  let server: Awaited<ReturnType<typeof startServer>> | undefined;
  let connections: MCPConnectionsManager | undefined;

  afterEach(async () => {
    for (const connection of connections?.state.connections.values() ?? []) {
      if (connection.status === "connected") await connection.client.close();
    }
    await server?.close();
    server = undefined;
    connections = undefined;
  });

  test("provides text for structured-only tool results without duplicating server content", async () => {
    server = await startServer();
    const managers = setup(server.url);
    connections = managers.connections;
    await connections.init();
    await waitFor(() => connections?.state.connections.get("srv-1")?.status === "connected");

    const call = (includeText: boolean) =>
      managers.tools.legacyCall({ client: "t_01", name: "quote", arguments: { includeText } });
    const quote = { symbol: "ACME", price: 12.5 };
    expect(await call(false)).toMatchObject({
      isError: false,
      structuredContent: quote,
      content: [{ type: "text", text: JSON.stringify(quote) }],
    });
    expect(await call(true)).toMatchObject({
      isError: false,
      structuredContent: quote,
      content: [{ type: "text", text: "ACME costs 12.50" }],
    });
  });

  test("starts a new session when a Streamable HTTP server forgets the old one (HTTP 404)", async () => {
    server = await startServer();
    const managers = setup(server.url);
    connections = managers.connections;
    const call = () => managers.tools.legacyCall({ client: "t_01", name: "echo", arguments: { text: "hi" } });
    const connected = () => connections?.state.connections.get("srv-1")?.status === "connected";

    await connections.init();
    await waitFor(connected);
    expect(await call()).toMatchObject({ isError: false, content: [{ type: "text", text: "hi" }] });

    // Server restart: the old Mcp-Session-Id is now unknown and gets HTTP 404.
    server.forgetSessions();
    expect((await call()).isError).toBe(true);

    // The client must start a new session after the 404, so the next call works again.
    await waitFor(() => server?.initializeCount() === 2 && connected(), 2000).catch(() => {});
    expect(await call()).toMatchObject({ isError: false, content: [{ type: "text", text: "hi" }] });
    expect(server.initializeCount()).toBe(2);
  }, 15000);

  test("does not reconnect again right away when the new session is forgotten too", async () => {
    server = await startServer();
    const managers = setup(server.url);
    connections = managers.connections;
    const call = () => managers.tools.legacyCall({ client: "t_01", name: "echo", arguments: { text: "hi" } });
    const connected = () => connections?.state.connections.get("srv-1")?.status === "connected";

    await connections.init();
    await waitFor(connected);
    server.forgetSessions();
    await call();
    await waitFor(() => server?.initializeCount() === 2 && connected());

    // A server that forgets every session (no sticky sessions behind a load balancer) must not cause a loop.
    server.forgetSessions();
    expect((await call()).isError).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(server.initializeCount()).toBe(2);
  }, 15000);
});
