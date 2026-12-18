# teamwire

**English** · [한국어](README.ko.md) · [日本語](README.ja.md) · [繁體中文](README.zh-TW.md)

A **mod** that draws your agent team as a live wiring diagram. When the lead session hands out work, a `Team` pane opens. It shows who is on the team, what each member was given, which model it runs, and where the current flows: out to a member while it works, back to the lead when an answer is waiting.

![teamwire pane](../../docs/images/teamwire.png)

## What it shows

- **Dashboard**: the lead's state as a chip, tiles for TEAM / WORKING / REPLY / NEEDS YOU / DONE / UPTIME, a busy bar, and the lead's **context window** (`38% · 376k / 1M tokens`) with the session cost; green, amber past 60%, red past 85%.
- **ORCHESTRATION**: the lead at the centre of a rounded fan, one branch per member: name, state badge, `kind · agent · model · effort`, its time, tool calls and output tokens, and the task it was handed. The lead's box carries its model, a context gauge and its effort.
- **Layout**: members in order of urgency, so NEEDS YOU comes first, then WORKING, REPLY and IDLE. Finished members fold into one line at the end of the trunk (`╰─┄┄ ✓ api-check · × lint · + 6 more · c clears`); each name there still opens FOCUS. A finished member leaves the roster after 10 minutes, and the lead's background work after 2. The task row of a working agent shows what it is doing now (`now: …`, the engine's own progress summary). After five minutes with no tool call, model request or new progress, the row reads `quiet 6m` in coral. Clocks and spend line up on the right, names get up to 24 cells, and the keys `1`–`9` follow the rows as drawn. ORCHESTRATION's header counts the team's scheduled prompts (`◷ 2 scheduled`), even when SCHEDULED has no room.
- **Current on the wires**: sparks run lead → member while it works, member → lead while its answer waits to be read, and surge for a few seconds after a message or handoff. An answer left unread for 5 minutes goes **stale** (`REPLY · 7m`) and stops pulling current.
- **Busy names**: a light sweeps over the name of each working member, and over `◆ LEAD` while the lead works.
- **Member to member**: when two members message each other, a rail on the right joins their rows for a few seconds, the arrow on the receiver.
- **FOCUS**: press a member's name (or its number, `1`–`9`) to open its full task, model, clock, spend and its last messages; press again to close. It opens at the bottom of the pane, below COMMS, so the sections above stay where they are; a pressed scheduled prompt opens there too.
- **ACTIVITY**: joins, work started, `finished in 34s · reply ready`, `done`, `failed`, `needs you`, `answer read by lead`, and `team stood down · 4 members · 3m 20s` when the last busy member finishes.
- **COMMS**: the last handoffs and messages, `from → to`, first line and age.
- **Alerts**: while any member needs you, one line on the notification bar says who (`▲ reviewer needs you`), and a desktop notification goes through your notification channel. No other toast pushes that line away. It counts only a tool call a person must answer that has stood a second and a half, so an auto-mode classifier's quick verdicts raise nothing. A toast says when an answer is ready (not while the pane is on screen, nor for the member the lead is waiting on), when one fails, and when the team stands down. The stand-down counts the members that worked in that burst and stays quiet after one agent the lead waited on.
- **Status line**: with the pane closed or not drawn, and while a member works or an answer waits, one line under the prompt keeps the team in sight: `◆ team 2 working · 1 reply · ctx 38% · /teamwire`.
- **Background work**: the lead's background shells and monitors hang off the lead on their own wire as `background · shell` / `background · monitor`, named by what they are for, with the command as their task, until they end (`DONE`, or `FAILED` on a failed exit). Alone they open no pane and raise no alerts. A Claude member in herdr shows its own background work at the end of its task row (`bg 1 shell, 1 monitor`).
- **Feedback**: tell the lead "send teamwire feedback: …" (or run `/teamwire:feedback`). The agent reads what teamwire saw (the tool `feedback_evidence`: the team, ACTIVITY, the lead's last 20 commands that name herdr and what teamwire read from each) and writes a GitHub issue for [devicki/dev-toolkit](https://github.com/devicki/dev-toolkit/issues?q=label%3Ateamwire-feedback) labelled `teamwire-feedback`. The issue holds only what helps fix teamwire: versions, the symptom, and command shapes with every name, path and task replaced, never which project or company the work was for. It is posted only after you read the draft and say yes; the repository is public.
- **SCHEDULED**: the team's scheduled prompts in one list, soonest first. It holds the lead's own crons, `/loop`s and wakeups, and each herdr member's, as `owner · every 5 minutes · next 14:30 · prompt` (a one-shot reads `once · next 14:45`). Each session's teamwire keeps its own on a board in the plugin's store, which the user's sessions share. The lead matches a member's board by the session id herdr reports for its pane. A prompt that fires shows in ACTIVITY. Members appear here only when they run teamwire too. press a prompt to read it whole in FOCUS.
- **The lead answers its members' approvals**: when a herdr member doing work the lead handed it stops on a permission question, teamwire reads the question off its screen and puts it to the lead once, beside the task it was given. The lead reviews it against that task and answers with the tool `answer_member`: `approve` presses the option that allows it this one time, never "don't ask again", and `deny` presses no. The question is read again first, and nothing is pressed if none is shown. Each answer is written to ACTIVITY (`approved by lead: …`). The call sits behind the lead's own permission check: a lead in bypass answers at once, and any other lead asks the person first. Each notice is a message to the lead, so it costs one of the lead's turns. `TEAMWIRE_LEAD_APPROVES=0` keeps approvals to the person. The tool `team_status` lets the lead read its team whenever it likes: states, modes, tasks, what each member does now or waits on, and the schedule.
- **Permission mode**: each herdr member's info row ends with the mode it runs in, one word whatever its CLI calls it. Every skip-all mode reads `bypass`, in coral: Claude `--dangerously-skip-permissions`, Codex `--dangerously-bypass-approvals-and-sandbox` or `--yolo`, Grok `--always-approve`, Devin and Gemini bypass or yolo. The others read `accept edits`, `plan`, `auto` or `default`. It comes from the agent's launch flags (herdr's `pane process-info`; only the agent's own process is read, once, and only the mode is kept), or, with no flag, from the CLI's own config (grok's `[ui] permission_mode` or `yolo`, Codex's `approval_policy` and `sandbox_mode`), and for Claude Code and Devin from their footer as it changes. The lead's own mode sits in its chip: `◆ LEAD · IDLE · BYPASS`.
- **States**: `WORKING`, `REPLY READY` (finished, not read yet), `NEEDS YOU` (an approval or a question is open, including a subagent's tool call waiting on your approval), `IDLE`, `DONE`, `FAILED`.

Each kind of member hangs on its own wire:

| Kind | Idle | Live |
|---|---|---|
| subagent | `┄┄┄` | `┅┅┅` |
| teammate (agent teams) | `═══` dim | `═══` lit |
| herdr (codex, grok, …) | `───` | `━━━` |
| session (another Claude session) | `┈┈┈` | `┉┉┉` |
| background (the lead's shell, monitor) | `╌╌╌` | `╍╍╍` |

## Where the data comes from

| Member | Source | Needs |
|---|---|---|
| Subagents, teammates | `agent.spawn`, `$.agent.list()`, `session.send` / `session.receive`; model and effort from each model request (`turn.step`); approvals from `tool.check`; tool calls and tokens from `tool.call` / `turn.complete` | nothing |
| The lead | `session.measure` (context window, cost), `turn.start` / `turn.complete` | nothing |
| The lead's background work | its Bash calls run in the background (or sent there with Ctrl+B) and its Monitor calls; each ends with its notification, `TaskStop`, or when it leaves the list of running work a turn ends with (`classic.Stop`) | nothing |
| Other Claude sessions | the lead's SendMessage (`session.send`); state from each session's status file (`~/.claude/sessions/*.json`, read only) every 2 s: busy, waiting on an approval or a question, idle, ended | nothing |
| CLI agents in herdr panes | the lead's `herdr agent prompt / send-keys / read / wait` commands, or dstack's `delegate.py run / wait / close`; state from `herdr agent list` every 2 s; model read once from the agent's footer, and a Claude member's background work from the same footer every 10 s. A grok's own subagents hang under that grok, read from grok's session files (`~/.grok/sessions/…/subagents/*/meta.json`), found by the session id herdr's grok integration reports | [herdr](https://herdr.dev) |

Without herdr, everything but the external CLI agents works.

## Install

```
/plugin marketplace add devicki/dev-toolkit
/plugin install teamwire@dev-toolkit
```

The pane opens by itself on the first handoff. Close it and it stays closed for the session; `/teamwire` opens it again.

## Good to know

- **No tokens.** Hooks run inside Claude Code; nothing is added to the prompt or the conversation. The cost is local: one `herdr agent list` every 2 s while herdr members exist, a footer read per Claude member every 10 s, and redraws (~7 per second) while current flows or anyone works.
- Press keys (`c`, `l`, `1`–`9`) reach the pane once it holds the focus: click it, or ctrl+x tab. `c` clears every member not still working or waiting on you, unread answers included.
- The pane opens unasked only on a terminal 144 columns or wider (110 once you have opened it).
- A short pane keeps the dashboard and the diagram and drops COMMS, then ACTIVITY, then FOCUS; a line beside the keys names what it left out (`+ ACTIVITY 6 · COMMS 3 hidden`). A taller pane shows them. Long text is cut with `…` at the pane's edge; FOCUS shows a member's full task.
- A mod runs inside Claude Code with your user permissions. It has no sandbox. teamwire runs the `herdr` command and nothing else, and writes only its own board of scheduled prompts to the plugin's store; it presses keys in a member's pane only when the lead answers that member with `answer_member`; it reads only other sessions' status files, the brief files of dstack delegations, and grok's subagent records.
- Under an organization-managed Claude Code, plugins you install yourself may not receive these events.
- Known limits: a herdr call that takes its pane from a variable (a shell helper or loop) finds its members by the pane ids the command spells out, and calls inside a sourced script are not detected; the CLI model is read from footers as they look today; another session's state comes from Claude Code's internal status file, so a change to that file would leave such members at their last state; messages between two members flash both wires instead of drawing a wire of their own.

## Development

```bash
claude plugin validate plugins/teamwire
claude plugin test plugins/teamwire
claude --plugin-dir plugins/teamwire   # run with only this plugin loaded
```

Inspired by [swarm](https://github.com/OneWave-AI/claude-code-mods) (MIT), which maps subagents and agent teams as a tree.
