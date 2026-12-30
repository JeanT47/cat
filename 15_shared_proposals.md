# 15 - Staffing proposals: apply from the chat, or validate together

The assistant can prepare a staffing plan. Since decision 38 the plan comes back as a **card** under its answer, with buttons. Nothing changes before a person clicks. Decision 38 in the README.

## 1. What a manager can do with a card

| Button | What happens |
|---|---|
| **Apply** | Opens a confirmation that lists what will go out (Slack message to each person, email to the account lead). **Confirm and apply** assigns the people, sends the information if the box is ticked, and logs everything. |
| **Share for validation** | The manager picks colleagues. Each gets a Slack message (simulated) with the link. Everybody must approve before the creator can apply. |
| **Cancel** | Closes the proposal. |

Colleagues answer on the **Validations** page (menu): **Approve**, or **Refuse** with a reason, and anyone involved can comment.

```
draft --share--> shared --everybody approves--> approved --apply--> applied
                    |--one refusal--> rejected --share again / cancel
draft or approved --apply--> applied
```

## 2. Rules (decided with Jean)

1. **Who can be invited:** staffing managers, Leadership, and the account lead of that deal. Never the creator, never another account lead.
2. **Approval:** all invited people must approve. One refusal stops it; the creator reads the reason and may share again.
3. **Who applies:** the creator only, and only with a role that may change staffing. Before anything changes, every line is checked again (deal signed, role still empty, person still free, manager's own location). If one line fails, nothing is applied and the message names the reason.
4. **What each person sees:** a card shows only what that role may see. A person the viewer may not see appears as "A consultant". Costs are never in a proposal.
5. **Information that goes out** (when the box is ticked): one Slack direct message per person (simulated, stays in the app's Slack feed) and one email to the account lead (to the test inbox when real sending is configured, otherwise simulated). The confirmation shows this before the click.
6. The assistant never applies and never says it did: its tool only prepares the plan and the proposal.

## 3. Where it lives

| Piece | File |
|---|---|
| Rules (pure, tested) | `domain/proposals.ts` |
| Steps and the card | `services/proposals.ts` (`cardOf`, `share`, `decide`, `comment`, `cancel`, `apply`) |
| Line checks (shared with the plan page) | `services/plans.ts` (`checkPlanLine`) |
| Tables | `proposals`, `proposal_reviews`, `proposal_comments` (created on start, existing data untouched) |
| Chat | tool `prepare_staffing_plan` creates the proposal; `/api/chat` returns `proposals` (cards) with the answer |
| API | `POST /api/proposals` with `action` = `share`, `approve`, `reject`, `comment`, `cancel`, `apply` |
| Pages | `/validations` (waiting for you, others), `/validations/[id]` |
| UI | `components/ProposalCard.tsx`, used in the chat and on the pages |

## 4. Tested

Domain rules (invitations, statuses, who can do what), and on a real database: apply at once, share then approve then apply, refusal then share again, forbidden invitees, nothing changes when one line failed, rights filtering. Browser run with the real model: chat answer, card, share, a colleague refuses without a reason (blocked) then approves, the creator applies.

## 5. Not built yet

- Applying a request to another location (today the manager's own location only; other locations still go through staffing requests).
- Reminders when a validation waits for days.
- Real Slack direct messages (still simulated).
- A card for the other tools of the chat (CRM note, calendar event): they stay on the Alerts page for now.
