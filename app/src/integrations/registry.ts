/** All connectors Cat's-Eye can use: the four built in (simulated) and those declared in `MCP_SERVERS`. */
import { calendar } from './calendar';
import { crm } from './crm';
import { email } from './email';
import { mcpConnectors } from './mcp';
import { slack } from './slack';
import type { Connector, ConnectorTool } from './types';

/** Built-in connectors first, then the declared MCP servers (a declared id never replaces a built-in one). */
export function allConnectors(): Connector[] {
  const builtIn = [slack, email, crm, calendar];
  const taken = new Set(builtIn.map((c) => c.id));
  return [...builtIn, ...mcpConnectors().filter((c) => !taken.has(c.id))];
}

/** One tool by connector and name, or undefined. */
export function findTool(connectorId: string, tool: string): { connector: Connector; tool: ConnectorTool } | undefined {
  const connector = allConnectors().find((c) => c.id === connectorId);
  const found = connector?.tools.find((t) => t.name === tool);
  return connector && found ? { connector, tool: found } : undefined;
}
