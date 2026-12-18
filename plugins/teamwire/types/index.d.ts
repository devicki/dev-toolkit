/** Where a member's work stands, as the lead sees it. `reply`: finished, the lead has not picked the answer up yet. */
export type MemberState = 'working' | 'reply' | 'blocked' | 'idle' | 'done' | 'failed'

/** Which way current runs on a wire: `out` lead → member, `in` member → lead. */
export type Dir = 'out' | 'in'

export type Member = {
  /** agentId for Claude agents, `herdr:<target>` for herdr panes, `peer:<to>` for other sessions, `grok:<subagent id>` for a grok member's own subagents, `job:<task id>` for the lead's background work. */
  id: string
  name: string
  /** `job`: a shell or monitor the lead runs in the background. */
  kind: 'subagent' | 'teammate' | 'herdr' | 'peer' | 'job'
  /** Agent type (`Explore`) or CLI kind (`grok`, `codex`). */
  engine: string
  /** One line: what the lead handed it. */
  role: string
  /** The model it reasons with, as short as it is shown (`haiku 5.5`, `Grok 4.7 (xhigh)`); unknown until seen. */
  model?: string
  /** How hard it thinks (`low` … `max`), from its own model requests; Claude agents only. */
  effort?: string
  state: MemberState
  /** A short-lived surge on the wire after a message or a handoff. */
  burst?: { dir: Dir; until: number }
  /** When its current piece of work began, for the durations ACTIVITY reports. */
  since?: number
  /** When it entered its current state: a reply left this long goes stale. */
  stateAt?: number
  /** How long its last piece of work took. */
  took?: number
  /** Claude agents: tool calls made and output tokens spent. */
  tools?: number
  outTokens?: number
  /** peer: the status file (`<pid>.json` under the Claude config dir's `sessions/`) it was found in. */
  session?: string
  /** herdr: the pane it lives in, once resolved. */
  pane?: string
  /** herdr: the session id herdr's integration reports for the agent in that pane (a Claude session's own id). */
  sid?: string
  /** A Claude agent's latest progress, as the engine sums it up (`$.agent.list()` label), when it says more than its task. */
  now?: string
  /** When it last showed a sign of life (a tool call, a model request, new progress): a long silence reads `quiet`. */
  lastAt?: number
  /** herdr: the permission question it waits on, as its screen shows it, while it is blocked. */
  ask?: string
  /** herdr: the permission mode it runs in, one word (`bypass` for any CLI's skip-every-check mode), from its launch flags or footer. */
  mode?: string
  /** herdr: when the lead last prompted it; idle reports just after are stale. */
  sentAt?: number
  /** herdr: it holds work this lead handed it. A pane busy with someone else's work leaves the member as it was. */
  owed?: boolean
  /** The Agent call behind a Claude agent, to match its return. */
  toolUseId?: string
  /** The member that spawned it (a grok member's own subagent): drawn under that member, not off the lead. */
  parent?: string
  /** A Claude agent the engine ran in the background: its Agent call returns at once. */
  bg?: boolean
  /** A workflow script's agent: never in `$.agent.list()`, so it ends at its own turn's end. */
  wf?: boolean
  /** herdr claude: the background work its own footer counts (`1 shell, 1 monitor · 2 agents`). */
  jobs?: string
  addedAt: number
}

export type Msg = { at: number; from: string; to: string; text: string }

/** A message between two members, drawn as a rail beside them while it is fresh. */
export type Link = { from: string; to: string; until: number }

export type BeatKind = 'join' | 'work' | 'reply' | 'done' | 'fail' | 'block' | 'read' | 'idle'

/** One line of ACTIVITY: a member joined or changed state. `who` is a member id. */
export type Beat = { at: number; who: string; kind: BeatKind; text: string }

/** A Bash command of the lead's that names herdr or delegate.py, and what teamwire read from it: a feedback report's evidence. */
export type Cmd = { at: number; cmd: string; read: string }

/** A prompt a session scheduled to run later: a cron (CronCreate, a /loop with an interval) or a one-shot (a wakeup, a dynamic /loop). */
export type Sched = {
  id: string
  recurring: boolean
  prompt: string
  /** A repeating one: as the engine phrased it when it was made (`every 5 minutes`), else its cron expression. */
  when?: string
  /** Its next run, epoch ms, when known. */
  fireAt?: number
}

/** One session's scheduled prompts, which its teamwire keeps in the plugin's store (one file the user's sessions share) for a lead to read. */
export type Board = { session: string; pane?: string; at: number; crons: Sched[] }

/** A line of SCHEDULED: whose prompt it is (the lead, or a member's id) and the prompt. */
export type Plan = Sched & { who: string }

export type Lead = {
  busy: boolean
  model: string
  effort?: string
  /** The lead's context window as the status line counts it, and the session's cost so far. */
  ctx?: { percent: number; tokens: number; window: number }
  usd?: number
  /** The member the lead is blocked on: a foreground agent, or a herdr wait. */
  waitingOn?: string
  /** The lead's own permission mode, one word, as members' are shown. */
  mode?: string
}

declare module 'claude-code' {
  interface PluginState {
    teamwire: { members: Member[]; msgs: Msg[]; beats: Beat[]; lead: Lead; tick: number; selected: string; link: Link | null; cmds: Cmd[]; plans: Plan[] }
  }
}
