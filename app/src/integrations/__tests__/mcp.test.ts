import { afterEach, describe, expect, it, vi } from 'vitest';
import { mcpConnectors, parseMcpConfig } from '../mcp';

const CONFIG = JSON.stringify([{
  id: 'hubspot', name: 'HubSpot', url: 'https://mcp.example.com/rpc', tokenEnv: 'TEST_MCP_TOKEN',
  tools: { search_deals: { risk: 'read' }, create_task: { risk: 'write', roles: ['leadership'] } },
}]);

/** A stand-in for an MCP server: answers initialize, accepts the notification, and answers tools/call. */
function fakeServer(options: { stream?: boolean; failTool?: boolean } = {}) {
  const calls: { method: string; auth: string | null; session: string | null; params?: unknown }[] = [];
  const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body)) as { id?: number; method: string; params?: unknown };
    calls.push({ method: body.method, auth: headers.get('authorization'), session: headers.get('mcp-session-id'), params: body.params });
    if (body.id === undefined) return new Response(null, { status: 202 });
    const result = body.method === 'initialize' ? { protocolVersion: '2025-03-26' }
      : { content: [{ type: 'text', text: options.failTool ? 'Task refused' : 'Task created' }], isError: options.failTool };
    const payload = { jsonrpc: '2.0', id: body.id, result };
    return options.stream
      ? new Response(`event: message\ndata: ${JSON.stringify(payload)}\n\n`, { headers: { 'content-type': 'text/event-stream', 'mcp-session-id': 's1' } })
      : new Response(JSON.stringify(payload), { headers: { 'content-type': 'application/json', 'mcp-session-id': 's1' } });
  });
  return { calls, fetchMock: fetchMock as unknown as typeof fetch };
}

afterEach(() => { delete process.env.TEST_MCP_TOKEN; });

describe('MCP connectors', () => {
  it('no setting, no connector; a malformed setting is an error, not silence', () => {
    expect(parseMcpConfig(undefined)).toEqual([]);
    expect(mcpConnectors('', fakeServer().fetchMock)).toEqual([]);
    expect(() => parseMcpConfig('[{"id":"X Y"}]')).toThrow();
    expect(() => parseMcpConfig('not json')).toThrow();
  });

  it('offers only the tools listed, each declared read or write, with default roles for managers and Leadership', () => {
    const [hubspot] = mcpConnectors(CONFIG, fakeServer().fetchMock);
    expect(hubspot).toMatchObject({ id: 'hubspot', mode: 'live' });
    expect(hubspot.tools.map((t) => [t.name, t.risk, t.roles])).toEqual([
      ['search_deals', 'read', ['staffing_manager', 'leadership']],
      ['create_task', 'write', ['leadership']],
    ]);
  });

  it('calls a tool with the handshake, the bearer token and the session, and reports the answer', async () => {
    process.env.TEST_MCP_TOKEN = 'secret-token';
    const server = fakeServer();
    const [hubspot] = mcpConnectors(CONFIG, server.fetchMock);
    const result = await hubspot.tools[1].run({ title: 'Call the client' }, { actor: 'lead1', today: '2027-01-11' });
    expect(result.summary).toBe('Task created');
    expect(server.calls.map((c) => c.method)).toEqual(['initialize', 'notifications/initialized', 'tools/call']);
    expect(server.calls.every((c) => c.auth === 'Bearer secret-token')).toBe(true);
    expect(server.calls[2].session).toBe('s1');
    expect(server.calls[2].params).toEqual({ name: 'create_task', arguments: { title: 'Call the client' } });
  });

  it('reads an answer sent as a stream', async () => {
    process.env.TEST_MCP_TOKEN = 'x';
    const [hubspot] = mcpConnectors(CONFIG, fakeServer({ stream: true }).fetchMock);
    expect((await hubspot.tools[0].run({}, { actor: 'a', today: '2027-01-11' })).summary).toBe('Task created');
  });

  it('a missing token or a tool error stops the action with a readable reason', async () => {
    const [noToken] = mcpConnectors(CONFIG, fakeServer().fetchMock);
    await expect(noToken.tools[0].run({}, { actor: 'a', today: 'd' })).rejects.toThrow(/TEST_MCP_TOKEN is missing/);
    process.env.TEST_MCP_TOKEN = 'x';
    const [failing] = mcpConnectors(CONFIG, fakeServer({ failTool: true }).fetchMock);
    await expect(failing.tools[1].run({}, { actor: 'a', today: 'd' })).rejects.toThrow(/Task refused/);
  });
});
