import type { Beat, Board, Dir, Member, MemberState, Msg, Plan } from '../types'

export const LEAD = 'lead'
export const BURST_MS = 4000
/** An answer nobody has read for this long stops pulling current. */
export const STALE_MS = 5 * 60_000
/** herdr may still report idle right after a prompt lands; trust it only after this. */
const SETTLE_MS = 5000
/** A grok `delegate.py` is still starting is not in herdr's list yet; it gets as long as delegate.py waits for it (90 s) and some. */
const START_MS = 120_000

/** `prompt`/`send` hand over work; `keys` only presses keys (an approval, Enter); `read` takes the answer; `wait` holds the lead; `close` ends the member. */
export type HerdrCall = { verb: 'prompt' | 'send' | 'keys' | 'read' | 'wait' | 'close'; target: string; text?: string; brief?: string; wait: boolean }

const VERBS: Record<string, HerdrCall['verb']> = {
  'agent prompt': 'prompt',
  'agent send-keys': 'keys',
  'pane send-text': 'send',
  'pane send-keys': 'keys',
  'pane run': 'send',
  'agent read': 'read',
  'pane read': 'read',
  'agent wait': 'wait',
  'pane wait-output': 'wait',
}
/** herdr's agent kinds, as a command or an alias of one (`claude-yolo`, `cursor-agent`). */
/** Whether a word names a CLI agent herdr knows, or an alias of one. */
export const isAgentCli = (word: string) => AGENT_CLI.test(word)
const AGENT_CLI = /^(pi|claude|codex|gemini|cursor|devin|agy|cline|omp|mastracode|opencode|copilot|kimi|kiro|droid|amp|grok|hermes|kilo|qodercli|qwen|letta|maki|muse)(-[\w-]+)?$/
const VALUED = new Set(['--source', '--until', '--timeout', '--lines', '--machine', '--session', '--remote'])
const SEP = '\u0000'
/** dstack's `delegate.py` runs herdr from Python, so its own subcommands are the calls; every one names the agent in `--name`. */
const DELEGATE = /(^|\/)delegate\.py$/
const DELEGATE_VERBS: Record<string, HerdrCall['verb']> = { run: 'prompt', wait: 'wait', close: 'close' }
const VAR = /\$\{?([A-Za-z_]\w*)\}?/g

/**
 * `cmd` without its here-document bodies: a brief written with `cat > f <<'EOF'` is text, not commands,
 * and one apostrophe in it would swallow the commands after it into a quote.
 * shortcut: a `<<` inside a quoted string also starts one, dropping lines up to its word; fine for the commands a lead writes.
 */
export function dropHeredocs(cmd: string): string {
  const out: string[] = []
  const ends: string[] = []
  for (const line of cmd.split('\n')) {
    if (ends.length) {
      if (line.replace(/^\t+/, '') === ends[0]) ends.shift()
      continue
    }
    out.push(line)
    for (const m of line.matchAll(/(?<!<)<<-?\s*(['"]?)([A-Za-z_]\w*)\1/g)) ends.push(m[2]!)
  }
  return out.join('\n')
}

/** Shell-ish split: quotes group, `;`, `&`, `|` and newlines end a command; here-document bodies are left out. */
export function words(cmd: string): string[] {
  cmd = dropHeredocs(cmd)
  const out: string[] = []
  let cur = ''
  let has = false
  let q = ''
  const push = () => {
    if (cur || has) out.push(cur)
    cur = ''
    has = false
  }
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]!
    if (q) {
      if (c === q) q = ''
      else if (c === '\\' && q === '"' && i + 1 < cmd.length) cur += cmd[++i]
      else cur += c
    } else if (c === '"' || c === "'") {
      q = c
      has = true
    } else if (c === '\\' && i + 1 < cmd.length) {
      cur += cmd[++i]
    } else if (c === ';' || c === '&' || c === '|' || c === '\n') {
      push()
      out.push(SEP)
    } else if (/\s/.test(c)) push()
    else cur += c
  }
  push()
  return out
}

/**
 * The herdr calls in a Bash command that talk to another agent.
 * shortcut: a target in a variable is resolved only by the pane ids the command spells out (`expandCalls`); a helper sourced from a file or panes built at runtime stay unseen.
 */
export function herdrCalls(cmd: string): HerdrCall[] {
  const w = words(cmd)
  const vars = shellVars(w)
  const calls: HerdrCall[] = []
  for (let i = 0; i < w.length; i++) {
    // The script by its path (even `${CLAUDE_PLUGIN_ROOT}/…`), or a variable the command set to it (`D=…/delegate.py; python3 $D`).
    if (DELEGATE.test(w[i]!) || subst(w[i]!, vars).some(x => DELEGATE.test(x))) calls.push(...delegateCall(w, i + 1, vars))
    if (!/(^|\/)herdr$/.test(w[i]!)) continue
    let j = i + 1
    while (w[j]?.startsWith('--')) j += VALUED.has(w[j]!) ? 2 : 1
    const verb = VERBS[`${w[j]} ${w[j + 1]}`]
    if (!verb) continue
    const pos: string[] = []
    let wait = verb === 'wait'
    for (j += 2; j < w.length && w[j] !== SEP; j++) {
      const t = w[j]!
      if (t === '--wait') wait = true
      else if (VALUED.has(t)) j++
      else if (!t.startsWith('--') && !isRedirect(t)) pos.push(t)
    }
    const text = fill(pos.slice(1).join(' '), vars)
    // Typed into a shell, a command line that starts an agent with its task hands that task over.
    const task = verb === 'send' ? launchPrompt(text) : undefined
    // A message read from a file (`"$(cat brief.md)"`): the file's first line is the role.
    const brief = /^\$\((?:cat|<)\s+([^\s$)]+)\s*\)$/.exec(task ?? text)?.[1]
    if (pos[0]) calls.push({ verb: task ? 'prompt' : verb, target: pos[0], ...(verb === 'prompt' || verb === 'send' ? { text: task ?? text } : {}), ...(brief ? { brief } : {}), wait })
  }
  return calls
}

/**
 * The task in a command line that starts an agent with it (`claude-yolo "Read brief.md and do it"`), else undefined.
 * shortcut: the longest plain argument with a space is the task, so a one-word task is missed and a long flag value could pass for one.
 */
export function launchPrompt(line: string): string | undefined {
  const w = words(line)
  for (let i = 0; i < w.length; i++) {
    if ((i > 0 && w[i - 1] !== SEP) || !AGENT_CLI.test(w[i]!.replace(/^.*\//, ''))) continue
    const args: string[] = []
    for (let j = i + 1; j < w.length && w[j] !== SEP; j++) if (!w[j]!.startsWith('-')) args.push(w[j]!)
    const task = args.sort((a, b) => b.length - a.length)[0]
    if (task?.includes(' ')) return task
  }
}

/**
 * The variables a command sets itself: `X=value` at the start of a command, and the list of `for X in a b c` (or `{1..4}`).
 * shortcut: a value built at runtime (`$(…)`, a glob) stays unknown, so a name that needs it is dropped rather than guessed.
 */
function shellVars(w: string[]): Map<string, string[]> {
  const vars = new Map<string, string[]>()
  for (let i = 0; i < w.length; i++) {
    if (i > 0 && w[i - 1] !== SEP) continue
    const a = /^([A-Za-z_]\w*)=(.*)$/.exec(w[i]!)
    const v = a && subst(a[2]!, vars)
    if (a && v?.length === 1 && !isVar(v[0]!)) vars.set(a[1]!, v)
    if (w[i] !== 'for' || w[i + 2] !== 'in') continue
    const list: string[] = []
    for (let j = i + 3; j < w.length && w[j] !== SEP; j++) {
      const r = /^\{(\d+)\.\.(\d+)\}$/.exec(w[j]!)
      if (r) for (let n = +r[1]!; n <= +r[2]!; n++) list.push(String(n))
      else list.push(w[j]!)
    }
    if (list.length && !list.some(x => isVar(x) || x.includes('*'))) vars.set(w[i + 1]!, list)
  }
  return vars
}

/** `word` with the command's own variables filled in, one result per loop value; empty when a variable is unknown. */
function subst(word: string, vars: Map<string, string[]>): string[] {
  let out = [word]
  for (const m of word.matchAll(VAR)) {
    const vals = vars.get(m[1]!)
    if (!vals) return []
    out = out.flatMap(o => vals.map(v => o.replace(m[0], v)))
  }
  return out
}

/** One set of variables per value of the loop variable `word` uses, so each pass names its own target. */
function loopEnvs(word: string, vars: Map<string, string[]>): Map<string, string[]>[] {
  const loop = [...word.matchAll(VAR)].map(m => m[1]!).find(v => (vars.get(v)?.length ?? 0) > 1)
  return loop ? vars.get(loop)!.map(x => new Map(vars).set(loop, [x])) : [vars]
}

/** `word` with the variables it knows filled in; the rest stay as written (a value built at runtime stays unknown). */
const fill = (word: string, vars: Map<string, string[]>) => word.replace(VAR, (m, v: string) => (vars.get(v)?.length === 1 ? vars.get(v)![0]! : m))

/** `delegate.py run|wait|close --name X …` from word `at`: one call per name, a loop's brief paired with its name. */
function delegateCall(w: string[], at: number, vars: Map<string, string[]>): HerdrCall[] {
  const verb = DELEGATE_VERBS[w[at] ?? '']
  if (!verb) return []
  const opt: Record<string, string> = {}
  for (let j = at + 1; j < w.length && w[j] !== SEP; j++) {
    const t = w[j]!
    const eq = t.indexOf('=')
    if (t.startsWith('--') && eq > 0) opt[t.slice(0, eq)] = t.slice(eq + 1)
    else if (t.startsWith('--') && w[j + 1] !== undefined && w[j + 1] !== SEP) opt[t] = w[++j]!
  }
  const name = opt['--name'] ?? ''
  return loopEnvs(name, vars).flatMap(env =>
    subst(name, env)
      .filter(target => target && !isVar(target))
      .map(target => {
        const brief = subst(opt['--brief'] ?? '', env)[0]
        return {
          verb,
          target,
          ...(verb === 'prompt' ? { text: `delegate: ${target}`, ...(brief ? { brief } : {}) } : {}),
          wait: verb !== 'close',
        }
      }),
  )
}

/** A brief file's first line of prose (a heading only when there is nothing else), for a role. */
export const briefLine = (file: unknown) => {
  if (typeof file !== 'string') return
  const lines = file.split('\n').map(l => l.trim()).filter(Boolean)
  return lines.find(l => !l.startsWith('#')) ?? lines[0]?.replace(/^#+\s*/, '')
}

/** A target or text the shell fills in (`"$1"`, `$p`), which the command string cannot name. */
export const isVar = (s: string) => s.includes('$')

/** A redirection (`>/dev/null`, `2>&1`): the shell's, never an argument or a message. */
const isRedirect = (s: string) => /^\d*[<>]/.test(s)

/**
 * Calls whose target is a shell variable, as one call per herdr pane the command names literally:
 * a loop's list (`for p in wE:pG wE:pS`) or a helper's arguments (`ask wE:pG "check A"`), the word after a pane then its text.
 * A bare pane number (`pG`) counts only where one pane has it; the lead's own pane is never a target.
 */
export function expandCalls(cmd: string, calls: HerdrCall[], panes: { pane_id: string; name?: string }[], self?: string): HerdrCall[] {
  if (!calls.some(c => isVar(c.target))) return calls
  const others = panes.filter(p => p.pane_id !== self)
  const paneOf = (word: string) => {
    const bare = panes.filter(p => p.pane_id.split(':')[1] === word)
    return others.find(p => p.pane_id === word || p.name === word) ?? (bare.length === 1 && bare[0]!.pane_id !== self ? bare[0] : undefined)
  }
  const w = words(cmd)
  const named: { pane: string; next?: string; args: string[] }[] = []
  for (let i = 0; i < w.length; i++) {
    const p = paneOf(w[i]!)
    // A pane a literal call already names is that call's, not the helper's.
    if (!p || calls.some(c => c.target === w[i])) continue
    let at = i
    while (at > 0 && w[at - 1] !== SEP) at--
    const args = []
    for (let j = at + 1; j < w.length && w[j] !== SEP; j++) if (!isRedirect(w[j]!)) args.push(w[j]!)
    const next = w.slice(i + 1).find(x => !isRedirect(x))
    const n = { pane: p.pane_id, next: next && next !== SEP && !next.startsWith('-') && !isVar(next) && !paneOf(next) ? next : undefined, args }
    // The helper's call (`run r6a a.txt`) has the name first; an earlier `--label r6a` only mentions it.
    const k = named.findIndex(x => x.pane === p.pane_id)
    if (k < 0) named.push(n)
    else if (at + 1 === i && named[k]!.args[0] !== w[i]) named[k] = n
  }
  const vars = shellVars(w)
  return calls.flatMap(c => {
    if (!isVar(c.target)) return [c]
    // A loop that builds its names (`for x in a b c; do herdr agent prompt "r6$x" …`) names each agent itself.
    const looped = loopEnvs(c.target, vars).flatMap(env => {
      const p = paneOf(fill(c.target, env))
      return p ? [{ ...c, target: p.pane_id, ...(c.text !== undefined ? { text: fill(c.text, env) } : {}) }] : []
    })
    if (looped.length) return looped
    // A helper's text is its own arguments (`"… $2 …"`), else the word after the pane.
    const said = (n: (typeof named)[number]) => {
      const text = c.text!.replace(/\$\{?(\d)\}?/g, (m, k: string) => n.args[+k - 1] ?? m)
      return isVar(text) ? (n.next ?? '') : text
    }
    return named.map(n => ({ ...c, target: n.pane, ...(c.text !== undefined && isVar(c.text) ? { text: said(n) } : {}) }))
  })
}

/** One line of a prompt, for a role. */
export const oneLine = (s: string, max = 80) => clip(s.replace(/\s+/g, ' ').trim(), max)

/** The head of `s` that fits `max` terminal cells, ending in … when cut; Hangul and CJK take two cells. */
export const clip = (s: string, max: number) => {
  if (cells(s) <= max) return s
  let out = ''
  let n = 0
  for (const ch of s) {
    if (n + cells(ch) > max - 1) break
    out += ch
    n += cells(ch)
  }
  return `${out}…`
}

/** A row of spans cut to `max` cells, the span that crosses the edge clipped with …; a `pick` span also takes `btn` cells of button frame. */
export function fitRow<S extends { t: string; pick?: unknown }>(segs: S[], max: number, btn = 0): S[] {
  const out: S[] = []
  let w = 0
  for (const s of segs) {
    const frame = s.pick ? btn : 0
    if (w + cells(s.t) + frame <= max) {
      out.push(s)
      w += cells(s.t) + frame
      continue
    }
    if (max - w - frame > 1) out.push({ ...s, t: clip(s.t, max - w - frame) })
    break
  }
  return out
}

/** `s` in lines of at most `w` cells, broken between words (a word wider than a line is split); past `max` lines the last ends in …. */
export function wrapCells(s: string, w: number, max = 3): string[] {
  const out: string[] = []
  let line = ''
  for (const word of s.split(' ')) {
    let rest = word
    let next = line ? `${line} ${rest}` : rest
    while (cells(next) > w) {
      if (line) {
        out.push(line)
        line = ''
        next = rest
        continue
      }
      let head = ''
      for (const ch of rest) {
        if (cells(head + ch) > w) break
        head += ch
      }
      out.push(head)
      rest = rest.slice(head.length)
      next = rest
    }
    line = next
  }
  if (line) out.push(line)
  // The line after the last shown one didn't fit beside it, so joining them always overflows and clips to ….
  return out.length > max ? [...out.slice(0, max - 1), clip(out.slice(max - 1).join(' '), w)] : out
}

/** `s` padded with spaces to `w` cells. */
export const padCells = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - cells(s)))

/**
 * The model a CLI agent shows in its own footer or status line.
 * shortcut: matches the footers of grok, codex, gemini and Claude Code as they read today; add a pattern per new CLI.
 */
export function modelOnScreen(screen: string): string | undefined {
  const tail = screen.split('\n').slice(-12).join('\n')
  const m =
    /\b(Grok [\d.]+(?: \((?:low|medium|high|xhigh|max)\))?)/.exec(tail) ??
    /\b(gpt-[\w.-]+(?: (?:minimal|low|medium|high|xhigh))?)/.exec(tail) ??
    /\b(gemini-[\w.-]+)/i.exec(tail) ??
    /\b((?:Opus|Sonnet|Haiku|Fable) [\d.]+)/.exec(tail)
  return m?.[1]
}

/**
 * The background work Claude Code's footer counts (`1 shell, 1 monitor`, `← 2 agents`), as one line; undefined when none.
 * shortcut: reads the footer's words as they are today; a reworded footer shows nothing rather than something wrong.
 */
export function jobsOnScreen(screen: string): string | undefined {
  // Only the footer's own line (its mode, its hints): a reply above may say "1 shell" too. Mixed kinds (a shell beside a cron)
  // read as one count, `2 background tasks`; a cron alone shows nothing, so that count always holds running work.
  const tail = screen
    .split('\n')
    .filter(l => l.trim())
    .slice(-4)
    .filter(l => /to manage|⏵⏵|⏸|for shortcuts|esc to interrupt/.test(l))
    .join('\n')
  const counts = [...tail.matchAll(/(?<![\w-])(\d+) (shell|monitor|agent|workflow|background task)s?\b/g)].map(m => `${m[1]} ${m[2]}${m[1] === '1' ? '' : 's'}`)
  return counts.length ? counts.join(', ') : undefined
}

/** Background tasks a notification says have ended (`<task-id>…</task-id> … <status>completed</status>`), one per task. */
export const endedTasks = (text: string) =>
  text.split('<task-notification>').flatMap(n => {
    const id = /<task-id>([^<]+)<\/task-id>/.exec(n)?.[1]?.trim()
    const status = /<status>([^<]+)<\/status>/.exec(n)?.[1]?.trim()
    return id && status && /^(completed|failed|killed|stopped)$/.test(status) ? [{ id, failed: status === 'failed' }] : []
  })

/** When a one-shot cron (`30 14 28 2 *`: minute, hour, day, month all fixed) fires, in local time; undefined for one that repeats. */
export function oneShotAt(cron: string, now: number): number | undefined {
  const f = cron.trim().split(/\s+/)
  if (f.length !== 5 || !f.slice(0, 4).every(x => /^\d+$/.test(x))) return
  const [min, hour, day, month] = f.map(Number) as [number, number, number, number]
  const year = new Date(now).getFullYear()
  const at = new Date(year, month - 1, day, hour, min).getTime()
  // Past already this year (a minute's grace for one firing now): next year's.
  return at >= now - 60_000 ? at : new Date(year + 1, month - 1, day, hour, min).getTime()
}

/**
 * The team's scheduled prompts, soonest first: the lead's own board, and each herdr member's, found by the pane it runs in.
 * Boards of sessions that are no member stay out: the store holds every session of the user's.
 */
export function plansOf(boards: Board[], self: string, members: Member[]): Plan[] {
  const plans = boards.flatMap(b => {
    // By session where herdr names it, so a pane that started a new session does not inherit the board of the one before.
    const mine = (m: Member) => (m.sid ? m.sid === b.session : m.pane !== undefined && m.pane === b.pane)
    const who = b.session === self ? LEAD : members.find(m => m.kind === 'herdr' && m.state !== 'done' && m.state !== 'failed' && mine(m))?.id
    return who ? b.crons.map(c => ({ ...c, who })) : []
  })
  return plans.sort((a, b) => (a.fireAt ?? Infinity) - (b.fireAt ?? Infinity))
}

// Words a command's shape keeps: the shell's own, herdr's verbs, the tools a lead pipes through.
const SHAPE_KEEP = new Set(
  'herdr agent pane tab workspace prompt send keys send-keys send-text run read wait wait-output create start close list rename focus split delegate.py python3 bash sh for in do done if then else fi while until case esac function local export sleep echo cat jq printf true false /dev/null Enter'.split(' '),
)

/**
 * A command or a task as its shape, for a feedback report: the shell's syntax, herdr's verbs and flags and `$1`…`$9` stay; a variable
 * becomes `$V1` (the same name, the same number, through `vars`), a path `<path>`, a pane `<pane>`, a number past two digits `<n>`,
 * and the words between `<words>`. Tokens `MEMBER1`, `PANE1` (a caller's own placeholders) stay.
 */
export function shapeOf(text: string, vars = new Map<string, string>()): string {
  const v = (name: string) => vars.get(name) ?? (vars.set(name, `V${vars.size + 1}`), vars.get(name)!)
  return text
    .replace(/(^|[\s;&|(])([A-Za-z_]\w*)=/g, (_, pre: string, name: string) => `${pre}${v(name)}=`)
    .replace(/\$\{?([A-Za-z_]\w*)\}?|\$\d|--?[A-Za-z][\w-]*|[^\s"'`$|&;<>(){}\\=]+/g, (t, name?: string) => {
      if (name) return `$${v(name)}`
      if (/^\$\d$|^--?[A-Za-z]|^(MEMBER|PANE)\d+$|^V\d+$/.test(t) || SHAPE_KEEP.has(t)) return t
      const base = t.replace(/^.*\//, '')
      if (base === 'herdr' || DELEGATE.test(t) || AGENT_CLI.test(base)) return base
      if (/^\d{1,2}$/.test(t)) return t
      if (/^\d+$/.test(t)) return '<n>'
      if (t.includes('/')) return '<path>'
      if (/^\w+:p\w+$/.test(t)) return '<pane>'
      return '<w>'
    })
    .replace(/<w>(?:\s+<w>)*/g, '<words>')
}

/** A permission mode as one word, whatever the CLI calls it: every skip-all mode is `bypass`. */
export function modeWord(mode: string): string {
  const m = mode.trim()
  if (/^(bypass(permissions)?|yolo|always[-_]approve)$/i.test(m)) return 'bypass'
  if (/^(acceptedits|accept[- _]edits|auto[-_]edit)$/i.test(m)) return 'accept edits'
  if (/^dontask$/i.test(m)) return "don't ask"
  return m.toLowerCase()
}

/**
 * The permission mode a CLI agent was started in, from its own argv (herdr's `pane process-info`); undefined where its flags say nothing
 * (its settings decide, and its footer may tell). Each CLI's skip-all flag reads `bypass`.
 */
export function modeOfArgs(agent: string, argv: string[]): string | undefined {
  const val = (...names: string[]) => {
    for (let i = 0; i < argv.length; i++) {
      for (const n of names) {
        if (argv[i] === n) return argv[i + 1]
        if (argv[i]!.startsWith(`${n}=`)) return argv[i]!.slice(n.length + 1)
      }
    }
  }
  const has = (...flags: string[]) => argv.some(a => flags.includes(a))
  if (has('--dangerously-skip-permissions', '--dangerously-bypass-approvals-and-sandbox', '--yolo', '--always-approve', '-y')) return 'bypass'
  const mode = val('--permission-mode', '--approval-mode')
  if (mode) return modeWord(mode)
  if (agent === 'codex') {
    if (has('--full-auto')) return 'auto'
    const ask = val('-a', '--ask-for-approval')
    if (ask) return ask === 'never' ? (val('-s', '--sandbox') === 'danger-full-access' ? 'bypass' : 'never asks') : 'asks'
  }
}

/**
 * The permission mode a CLI's own config file sets when its flags say nothing: grok's `[ui] permission_mode` / `yolo`, Codex's
 * top-level `approval_policy` and `sandbox_mode`. shortcut: reads plain `key = value` lines; a Codex profile picked at launch is not followed.
 */
export function modeOfConfig(agent: string, toml: string): string | undefined {
  const kv = new Map<string, string>()
  let section = ''
  for (const raw of toml.split('\n')) {
    const l = raw.replace(/\s#.*$/, '').trim()
    const h = /^\[\[?([^\]]+)\]\]?$/.exec(l)
    if (h) section = h[1]!.trim()
    const m = h ? null : /^([\w.-]+)\s*=\s*(.+)$/.exec(l)
    if (m) kv.set(`${section}.${m[1]}`, m[2]!.trim().replace(/^"(.*)"$/, '$1'))
  }
  if (agent === 'grok') {
    if (kv.get('ui.yolo') === 'true') return 'bypass'
    const mode = kv.get('ui.permission_mode')
    return mode ? modeWord(mode) : undefined
  }
  if (agent === 'codex') {
    const ask = kv.get('.approval_policy')
    if (!ask) return
    return ask === 'never' ? (kv.get('.sandbox_mode') === 'danger-full-access' ? 'bypass' : 'never asks') : 'asks'
  }
}

/** The permission mode a Claude Code or Devin footer shows now; undefined when the footer says nothing of it. */
export function modeOnScreen(agent: string, screen: string): string | undefined {
  const tail = screen.split('\n').filter(l => l.trim()).slice(-4).join('\n')
  if (agent === 'claude') {
    const m = /(bypass permissions|accept edits|plan mode|auto mode|don't ask) on/i.exec(tail)
    return m ? modeWord(m[1]!.replace(/ (mode|permissions)$/i, '')) : /\? for shortcuts/.test(tail) ? 'default' : undefined
  }
  if (agent === 'devin') {
    const m = /·\s*(bypass|accept[- ]edits|plan|auto|default)\b/i.exec(tail)
    return m ? modeWord(m[1]!) : undefined
  }
}

/** A permission question on an agent's screen: what it asks, the numbered options it offers, and whether its top was out of sight. */
export type Question = { text: string; options: { n: string; label: string; selected: boolean }[]; cut: boolean }

/**
 * The permission question a CLI agent shows, read off its screen: the numbered options at the bottom and the lines that ask.
 * Undefined where no option says yes (an update prompt, a menu): that is no permission question.
 */
export function questionOnScreen(screen: string): Question | undefined {
  const lines = screen.split('\n').map(l => l.replace(/\s+$/, ''))
  const opt = /^[\s│]*([❯›>])?\s*(\d)\.\s+(.+?)[\s│]*$/
  let last = -1
  for (let i = lines.length - 1; i >= 0 && last < 0; i--) if (opt.test(lines[i]!)) last = i
  if (last < 0) return
  let first = last
  while (first > 0 && opt.test(lines[first - 1]!)) first--
  const options = lines.slice(first, last + 1).map(l => {
    const m = opt.exec(l)!
    return { n: m[2]!, label: m[3]!.trim(), selected: !!m[1] }
  })
  if (!options.some(o => /^yes\b/i.test(o.label))) return
  // The whole question, up to the frame's top: a rule (or a box's corner) from the first column across the pane. What the dialog
  // shows inside sits indented, so a command that prints a rule cannot pass for the top; a rule-like line inside, and it may be cut.
  const isTop = (l: string) => /^(─{20,}\s*$|[╭┌]─)/.test(l)
  let top = first - 1
  while (top >= 0 && first - top <= 40 && !isTop(lines[top]!)) top--
  const inside = lines.slice(Math.max(0, top + 1), first)
  const cut = top < 0 || first - top > 40 || inside.some(l => /^\s*[─━]{10,}\s*$/.test(l))
  // Nothing is dropped: a line of rules only (the dialog's own separators) reads `---`.
  const asked = inside.filter(l => l.trim()).map(l => (/^[\s\u2500-\u257f]+$/.test(l) ? '---' : l.trim()))
  return { text: [...asked, ...options.map(o => `${o.n}. ${o.label}`)].join('\n'), options, cut }
}

/** The keys that answer a question once: approve picks the plain yes (never "don't ask again"), deny picks no, else cancels. */
export function answerKeys(q: Question, decision: 'approve' | 'deny'): string[] | undefined {
  // Only labels known to allow a single run (Claude Code's `Yes`, Codex's `Yes, proceed`); anything else is left to a person.
  if (decision === 'approve') {
    const yes = q.options.find(o => /^yes(, proceed)?( \(y\))?$/i.test(o.label))
    return yes ? [yes.n] : undefined
  }
  const no = q.options.find(o => /^no$|^no, and tell \S+ what to do differently( \(esc\))?$/i.test(o.label))
  return no ? [no.n] : ['esc']
}

/** A Claude model id as a short label: `claude-haiku-5-5` → `haiku 5.5`. */
export const shortModel = (m: string) => m.replace(/^claude-/, '').replace(/\[.*\]$/, '').replace(/-(\d+)-(\d+).*$/, ' $1.$2')

/** One of a grok's own subagents, as grok writes it to `<session>/subagents/<id>/meta.json`. */
export type GrokSub = { subagent_id: string; description?: string; prompt?: string; subagent_type?: string; status?: string; error?: string; started_at?: string; tool_calls?: number; effective_model_id?: string }

/**
 * A grok subagent's status as a member state. Seen: `running`, `completed` (also when a command it ran failed),
 * `cancelled` with `error: "Subagent was cancelled"`. Any other ending that carries an error failed; anything else is still at work (a queued one too).
 */
export const fromGrokSub = (s: Pick<GrokSub, 'status' | 'error'>): MemberState =>
  s.status === 'completed' ? 'done' : s.error || /cancel|fail|error|abort|timeout|timed_out|killed/.test(s.status ?? '') ? 'failed' : 'working'

/** The roster in drawing order: each member, then the members it spawned. A child whose parent is gone stands on its own. */
export function nest(list: Member[]): Member[] {
  const ids = new Set(list.map(m => m.id))
  const top = list.filter(m => !m.parent || !ids.has(m.parent))
  return top.flatMap(m => [m, ...list.filter(c => c.parent === m.id)])
}

/** herdr's agent_status folded into a member's state. */
export function fromHerdr(m: Member, status: string | undefined, now: number): MemberState {
  if (status === undefined) {
    // Never seen in the list yet (no pane): starting, not gone.
    if (m.pane === undefined && m.sentAt !== undefined && now - m.sentAt < START_MS) return m.state
    // Gone (its tab or pane closed, its agent exited): an unread answer can no longer be read there.
    return m.state === 'failed' ? 'failed' : 'done'
  }
  // Busy with work another session handed it: not this lead's to show.
  if (m.owed === false) return m.state
  if (status === 'working') return 'working'
  if (status === 'blocked') return 'blocked'
  if (status === 'idle' || status === 'done') {
    if (m.sentAt !== undefined && now - m.sentAt < SETTLE_MS) return m.state
    return m.state === 'working' || m.state === 'blocked' || m.state === 'reply' ? 'reply' : 'idle'
  }
  return m.state
}

/**
 * The fields teamwire reads from a Claude session's own status file, `<config dir>/sessions/<pid>.json`.
 * shortcut: Claude Code's internal file, not an API; if its shape changes, peers simply stop moving.
 */
export type SessionFile = { file: string; name?: string; sessionId?: string; messagingSocketPath?: string; status?: string; updatedAt?: number }

/** The session a peer address names: by name, socket or session id; the freshest when names repeat. */
export const sessionFor = (files: SessionFile[], to: string) =>
  files
    .filter(f => f.name === to || f.sessionId === to || (!!f.messagingSocketPath && to.endsWith(f.messagingSocketPath)))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0]

/** A peer session's status as a member state. `files` lists every status file present, read or not. */
export function fromSession(m: Member, f: SessionFile | undefined, files: string[]): MemberState {
  // Once found, its file gone means the session ended; a file present but unreadable is mid-write.
  if (!f) return m.session && !files.includes(m.session) ? 'done' : m.state
  if (f.status === 'busy') return 'working'
  if (f.status === 'waiting') return 'blocked'
  if (f.status === 'idle') return 'idle'
  return m.state
}

/** A Claude agent's AgentStatus as a member state. */
export function fromAgent(status: string): MemberState {
  // `waiting` is on its own background work, a child agent or a plan: still at it. A question to the person comes as an ask.
  if (status === 'running' || status === 'pending' || status === 'waiting') return 'working'
  if (status === 'idle') return 'idle'
  // `killed` is stopped, by the person or by Claude: no failure.
  if (status === 'completed' || status === 'killed') return 'done'
  return 'failed'
}

// A member with no state clock (wired by an older version) counts from when it joined, or its answer would pull current forever.
export const isStale = (m: Member, now: number) => m.state === 'reply' && now - (m.stateAt ?? m.addedAt) >= STALE_MS

/** Which way current runs on a member's wire now, and whether it is a surge. */
export function flowOf(m: Member, now: number): { dir?: Dir; hot: boolean } {
  if (m.burst && m.burst.until > now) return { dir: m.burst.dir, hot: true }
  if (m.state === 'working') return { dir: 'out', hot: false }
  if (m.state === 'reply' && !isStale(m, now)) return { dir: 'in', hot: false }
  return { hot: false }
}

/** Terminal cells a string takes: East Asian wide letters and emoji take two. */
export const cells = (s: string) => {
  let n = 0
  for (const ch of s) n += /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}]/u.test(ch) ? 2 : 1
  return n
}

/** Per cell of a wire: 0 copper, 1 spark, 2 glow trailing it; sparks travel `dir`, one every `gap` cells. */
export function wireCells(len: number, dir: Dir | undefined, tick: number, gap = 7): number[] {
  const cells = new Array<number>(len).fill(0)
  if (!dir) return cells
  for (let i = 0; i < len; i++) {
    const k = (((dir === 'out' ? i - tick : i + tick) % gap) + gap) % gap
    cells[i] = k === 0 ? 1 : k === (dir === 'out' ? gap - 1 : 1) ? 2 : 0
  }
  return cells
}

/** Where a light sweeping over `len` characters of a busy name stands at `tick`; -1 while it rests between passes. */
export const shineAt = (len: number, tick: number, offset = 0) => {
  const p = (((tick + offset) % (len + 8)) + len + 8) % (len + 8)
  return p < len ? p : -1
}

/** A text split around the light at `at`: the spark itself (2), its glow on either side (1), the rest (0). */
export function shineRuns(text: string, at: number): { t: string; v: 0 | 1 | 2 }[] {
  const out: { t: string; v: 0 | 1 | 2 }[] = []
  ;[...text].forEach((ch, i) => {
    const d = Math.abs(i - at)
    const v = at < 0 ? 0 : d === 0 ? 2 : d === 1 ? 1 : 0
    const last = out[out.length - 1]
    if (last && last.v === v) last.t += ch
    else out.push({ t: ch, v })
  })
  return out
}

/** Runs of equal values, for drawing a wire as few Text spans. */
export function runs(cells: number[]): { v: number; n: number }[] {
  const out: { v: number; n: number }[] = []
  for (const v of cells) {
    const last = out[out.length - 1]
    if (last && last.v === v) last.n++
    else out.push({ v, n: 1 })
  }
  return out
}

export const upsert = (list: Member[], id: string, patch: Partial<Member> & Pick<Member, 'addedAt'>): Member[] => {
  const i = list.findIndex(m => m.id === id)
  if (i < 0) return [...list, { id, name: id, kind: 'subagent', engine: '', role: '', state: 'working', ...patch }]
  const next = list.slice()
  next[i] = { ...list[i]!, ...patch, addedAt: list[i]!.addedAt }
  return next
}

export const surge = (dir: Dir, now: number) => ({ burst: { dir, until: now + BURST_MS } })

/** The member a name, address or id points at. */
export const find = (list: Member[], ref: string) =>
  list.find(m => m.id === ref || m.name === ref || m.id === `herdr:${ref}` || m.pane === ref || m.id === `peer:${ref}`)

export const KIND_LABEL: Record<Member['kind'], string> = { subagent: 'subagent', teammate: 'teammate', herdr: 'herdr', peer: 'session', job: 'background' }

/** A duration as people say it: `8s`, `1m 20s`, `2h 5m`. */
export const dur = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

/**
 * What changed between two rosters: ACTIVITY lines, and the clocks to set on the members that moved
 * (`since` for work begun, `stateAt` for any change, `took` for work ended).
 */
export function chronicle(before: Member[], after: Member[], now: number, msgs: Msg[] = []): { beats: Beat[]; patches: Record<string, Partial<Member>> } {
  const beats: Beat[] = []
  const patches: Record<string, Partial<Member>> = {}
  const started: string[] = []
  const beat = (who: string, kind: Beat['kind'], text: string) => beats.push({ at: now, who, kind, text })
  for (const m of after) {
    const p = before.find(x => x.id === m.id)
    if (!p) {
      beat(m.id, 'join', `joined as ${KIND_LABEL[m.kind]}${m.engine ? ` · ${m.engine}` : ''}${m.state === 'working' ? ', working' : ''}`)
      if (m.state === 'working') started.push(m.id)
      patches[m.id] = { stateAt: now }
      continue
    }
    if (p.state === m.state) continue
    patches[m.id] = { stateAt: now, ...(p.state === 'working' && p.since !== undefined ? { took: now - p.since } : {}) }
    const took = p.since !== undefined ? dur(now - p.since) : undefined
    if (m.state === 'working') {
      beat(m.id, 'work', p.state === 'blocked' ? 'resumed' : 'took a new task')
      started.push(m.id)
      // What woke it is the lead's last word to it since it stopped; a protocol message (JSON) is no task.
      const brief = p.state === 'blocked' ? undefined : msgs.findLast(x => x.from === LEAD && x.to === m.id && x.at >= (p.stateAt ?? p.addedAt))
      if (brief && !/^\s*[{[]/.test(brief.text)) patches[m.id] = { ...patches[m.id], role: brief.text }
    } else if (m.state === 'reply') beat(m.id, 'reply', `finished${took ? ` in ${took}` : ''} · reply ready`)
    else if (m.state === 'done') beat(m.id, 'done', `done${took ? ` in ${took}` : ''}`)
    else if (m.state === 'failed') beat(m.id, 'fail', `failed${took ? ` after ${took}` : ''}`)
    else if (m.state === 'blocked') beat(m.id, 'block', 'needs you: an approval or question is open')
    else beat(m.id, p.state === 'reply' ? 'read' : 'idle', p.state === 'reply' ? 'answer read by lead' : `went idle${took ? ` after ${took}` : ''}`)
  }
  for (const id of started) patches[id] = { ...patches[id], since: now }
  return { beats, patches }
}

/** Members holding work: running, or stopped on a question. */
// The lead's own background work is not the team: it neither keeps the team busy nor stands it down.
export const busyCount = (list: Member[]) => list.filter(m => m.kind !== 'job' && (m.state === 'working' || m.state === 'blocked')).length

/**
 * The fan of wires out of the lead: member k sits on row 1 + 3k (its two info rows below) and, when `branch[k]` is not false,
 * branches off a rounded trunk; the lead's connector meets the trunk midway, so the lead sits at the centre of its team.
 * A member's own child (`branch[k] === false`) hangs off its parent instead, and the trunk passes it by.
 */
export function fanout(n: number, branch: boolean[] = [], tail = false): { lead: number; rows: number; trunk: (r: number) => string } {
  // `tail`: one more branch after the members, a single row (the finished, folded into one line).
  const ks = [...[...Array(n).keys()].filter(k => branch[k] !== false), ...(tail ? [n] : [])]
  const first = 1 + 3 * (ks[0] ?? 0)
  const last = 1 + 3 * (ks[ks.length - 1] ?? 0)
  const lead = Math.round((first + last) / 2)
  const trunk = (r: number) => {
    if (ks.length <= 1) return r === first ? '─' : ' '
    if (r < first || r > last) return ' '
    const branch = (r - 1) % 3 === 0 && ks.includes((r - 1) / 3)
    if (r === first) return '╭'
    if (r === last) return '╰'
    if (r === lead) return branch ? '┼' : '┤'
    return branch ? '├' : '│'
  }
  // The lead's box spans lead-1 … lead+3: frame, name, model, context gauge, frame.
  return { lead, rows: Math.max(3 * n + 1 + (tail ? 1 : 0), lead + 4), trunk }
}

/** A gauge of `w` cells for a fraction, and the colour it reads in: calm, filling, nearly full. */
export const gauge = (pct: number, w: number) => {
  const f = Math.max(0, Math.min(w, Math.round((pct / 100) * w)))
  return { on: '▰'.repeat(f), off: '▱'.repeat(w - f), level: pct >= 85 ? 'full' : pct >= 60 ? 'filling' : 'calm' } as const
}

const RANK: Record<MemberState, number> = { blocked: 0, working: 1, reply: 2, idle: 3, done: 4, failed: 4 }

/** The roster as a person scans it: who needs them, who works, whose answer waits, who idles; then the finished, the newest first. */
export const byUrgency = (list: Member[]) =>
  [...list].sort((a, b) => RANK[a.state] - RANK[b.state] || (RANK[a.state] === 4 ? (b.stateAt ?? b.addedAt) - (a.stateAt ?? a.addedAt) : a.addedAt - b.addedAt))

/** A finished member leaves the roster after this long; the lead's own background work sooner. */
export const FINISHED_MS = 10 * 60_000
export const JOB_FINISHED_MS = 2 * 60_000
/** A working agent with no sign of life this long reads `quiet`. */
export const QUIET_MS = 5 * 60_000

/** The finished members whose time on screen is over: not the one in FOCUS, nor a parent whose child still works. */
export const finishedToDrop = (list: Member[], now: number, focused: string) =>
  list.filter(
    m =>
      (m.state === 'done' || m.state === 'failed') &&
      m.id !== focused &&
      now - (m.stateAt ?? m.addedAt) > (m.kind === 'job' ? JOB_FINISHED_MS : FINISHED_MS) &&
      !list.some(c => c.parent === m.id && c.state !== 'done' && c.state !== 'failed'),
  )

/** An agent's progress as the engine sums it up, when it says more than its description and the task it was handed. */
export const progressOf = (label: string | undefined, description: string, role: string) => {
  const said = label ? oneLine(label, 400) : ''
  return said && said !== description && said !== role ? said : undefined
}

/** Token counts as people read them: `840`, `42k`, `1.2M`. */
export const kTokens = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n))

export const ago = (ms: number) => (ms < 60_000 ? `${Math.max(0, Math.round(ms / 1000))}s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)}m` : `${Math.round(ms / 3_600_000)}h`)
