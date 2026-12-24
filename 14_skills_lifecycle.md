# 14 - Skills: life cycle and moderation

A **skill** is a ready-made job for the assistant: instructions in words, the tools it may use, and who may run it. This document says who can do what with a skill, and how it is checked before others can use it. Decision 37 in the README.

## 1. Life of a skill

```
draft -> proposed (waiting for review) -> active -> retired
```

| Status | Meaning |
|---|---|
| Draft | Saved by its owner, runs for nobody yet |
| Waiting for review | A shared skill sent to a reviewer |
| Active | Can be run (see section 2) |
| Retired | Switched off; the owner may send it again |

Built-in skills are written by the seed as active, owned by `system`. Nobody can edit them; only Leadership can switch them off.

## 2. Personal or shared

| | Personal | Shared |
|---|---|---|
| Who runs it | Its owner only | The roles ticked in the form |
| Review | None: **Activate** puts it live | A reviewer must approve it first |
| After an edit | Stays active | Goes back to draft (what was approved is what runs) |

## 3. Who reviews

- A skill that **Leadership** may run: approved by **Leadership**.
- Any other shared skill: approved by a **staffing manager** or Leadership.
- Nobody approves their own skill, except Leadership (nobody is above).
- A rejection needs a written reason; the skill goes back to draft with that reason in its history.
- The reviewer sees the full instructions, the tools, the audience and **warnings** (section 4) before choosing.

## 4. Screening (a help for the reviewer, never a block)

`screenInstructions` flags wording that deserves a second look: asking to ignore earlier instructions or reveal hidden ones, mentions of keys or passwords, skipping a confirmation, web or email addresses, sending data outside, and "all employees / every salary". A warning does not stop anything; a person decides.

## 5. Limits that never change

- A skill never gives more than its owner has: the tools must be tools of the owner's role (checked on save).
- A skill always runs with the rights of the **person who runs it**: the data filters, the role checks and the "nothing runs without a click" rule of doc 13 still apply.
- The assistant refuses a skill that is not active or not open to the person (`llm/assistant.ts`).
- Anyone allowed (owner, Leadership, or a reviewer of that skill) can **switch it off** at any time.
- Every step is recorded in the table `skill_reviews` (who, when in the app calendar, action, note) and in the audit log.

## 6. Where it lives

| Piece | File |
|---|---|
| Rules (pure, tested) | `domain/skills.ts` |
| Steps and the cards for the page | `services/skills.ts` |
| Storage | `db/store.ts` (`saveSkill`, `setSkillStatus`, `listSkillReviews`), tables `llm_skills` (+ `scope`) and `skill_reviews` |
| API | `POST /api/skills` with `action` = `save`, `submit`, `approve`, `reject`, `retire` |
| Page | `/skills`: waiting for your review, you can run, your skills (edit, submit, switch off, history), other skills (Leadership), create form |

An existing database gets the `scope` column and the `skill_reviews` table when the app opens it; old `published` skills read as `active`.

## 7. Not built yet (after the demo)

- Skills learnt from repeated sequences of actions (proposed as drafts, never active on their own).
- A usage count per skill and a "stale skill" reminder.
