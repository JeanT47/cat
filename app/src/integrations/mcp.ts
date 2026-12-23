/**
 * Connectors for real tools through MCP (Model Context Protocol) over HTTP. Nothing here runs unless `MCP_SERVERS` is set.
 *
 * `MCP_SERVERS` is a JSON list, one entry per server:
 *   [{ "id": "hubspot", "name": "HubSpot", "url": "https://...", "tokenEnv": "HUBSPOT_MCP_TOKEN",
 *      "tools": { "search_deals": { "risk": "read" }, "create_task": { "risk": "write", "roles": ["leadership"] } } }]
 * Only the tools listed are offered (an allowlist); every tool is declared `read` or `write`, and a `write` runs only after a person approved it.
 * The token is read from the environment variable named by `tokenEnv`, never from the list itself.
 *
 * Not checked against a real server yet: tested with a stand-in that answers like one. Servers that only speak stdio are not supported.
 */
import { z } from 'zod';
import type { Role } from '@/domain/types';
import type { Connector, ConnectorTool } from './types';

const ROLES = z.enum(['account_lead', 'staffing_manager', 'leadership']);
const ServerList = z.array(z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), name: z.string(), url: z.string().url(), tokenEnv: z.string().optional(),
  tools: z.record(z.object({ risk: z.enum(['read', 'write']), roles: z.array(ROLES).optional(), title: z.string().optional() })),
}));
export type McpServerConfig = z.infer<typeof ServerList>[number];

/** Roles allowed when a tool does not say: managers and Leadership only. */
const DEFAULT_ROLES: Role[] = ['staffing_manager', 'leadership'];
const TIMEOUT_MS = 15_000;
const PROTOCOL_VERSION = '2025-03-26';

/** Reads `MCP_SERVERS`. A missing value means no server; a malformed one throws, so a typo is not silently ignored. */
export function parseMcpConfig(raw: string | undefined): McpServerConfig[] {
  if (!raw?.trim()) return [];
  return ServerList.parse(JSON.parse(raw));
}

type Fetch = typeof fetch;

/** One JSON-RPC call. The answer may be plain JSON or a one-event stream, as the MCP HTTP transport allows. */
async function rpc(server: McpServerConfig, session: { id?: string }, method: string, params: unknown, id: number | undefined, doFetch: Fetch): Promise<unknown> {
  const token = server.tokenEnv ? process.env[server.tokenEnv] : undefined;
  if (server.tokenEnv && !token) throw new Error(`${server.name}: the setting ${server.tokenEnv} is missing.`);
  const response = await doFetch(server.url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', accept: 'application/json, text/event-stream',
      ...(token ? { authorization: `Bearer ${token}` } : {}), ...(session.id ? { 'mcp-session-id': session.id } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', ...(id === undefined ? {} : { id }), method, params }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${server.name} answered ${response.status}`);
  session.id ??= response.headers.get('mcp-session-id') ?? undefined;
  if (id === undefined) return undefined; // a notification has no answer

  const text = await response.text();
  const body = (response.headers.get('content-type') ?? '').includes('text/event-stream')
    ? text.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)) as Record<string, unknown>).find((m) => m.id === id)
    : (JSON.parse(text) as Record<string, unknown>);
  if (!body) throw new Error(`${server.name} sent no answer`);
  if (body.error) throw new Error(`${server.name}: ${(body.error as { message?: string }).message ?? 'error'}`);
  return body.result;
}

/** Calls one tool: handshake, call, answer as one sentence. */
async function callTool(server: McpServerConfig, tool: string, args: Record<string, unknown>, doFetch: Fetch): Promise<string> {
  const session: { id?: string } = {};
  await rpc(server, session, 'initialize', { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "cats-eye", version: '1.0' } }, 1, doFetch);
  await rpc(server, session, 'notifications/initialized', {}, undefined, doFetch);
  const result = (await rpc(server, session, 'tools/call', { name: tool, arguments: args }, 2, doFetch)) as { content?: { type: string; text?: string }[]; isError?: boolean };
  const said = (result.content ?? []).map((c) => c.text ?? '').join(' ').trim().slice(0, 300) || 'Done';
  if (result.isError) throw new Error(`${server.name}: ${said}`);
  return said;
}

/** One connector per declared server. Their tools take any arguments: the server checks them against its own schema. */
export function mcpConnectors(raw = process.env.MCP_SERVERS, doFetch: Fetch = fetch): Connector[] {
  return parseMcpConfig(raw).map((server): Connector => ({
    id: server.id, name: server.name, mode: 'live',
    note: `MCP server at ${new URL(server.url).host}. Only the tools listed in MCP_SERVERS are offered.`,
    tools: Object.entries(server.tools).map(([name, t]): ConnectorTool => ({
      name, title: t.title ?? name, risk: t.risk, roles: t.roles ?? DEFAULT_ROLES,
      schema: z.record(z.unknown()),
      async run(args) {
        return { summary: await callTool(server, name, args, doFetch) };
      },
    })),
  }));
}
