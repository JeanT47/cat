# 13. Actions and connectors: the AI acts, a person approves

Decision 36 (2026-12-23). Goal: an alert does not only inform, it proposes the actions that deal with it, in the tools people already use (Slack, CRM, calendar, email), and a person approves each one.

## 1. How it works

```
alert  →  proposed actions  →  a person approves (or edits, or rejects)  →  a connector tool runs  →  the result comes back in the alert
```

- **Proposals** come from `domain/alerts/playbook.ts`: for each alert type, the tools worth using, with their arguments. Pure data, nothing runs there.
- **Approval** is `decideAction` in `services/alert-actions.ts`. The browser only sends *which proposal* and *the one edited field*. The server recomputes the proposals of the alert for that user and runs the one named, so nobody can ask for a tool the alert did not propose. The arguments are checked by the tool's schema (zod) before anything runs.
- **Rights:** the user must be able to see the alert, and their role must be allowed on the tool.
- **Log:** every decision (running, done, failed, rejected) is in `action_log`, with who, when (app calendar), the arguments and the result, and in the audit trail. A "running" mark blocks a second click on the same action.
- **Nothing runs without a click**, even small actions. This is a decision (Jean, 2026-12-23), not a limit of the code.

| Alert | Proposed actions |
|---|---|
| Low margin | Slack question to the account lead (the alert then waits for the answer), CRM note |
| Contract ending | Slack question, 30-minute event the next working day, CRM note |
| Roll-off | Slack question |
| Unfilled role | Slack question |

## 2. Connectors

A connector (`integrations/types.ts`) has an id, a mode (`simulated` or `live`) and a list of tools. A tool is `read` (looks something up) or `write` (changes something outside Cat's-Eye), has the roles that may approve it, and a schema for its arguments.

| Connector | Tools | Mode today |
|---|---|---|
| Slack | `send_dm` (write) | Simulated: shown in the Slack page. A webhook cannot post direct messages |
| Email | `draft_email` (write) | Draft in the Outbox. A real send stays confirmed there |
| CRM / ERP | `get_deal` (read), `add_note` (write) | Simulated: the note is kept in the action log |
| Calendar | `create_event` (write) | Simulated: recorded in the action log |
| Any MCP server | those listed in `MCP_SERVERS` | Live, once declared |

**Going live after the demo, without changing the rest:** declare the server in `MCP_SERVERS` (see `.env.example`): its url, the name of the variable that holds its token, and the allowlist of tools with `read` or `write` and the roles. Only listed tools are offered. `integrations/mcp.ts` speaks MCP over HTTP (handshake, then `tools/call`; plain JSON or a one-event stream). Servers that only speak stdio are not supported.

**What is not verified:** the MCP adapter is tested with a stand-in server that answers like one (5 tests), never against a real server. A real CRM will also need a small mapping from the playbook's arguments (`dealId`, `note`) to the CRM tool's own arguments.

## 3. What is left

1. **The agent that proposes** (step 3): an alert starts an agent that looks things up with `read` tools and proposes `write` actions, within the viewer's rights, with a maximum number of steps. It will need a real model and a small set of test cases to measure the quality of what it proposes.
2. **Skills with a life cycle and moderation** (step 4): draft, proposed, approved, active, retired; who may approve depends on the reach (personal, team, company, or any write through a connector: Leadership).
3. **Learning from decisions**: the action log is the raw material. Rules that propose to change themselves, and skills learnt from repeated sequences, come after the demo; Leadership validates every change.
4. **Reading real answers**: a Slack app with a bot token and an events endpoint, so `recordReply` is called by Slack and not by a person.
5. **Limits to set before real use:** a quota per user and per day on actions, and a kill switch per connector.
