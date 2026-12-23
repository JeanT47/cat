/**
 * What every connector looks like, whatever tool is behind it (Slack, a CRM, a calendar, an MCP server).
 * A connector offers tools. A tool is either a `read` (looks something up, changes nothing) or a `write`
 * (changes something outside Cat's-Eye). Writes only run after a person approved them: see `services/alert-actions.ts`.
 */
import type { ZodType } from 'zod';
import type { Role } from '@/domain/types';

export interface ToolContext {
  /** The person who approved the action. */
  actor: string;
  /** The app's own "today" (the demo has a fixed one). */
  today: string;
}

export interface ToolResult {
  /** One sentence for the person: what happened. */
  summary: string;
  data?: unknown;
}

export interface ConnectorTool {
  /** Name inside its connector, for instance `send_dm`. */
  name: string;
  title: string;
  risk: 'read' | 'write';
  /** Roles allowed to approve this tool. */
  roles: Role[];
  /** Checks the arguments before anything runs. */
  schema: ZodType<Record<string, unknown>>;
  run(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult>;
}

/**
 * - simulated: nothing leaves the app; the effect is shown in Cat's-Eye only
 * - live: talks to the real tool
 */
export type ConnectorMode = 'simulated' | 'live';

export interface Connector {
  id: string;
  name: string;
  mode: ConnectorMode;
  /** Why it is in this mode, and what is needed to go live. */
  note: string;
  tools: ConnectorTool[];
}
