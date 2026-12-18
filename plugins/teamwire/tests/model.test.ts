import { expect, test } from 'claude-code/testing'

import type { Member } from '../types'
import { answerKeys, questionOnScreen, byUrgency, finishedToDrop, progressOf, FINISHED_MS, JOB_FINISHED_MS, fromAgent, modeOfArgs, modeOfConfig, modeOnScreen, shapeOf, launchPrompt, briefLine, busyCount, endedTasks, jobsOnScreen, oneShotAt, plansOf, fromGrokSub, nest, cells, fitRow, shineAt, shineRuns, fromSession, sessionFor, oneLine, padCells, chronicle, dur, fanout, gauge, isStale, kTokens, STALE_MS, flowOf, expandCalls, fromHerdr, herdrCalls, modelOnScreen, runs, shortModel, wireCells, wrapCells } from '../hooks/model'

test('herdrCalls finds who the lead talks to, through quotes, options and chains', async () => {
  expect(herdrCalls(`herdr agent prompt wN:p2 "Review the diff; report \\"only\\" bugs" --wait --timeout 120000`)).toEqual([
    { verb: 'prompt', target: 'wN:p2', text: 'Review the diff; report "only" bugs', wait: true },
  ])
  expect(herdrCalls(`herdr pane read --source recent wN:p3 && herdr agent wait reviewer --until idle`)).toEqual([
    { verb: 'read', target: 'wN:p3', wait: false },
    { verb: 'wait', target: 'reviewer', wait: true },
  ])
  expect(herdrCalls(`~/.local/bin/herdr agent send-keys wN:p2 Enter; echo done`)).toEqual([{ verb: 'keys', target: 'wN:p2', wait: false }])
  expect(herdrCalls(`herdr pane send-text wN:p2 "run the tests"`)).toEqual([{ verb: 'send', target: 'wN:p2', text: 'run the tests', wait: false }])
  expect(herdrCalls(`herdr agent prompt wN:p4 "/teamwire" >/dev/null 2>&1`)).toEqual([{ verb: 'prompt', target: 'wN:p4', text: '/teamwire', wait: false }])
  expect(herdrCalls(`herdr agent list && git status`)).toEqual([])
  expect(herdrCalls(`echo "herdr agent prompt x hi"`)).toEqual([])
})

test('a command line typed into a shell that starts an agent with its task is a handoff; one without a task is not', async () => {
  expect(herdrCalls(`herdr pane run w8:p7 'claude-yolo "Read /tmp/r9-brief.md and carry out the task in it."'\nherdr pane wait-output w8:p7 --match "R9 DONE" --lines 40 --timeout 300000 >/dev/null`)).toEqual([
    { verb: 'prompt', target: 'w8:p7', text: 'Read /tmp/r9-brief.md and carry out the task in it.', wait: false },
    { verb: 'wait', target: 'w8:p7', wait: true },
  ])
  expect(launchPrompt(`cd /repo && ~/.local/bin/codex --model gpt-5 "fix the flaky test"`)).toBe('fix the flaky test')
  expect(launchPrompt(`claude-yolo`)).toBeUndefined()
  expect(launchPrompt(`claude --model opus`)).toBeUndefined()
  expect(launchPrompt(`echo "claude is great"`)).toBeUndefined()
  expect(herdrCalls(`herdr pane run w8:p7 claude-yolo`)).toEqual([{ verb: 'send', target: 'w8:p7', text: 'claude-yolo', wait: false }])
})

test('a helper or loop that takes its pane as a variable becomes one call per pane the command names', async () => {
  const panes = [{ pane_id: 'wA:p3' }, { pane_id: 'wE:pG' }, { pane_id: 'wE:pS' }, { pane_id: 'wE:p3' }, { pane_id: 'wA:pQ' }]
  const expand = (cmd: string) => expandCalls(cmd, herdrCalls(cmd), panes, 'wA:p3')
  const helper = `ask() { herdr agent prompt "$1" "$2" --wait; }\nask pG "check openspec A"\nask wE:pS "check openspec B"`
  expect(expand(helper)).toEqual([
    { verb: 'prompt', target: 'wE:pG', text: 'check openspec A', wait: true },
    { verb: 'prompt', target: 'wE:pS', text: 'check openspec B', wait: true },
  ])
  expect(expand(`for p in pG pS; do herdr agent prompt "$p" "same job"; done`).map(c => [c.target, c.text])).toEqual([
    ['wE:pG', 'same job'],
    ['wE:pS', 'same job'],
  ])
  // p3 is in two workspaces, the lead's own pane is never a target, a literal call keeps its pane, and no pane named: no call at all.
  expect(expand(`for p in p3 wA:p3; do herdr agent prompt "$p" hi; done`)).toEqual([])
  expect(expand(`herdr agent prompt wA:pQ "fe check"; for p in pG; do herdr agent prompt "$p" hi; done`).map(c => c.target)).toEqual(['wA:pQ', 'wE:pG'])
  expect(expand(`ask() { herdr agent prompt "$1" "$2"; }`)).toEqual([])
})

test('a role fills the variables the command sets, and a redirection is never the task', async () => {
  expect(herdrCalls(`S=/tmp/ready; herdr agent prompt aez3806-ready "배정 문서 $S/fix-ready-brief.md 를 읽고 그대로 진행해"`)).toEqual([
    { verb: 'prompt', target: 'aez3806-ready', text: '배정 문서 /tmp/ready/fix-ready-brief.md 를 읽고 그대로 진행해', wait: false },
  ])
  // The name first appears as a tab label whose next word is a redirection; the prompt's own text is runtime-only.
  const cmd = `P=$(herdr tab create --workspace wA --label aez3806-spec3 2>/dev/null | jq -r .result.root_pane.pane_id)\nherdr agent start aez3806-spec3 --kind claude --pane "$P"\nherdr agent prompt "$P" "$(cat $S/spec3.md)"`
  expect(expandCalls(cmd, herdrCalls(cmd), [{ pane_id: 'wA:p9', name: 'aez3806-spec3' }], 'wA:p3')).toEqual([{ verb: 'prompt', target: 'wA:p9', text: '', wait: false }])
  // The shell takes redirections out of a helper's arguments.
  const helper = `ask() { herdr agent prompt "$1" "$2"; }\nask wE:pG 2>/dev/null "check A"`
  expect(expandCalls(helper, herdrCalls(helper), [{ pane_id: 'wE:pG' }], 'wA:p3').map(c => c.text)).toEqual(['check A'])
})

test('a loop that builds agent names (`r6$x`) becomes one call per agent herdr lists by that name', async () => {
  const agents = [{ pane_id: 'wN:p1' }, { pane_id: 'wN:p3G', name: 'r6a' }, { pane_id: 'wN:p3H', name: 'r6b' }, { pane_id: 'wN:p3J', name: 'r6c' }]
  const cmd = `D="$PWD"\nfor x in a b c; do\n  herdr agent prompt "r6$x" "Create the file $D/$x.txt containing hello." --wait --timeout 240000 | jq -c '{name:"r6'$x'"}' &\ndone; wait`
  expect(expandCalls(cmd, herdrCalls(cmd), agents, 'wN:p1')).toEqual([
    { verb: 'prompt', target: 'wN:p3G', text: 'Create the file $D/a.txt containing hello.', wait: true },
    { verb: 'prompt', target: 'wN:p3H', text: 'Create the file $D/b.txt containing hello.', wait: true },
    { verb: 'prompt', target: 'wN:p3J', text: 'Create the file $D/c.txt containing hello.', wait: true },
  ])
  // A name herdr does not list yet is no member.
  expect(expandCalls(`for x in d; do herdr agent prompt "r6$x" hi; done`, herdrCalls(`for x in d; do herdr agent prompt "r6$x" hi; done`), agents, 'wN:p1')).toEqual([])
})

test('dstack delegate.py calls are herdr calls: run prompts and waits, wait waits, close ends; names come from --name', async () => {
  const D = `D=/home/bot/.claude/plugins/cache/dev-toolkit/dstack/0.2.2/shared/scripts/delegate.py; S=/tmp/dstack-s`
  expect(herdrCalls(`${D}\npython3 $D run --name grok-s11-w8b --brief $S/step11/impl-w8.md --cwd /w/wt8 --model grok-4.7 --effort xhigh --timeout 7200 > $S/run.log 2>&1`)).toEqual([
    { verb: 'prompt', target: 'grok-s11-w8b', text: 'delegate: grok-s11-w8b', brief: '/tmp/dstack-s/step11/impl-w8.md', wait: true },
  ])
  expect(herdrCalls(`python3 \${CLAUDE_PLUGIN_ROOT}/shared/scripts/delegate.py wait --name=ai-fe --report /tmp/r.md --timeout 3600`)).toEqual([{ verb: 'wait', target: 'ai-fe', wait: true }])
  expect(herdrCalls(`${D}; python3 $D close --name grok-s11-w3; python3 $D close --name grok-s11-w4; python3 $D run --name grok-vi1-review --brief /b.md`).map(c => [c.verb, c.target])).toEqual([
    ['close', 'grok-s11-w3'],
    ['close', 'grok-s11-w4'],
    ['prompt', 'grok-vi1-review'],
  ])
  // A brief written by a here-document in the same command: its text (an apostrophe, `&&`, `delegate.py run` words) is no command.
  const heredoc = `S=/s; cat > $S/sub3.md <<'EOF'\nGoal: check the lead's panel. Run \`sleep 30 && wc -l x\`.\nNot this: python3 /x/delegate.py run --name fake --brief /b.md\nEOF\npython3 /p/delegate.py run --name grok-subview --brief $S/sub3.md --effort low`
  expect(herdrCalls(heredoc).map(c => [c.target, c.brief])).toEqual([['grok-subview', '/s/sub3.md']])
  expect(herdrCalls(`cat <<-END\n\tit's text\n\tEND\nherdr agent prompt wN:p2 "go"`).map(c => c.target)).toEqual(['wN:p2'])
  expect(herdrCalls(`grep x <<< "it's"; herdr agent prompt wN:p2 go`).map(c => c.target)).toEqual(['wN:p2'])
  // A loop fans out to one member per value, each with its own brief.
  const loop = `${D}; for n in 1 2 3 4; do python3 $D run --name grok-s11-a$n --brief $S/brief-a$n.md > $S/run-a$n.log 2>&1 & done; wait`
  expect(herdrCalls(loop).map(c => [c.target, c.brief])).toEqual([1, 2, 3, 4].map(n => [`grok-s11-a${n}`, `/tmp/dstack-s/brief-a${n}.md`]))
  expect(herdrCalls(`${D}; for p in w1 w2 w5 w8; do python3 $D run --name grok-s11-$p --brief /b-$p.md & done; wait`).map(c => c.target)).toEqual(['grok-s11-w1', 'grok-s11-w2', 'grok-s11-w5', 'grok-s11-w8'])
  expect(herdrCalls(`${D}; for n in {1..2}; do python3 $D run --name g$n --brief /b.md & done`).map(c => c.target)).toEqual(['g1', 'g2'])
  // A name the command cannot spell (runtime value, unknown variable) wires nobody, never a member named grok-s11-a$n.
  expect(herdrCalls(`${D}; for n in $(seq 4); do python3 $D run --name grok-s11-a$n --brief /b.md & done`)).toEqual([])
  expect(herdrCalls(`python3 $D run --name grok-x --brief /b.md`)).toEqual([])
  expect(herdrCalls(`${D}; python3 $D run --name $NAME --brief /b.md`)).toEqual([])
  expect(herdrCalls(`cat /x/delegate.py; python3 -m py_compile delegate.py`)).toEqual([])
  expect(briefLine('# Fix login\n\nGoal: the login form drops the session cookie.\n')).toBe('Goal: the login form drops the session cookie.')
  expect(briefLine('## Only a heading\n')).toBe('Only a heading')
  expect(briefLine(undefined)).toBeUndefined()
})

test("a grok subagent's status: running works, completed is done, cancelled or any error failed, an unknown status still works", async () => {
  expect(['running', 'completed', 'cancelled', 'failed', 'timed_out', 'queued', undefined].map(status => fromGrokSub({ status }))).toEqual(['working', 'done', 'failed', 'failed', 'failed', 'working', 'working'])
  // As grok wrote them: a cancel carries an error; a subagent whose command exited 3 still completed.
  expect(fromGrokSub({ status: 'cancelled', error: 'Subagent was cancelled' })).toBe('failed')
  expect(fromGrokSub({ status: 'stopped', error: 'model unavailable' })).toBe('failed')
  expect(fromGrokSub({ status: 'completed' })).toBe('done')
})

test('a grok and its subagents: children follow their parent, the trunk branches only to the lead\'s own members', async () => {
  const m = (id: string, parent?: string) => member({ id, name: id, ...(parent ? { parent } : {}) })
  expect(nest([m('g1'), m('a'), m('s1', 'g1'), m('s2', 'g1'), m('orphan', 'gone')]).map(x => x.id)).toEqual(['g1', 's1', 's2', 'a', 'orphan'])
  // g1, s1, s2, a: the trunk runs from g1's row (1) to a's (10) and branches at both; s1 (4) and s2 (7) only pass.
  const fan = fanout(4, [true, false, false, true])
  expect([1, 4, 6, 7, 10].map(fan.trunk)).toEqual(['╭', '│', '┤', '│', '╰'])
  expect(fan.lead).toBe(6)
  // One top member with children: a straight line to it, nothing to the children.
  const one = fanout(3, [true, false, false])
  expect([one.lead, one.trunk(1), one.trunk(4)]).toEqual([1, '─', ' '])
  // No branch list: the old fan.
  expect([fanout(3).lead, fanout(3).trunk(1), fanout(3).trunk(4), fanout(3).trunk(7)]).toEqual([4, '╭', '┼', '╰'])
})

const member = (patch: Partial<Member>): Member => ({ id: 'herdr:wN:p2', name: 'grok·p2', kind: 'herdr', engine: 'grok', role: '', state: 'idle', addedAt: 0, ...patch })

test('herdr states: a finished worker holds REPLY until the lead reads; fresh prompts ignore stale idles', async () => {
  expect(fromHerdr(member({ state: 'working', sentAt: 0 }), 'idle', 10_000)).toBe('reply')
  expect(fromHerdr(member({ state: 'working', sentAt: 9_000 }), 'idle', 10_000)).toBe('working')
  expect(fromHerdr(member({ state: 'reply' }), 'done', 10_000)).toBe('reply')
  expect(fromHerdr(member({ state: 'idle' }), 'idle', 10_000)).toBe('idle')
  expect(fromHerdr(member({ state: 'working' }), 'blocked', 10_000)).toBe('blocked')
  expect(fromHerdr(member({ state: 'working' }), undefined, 10_000)).toBe('done')
  // A delegated grok not listed yet is starting; once it has had a pane, leaving the list means it is gone.
  expect(fromHerdr(member({ state: 'working', sentAt: 9_000 }), undefined, 10_000)).toBe('working')
  expect(fromHerdr(member({ state: 'working', sentAt: 9_000, pane: 'wA:p5' }), undefined, 10_000)).toBe('done')
  expect(fromHerdr(member({ state: 'working', sentAt: 0 }), undefined, 200_000)).toBe('done')
  // A member whose tab the lead closed with its answer unread is done, so `clear finished` takes it.
  expect(fromHerdr(member({ state: 'reply', pane: 'wA:p5' }), undefined, 10_000)).toBe('done')
  expect(fromHerdr(member({ state: 'idle', pane: 'wA:p5' }), undefined, 10_000)).toBe('done')
  expect(fromHerdr(member({ state: 'failed', pane: 'wA:p5' }), undefined, 10_000)).toBe('failed')
  // Work another session handed the pane does not move a member this lead has settled with.
  expect(fromHerdr(member({ state: 'reply', owed: false }), 'working', 10_000)).toBe('reply')
  expect(fromHerdr(member({ state: 'idle', owed: false }), 'blocked', 10_000)).toBe('idle')
  expect(fromHerdr(member({ state: 'idle', owed: true }), 'working', 10_000)).toBe('working')
})

test('current runs out to a worker, back from a finished one, and surges after a message', async () => {
  expect(flowOf(member({ state: 'working' }), 0)).toEqual({ dir: 'out', hot: false })
  expect(flowOf(member({ state: 'reply' }), 0)).toEqual({ dir: 'in', hot: false })
  expect(flowOf(member({ state: 'idle' }), 0)).toEqual({ hot: false })
  expect(flowOf(member({ state: 'idle', burst: { dir: 'in', until: 5 } }), 1)).toEqual({ dir: 'in', hot: true })
})

test('sparks travel with the current, glow trailing behind', async () => {
  // out: the spark moves right one cell per tick, its glow on its left.
  expect(wireCells(8, 'out', 0, 4)).toEqual([1, 0, 0, 2, 1, 0, 0, 2])
  expect(wireCells(8, 'out', 1, 4)).toEqual([2, 1, 0, 0, 2, 1, 0, 0])
  // in: it moves left, its glow on its right.
  expect(wireCells(8, 'in', 0, 4)).toEqual([1, 2, 0, 0, 1, 2, 0, 0])
  expect(wireCells(8, 'in', 1, 4)).toEqual([2, 0, 0, 1, 2, 0, 0, 1])
  expect(wireCells(4, undefined, 3)).toEqual([0, 0, 0, 0])
  expect(runs([0, 0, 1, 2, 2])).toEqual([{ v: 0, n: 2 }, { v: 1, n: 1 }, { v: 2, n: 2 }])
})

test('the model each agent reasons with, from its footer or its id', async () => {
  expect(modelOnScreen('…\n  ╰──── Grok 4.7 (xhigh) · always-approve ─╯\n  Shift+Tab:mode')).toBe('Grok 4.7 (xhigh)')
  expect(modelOnScreen('› Ask anything\n  gpt-5.5 high · 98% context left')).toBe('gpt-5.5 high')
  expect(modelOnScreen('  ▸ ~/repo   ◇ Opus 5.5·1M·high')).toBe('Opus 5.5')
  expect(modelOnScreen('$ ls\nREADME.md')).toBe(undefined)
  expect(shortModel('claude-haiku-5-5')).toBe('haiku 5.5')
  expect(shortModel('claude-opus-5-5[1m]')).toBe('opus 5.5')
})

test('the fan: rounded ends, branches every third row, the lead at the centre', async () => {
  const one = fanout(1)
  expect([one.lead, one.rows, one.trunk(1), one.trunk(2)]).toEqual([1, 5, '─', ' '])
  const three = fanout(3)
  expect(three.lead).toBe(4)
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(three.trunk).join('')).toBe(' ╭││┼││╰  ')
  const two = fanout(2)
  expect([two.lead, two.rows]).toEqual([3, 7])
  expect([0, 1, 2, 3, 4, 5].map(two.trunk).join('')).toBe(' ╭│┤╰ ')
})

test('activity: joins, finishes with how long they took, approvals and reads', async () => {
  const base = member({ id: 'm', state: 'working', since: 1_000 })
  expect(chronicle([], [base], 5_000)).toEqual({
    beats: [{ at: 5_000, who: 'm', kind: 'join', text: 'joined as herdr · grok, working' }],
    patches: { m: { stateAt: 5_000, since: 5_000 } },
  })
  expect(chronicle([base], [{ ...base, state: 'reply' }], 81_000).patches).toEqual({ m: { stateAt: 81_000, took: 80_000 } })
  expect(chronicle([base], [{ ...base, state: 'reply' }], 81_000).beats[0]).toEqual({ at: 81_000, who: 'm', kind: 'reply', text: 'finished in 1m 20s · reply ready' })
  expect(chronicle([{ ...base, state: 'reply' }], [{ ...base, state: 'idle' }], 0).beats[0]!.text).toBe('answer read by lead')
  expect(chronicle([base], [{ ...base, state: 'blocked' }], 0).beats[0]!.kind).toBe('block')
  expect(chronicle([{ ...base, state: 'idle' }], [base], 0)).toEqual({ beats: [{ at: 0, who: 'm', kind: 'work', text: 'took a new task' }], patches: { m: { stateAt: 0, since: 0 } } })
  expect(chronicle([base], [base], 9).beats).toEqual([])
  expect([dur(800), dur(80_000), dur(7_500_000)]).toEqual(['1s', '1m 20s', '2h 5m'])
})

test('a member woken by the lead takes that message as its task; an older one or a protocol message does not', async () => {
  const idle = member({ id: 'm', state: 'idle', role: 'map the hooks', stateAt: 50 })
  const work = { ...idle, state: 'working' as const }
  const say = (at: number, text: string, to = 'm') => ({ at, from: 'lead', to, text })
  expect(chronicle([idle], [work], 90, [say(10, 'map the hooks'), say(60, 'count handlers per event'), say(70, 'other', 'x')]).patches.m!.role).toBe('count handlers per event')
  expect(chronicle([idle], [work], 90, [say(10, 'before it stopped')]).patches.m!.role).toBeUndefined()
  expect(chronicle([idle], [work], 90, [say(60, '{"type":"shutdown_request"}')]).patches.m!.role).toBeUndefined()
  expect(chronicle([{ ...idle, state: 'blocked' }], [work], 90, [say(60, 'yes, go ahead')]).patches.m!.role).toBeUndefined()
})

test('FOCUS wraps a task between words, splits a word too long for a line, and ends a cut one in …', async () => {
  expect(wrapCells('List every hook event that register.tsx registers', 20)).toEqual(['List every hook', 'event that', 'register.tsx regist…'])
  expect(wrapCells('abcdefghij klm', 4)).toEqual(['abcd', 'efgh', 'ij …'])
  expect(wrapCells('훅 이벤트를 모두 나열', 10)).toEqual(['훅', '이벤트를', '모두 나열'])
  expect(wrapCells('short', 20)).toEqual(['short'])
})

test('context gauge: cells filled by share, colour by how full', async () => {
  expect(gauge(42, 5)).toEqual({ on: '▰▰', off: '▱▱▱', level: 'calm' })
  expect(gauge(70, 4).level).toBe('filling')
  expect(gauge(96, 4)).toEqual({ on: '▰▰▰▰', off: '', level: 'full' })
  expect([kTokens(840), kTokens(42_300), kTokens(1_000_000)]).toEqual(['840', '42k', '1M'])
})

test('an unread answer goes stale and stops pulling current; busy counts work held', async () => {
  const reply = member({ state: 'reply', stateAt: 0 })
  expect(isStale(reply, STALE_MS - 1)).toBe(false)
  expect(flowOf(reply, STALE_MS - 1).dir).toBe('in')
  expect(isStale(reply, STALE_MS)).toBe(true)
  expect(flowOf(reply, STALE_MS)).toEqual({ hot: false })
  expect(busyCount([member({ state: 'working' }), member({ state: 'blocked' }), reply])).toBe(2)
  // No state clock (an older version wired it): counted from when it joined.
  expect(isStale(member({ state: 'reply', addedAt: 0 }), STALE_MS)).toBe(true)
  expect(flowOf(member({ state: 'reply', addedAt: 0 }), STALE_MS)).toEqual({ hot: false })
  expect([cells('grok·p2'), cells('리뷰어'), cells('a🧩')]).toEqual([7, 6, 3])
})

test('text is cut by terminal cells, so Hangul never spills past the pane', async () => {
  const task = '[상태 조사, owner 요청] Please reply briefly: what changed'
  const cut = oneLine(task, 30)
  expect(cells(cut)).toBeLessThanOrEqual(30)
  expect(cut).toBe('[상태 조사, owner 요청] Pleas…')
  expect(oneLine('리뷰어', 6)).toBe('리뷰어')
  expect(cells(padCells('리뷰어', 8))).toBe(8)
})

test('a peer address finds its session by name, socket or id, the freshest first', async () => {
  const files = [
    { file: '1.json', name: 'finpilot-89', sessionId: 'a', status: 'idle', updatedAt: 1 },
    { file: '2.json', name: 'finpilot-89', sessionId: 'b', status: 'busy', updatedAt: 2, messagingSocketPath: '/run/s/2.sock' },
  ]
  expect(sessionFor(files, 'finpilot-89')?.file).toBe('2.json')
  expect(sessionFor(files, 'uds:/run/s/2.sock')?.file).toBe('2.json')
  expect(sessionFor(files, 'a')?.file).toBe('1.json')
  expect(sessionFor(files, 'nobody')).toBeUndefined()
  const m = member({ kind: 'peer', state: 'idle' })
  expect(fromSession(m, files[1], ['1.json', '2.json'])).toBe('working')
  expect(fromSession(m, undefined, [])).toBe('idle') // never found: unknown, left alone
  expect(fromSession({ ...m, session: '2.json' }, undefined, ['1.json'])).toBe('done')
  expect(fromSession({ ...m, session: '2.json', state: 'blocked' }, undefined, ['2.json'])).toBe('blocked')
})

test('a light sweeps over a busy name, rests between passes, and splits the name around itself', async () => {
  expect([0, 1, 4, 5, 12, 13].map(t => shineAt(5, t))).toEqual([0, 1, 4, -1, -1, 0])
  expect(shineAt(5, 0, 2)).toBe(2)
  expect(shineRuns('grok·p2', 3)).toEqual([{ t: 'gr', v: 0 }, { t: 'o', v: 1 }, { t: 'k', v: 2 }, { t: '·', v: 1 }, { t: 'p2', v: 0 }])
  expect(shineRuns('grok', -1)).toEqual([{ t: 'grok', v: 0 }])
})

test('a row never runs past the pane: the span at the edge is clipped, the rest dropped', async () => {
  const row = [{ t: 'busy    ' }, { t: '▱'.repeat(10) }, { t: '  0/1 members · 7 handoffs · last event 21s ago' }]
  const fit = fitRow(row, 40)
  expect(fit.map(s => s.t).join('')).toBe('busy    ▱▱▱▱▱▱▱▱▱▱  0/1 members · 7 han…')
  expect(cells(fit.map(s => s.t).join(''))).toBe(40)
  expect(fitRow([{ t: 'ab' }, { t: 'grok·p2', pick: true }, { t: 'x' }], 10, 4).map(s => s.t)).toEqual(['ab', 'grok'.slice(0, 3) + '…'])
  expect(fitRow(row, 200)).toEqual(row)
})

test("background work: a Claude footer's counts, the notifications that end a task, a brief read from a file", async () => {
  expect(jobsOnScreen('reply\n  ▸ ~/repo   ◆ main\n  ⏵⏵ bypass permissions on · 1 shell, 1 monitor · esc to interrupt · ↓ to manage\n')).toBe('1 shell, 1 monitor')
  expect(jobsOnScreen('  ⏵⏵ bypass permissions on · 2 shells · ← 3 agents · ↓ to manage')).toBe('2 shells, 3 agents')
  expect(jobsOnScreen('ran 1 shell command\n\n  ⏵⏵ bypass permissions on (shift+tab to cycle)')).toBeUndefined()
  // A shell beside a cron: one count for both kinds; and a footer without the `↓ to manage` hint still counts.
  expect(jobsOnScreen('x\n  ⏵⏵ bypass permissions on · 2 background tasks · ↓ to manage')).toBe('2 background tasks')
  expect(jobsOnScreen('x\n  ⏵⏵ bypass permissions on · 1 shell')).toBe('1 shell')
  const n = (id: string, rest: string) => `<task-notification>\n<task-id>${id}</task-id>\n<tool-use-id>t</tool-use-id>\n${rest}\n</task-notification>`
  // A monitor's event carries no ending status; it must not borrow the next notification's.
  expect(endedTasks(`${n('m1', '<event>ERROR x</event>')}\n${n('b1', '<status>completed</status>')}`)).toEqual([{ id: 'b1', failed: false }])
  expect(endedTasks(n('b2', '<status>failed</status><summary>exit code 1</summary>'))).toEqual([{ id: 'b2', failed: true }])
  expect(herdrCalls(`S=/tmp/x; herdr agent prompt aez3806-spec3 "$(cat "$S/spec3.md")" 2>/dev/null`)).toEqual([
    { verb: 'prompt', target: 'aez3806-spec3', text: '$(cat /tmp/x/spec3.md)', brief: '/tmp/x/spec3.md', wait: false },
  ])
  // A path the shell fills at runtime is no brief to read.
  expect(herdrCalls(`herdr agent prompt x "$(cat $D/b.md)"`)[0]?.brief).toBeUndefined()
  // The lead's own background work neither keeps the team busy nor stands it down.
  expect(busyCount([member({ kind: 'job', state: 'working' }), member({ state: 'reply' })])).toBe(0)
})

test('scheduled prompts: a one-shot fires at the time its fields fix; the team list holds the lead and its herdr members, soonest first', async () => {
  const now = new Date(2026, 9, 15, 9, 0).getTime()
  expect(oneShotAt('30 14 15 10 *', now)).toBe(new Date(2026, 9, 15, 14, 30).getTime())
  // Feb 28 has passed this year: next year's.
  expect(oneShotAt('30 14 28 2 *', now)).toBe(new Date(2027, 1, 28, 14, 30).getTime())
  expect(oneShotAt('*/5 * * * *', now)).toBeUndefined()
  expect(oneShotAt('0 9 * * 1-5', now)).toBeUndefined()
  const cron = (id: string, fireAt?: number) => ({ id, recurring: true, prompt: id, fireAt })
  const boards = [
    { session: 'me', pane: 'wN:p1', at: now, crons: [cron('mine', 300)] },
    { session: 's2', pane: 'wN:p2', at: now, crons: [cron('member', 100)] },
    { session: 's3', pane: 'wX:p9', at: now, crons: [cron('stranger', 50)] },
    { session: 's4', pane: 'wN:p4', at: now, crons: [cron('gone member', 10)] },
  ]
  const members = [member({ id: 'herdr:wN:p2', pane: 'wN:p2', state: 'working' }), member({ id: 'herdr:wN:p4', pane: 'wN:p4', state: 'done' })]
  expect(plansOf(boards, 'me', members).map(p => [p.who, p.id])).toEqual([
    ['herdr:wN:p2', 'member'],
    ['lead', 'mine'],
  ])
  // A pane whose session herdr names takes only that session's board: one that started over leaves the old board out.
  expect(plansOf(boards, 'me', [member({ id: 'herdr:wN:p2', pane: 'wN:p2', sid: 's9' })]).map(p => p.id)).toEqual(['mine'])
})

test("an agent's own status: waiting on its own work is still work; stopped is done, not failed", async () => {
  expect(fromAgent('waiting')).toBe('working')
  expect(fromAgent('killed')).toBe('done')
  expect(fromAgent('failed')).toBe('failed')
  expect(fromAgent('idle')).toBe('idle')
})

test('a command as its shape: syntax, herdr verbs and flags stay; names, paths, panes, numbers and words go', async () => {
  expect(shapeOf(`ACME_DIR=/srv/acme; herdr agent prompt wN:p2 "ACME-4521 결제 스펙 검토: $ACME_DIR/spec.md" 2>/dev/null`)).toBe(
    `V1=<path>; herdr agent prompt <pane> "<words> $V1<path>" 2>/dev/null`,
  )
  expect(shapeOf(`deploy_acme() { herdr agent prompt "$1" "$2" --wait --timeout 180000; }; deploy_acme MEMBER1 "fix the billing bug"`)).toBe(
    `<words>() { herdr agent prompt "$1" "$2" --wait --timeout <n>; }; <words> MEMBER1 "<words>"`,
  )
  expect(shapeOf(`herdr pane run PANE1 'claude-yolo "Read ~/work/brief.md and do it"'`)).toBe(`herdr pane run PANE1 'claude-yolo "<words> <path> <words> do <words>"'`)
})

test("a member's permission mode, one word whatever its CLI calls it: from its launch flags, or a footer that says it", async () => {
  expect(modeOfArgs('claude', ['--dangerously-skip-permissions', '--resume', 'x'])).toBe('bypass')
  expect(modeOfArgs('claude', ['--permission-mode', 'acceptEdits'])).toBe('accept edits')
  expect(modeOfArgs('claude', ['--permission-mode=plan'])).toBe('plan')
  // No flag: its settings decide, and its footer tells.
  expect(modeOfArgs('claude', ['--resume', 'x'])).toBeUndefined()
  expect(modeOfArgs('codex', ['--dangerously-bypass-approvals-and-sandbox'])).toBe('bypass')
  expect(modeOfArgs('codex', ['--full-auto'])).toBe('auto')
  expect(modeOfArgs('codex', ['-a', 'never', '-s', 'danger-full-access'])).toBe('bypass')
  expect(modeOfArgs('codex', ['-a', 'on-request'])).toBe('asks')
  // No flag: the CLI's config decides (modeOfConfig), else it is shown as default.
  expect(modeOfArgs('codex', [])).toBeUndefined()
  expect(modeOfArgs('grok', ['--always-approve'])).toBe('bypass')
  expect(modeOfArgs('grok', [])).toBeUndefined()
  expect(modeOfConfig('grok', '[cli]\nchannel = "unified"\n\n[[marketplace.sources]]\nname = "x"\n\n[ui]\nyolo = false\npermission_mode = "always-approve"\n')).toBe('bypass')
  expect(modeOfConfig('grok', '[ui]\nyolo = true\n')).toBe('bypass')
  expect(modeOfConfig('grok', '[ui]\ncompact_mode = false\n')).toBeUndefined()
  expect(modeOfConfig('codex', 'approval_policy = "never"\nsandbox_mode = "danger-full-access"\n[projects."/x"]\ntrust_level = "trusted"\n')).toBe('bypass')
  expect(modeOfConfig('codex', 'approval_policy = "on-request"\n')).toBe('asks')
  expect(modeOfConfig('codex', '[projects."/x"]\napproval_policy = "never"\n')).toBeUndefined()
  expect(modeOfArgs('devin', ['--permission-mode', 'bypass'])).toBe('bypass')
  expect(modeOfArgs('gemini', ['--approval-mode', 'auto_edit'])).toBe('accept edits')
  expect(modeOfArgs('gemini', ['--yolo'])).toBe('bypass')
  expect(modeOnScreen('claude', 'x\n  ⏵⏵ bypass permissions on (shift+tab to cycle) · ← for agents')).toBe('bypass')
  expect(modeOnScreen('claude', 'x\n  ⏵⏵ accept edits on · 1 shell · ↓ to manage')).toBe('accept edits')
  expect(modeOnScreen('claude', 'x\n  ⏸ plan mode on (shift+tab to cycle)')).toBe('plan')
  expect(modeOnScreen('claude', 'x\n  ? for shortcuts')).toBe('default')
  expect(modeOnScreen('claude', 'a dialog is open')).toBeUndefined()
  expect(modeOnScreen('devin', 'SWE-2 Flash Medium · bypass                    167k (64%)')).toBe('bypass')
})

test('the layout: the urgent first and the finished last, newest first; a tail branch for the folded; finished members leave in time', async () => {
  const at = (state: Member['state'], id: string, addedAt: number, stateAt?: number) => member({ id, name: id, state, addedAt, stateAt })
  const list = [at('done', 'old', 0, 10), at('working', 'w', 1), at('reply', 'r', 2), at('blocked', 'b', 3), at('idle', 'i', 4), at('failed', 'new', 5, 20)]
  expect(byUrgency(list).map(m => m.id)).toEqual(['b', 'w', 'r', 'i', 'new', 'old'])
  // Two members and a tail: the tail is the trunk's last branch, one row under them.
  const fan = fanout(2, [true, true], true)
  expect(fan.trunk(1)).toBe('╭')
  expect(fan.trunk(7)).toBe('╰')
  expect(fan.rows).toBeGreaterThanOrEqual(8)
  const now = FINISHED_MS + 1000
  const job = member({ id: 'job:b1', kind: 'job', state: 'done', addedAt: 0, stateAt: now - JOB_FINISHED_MS - 1 })
  const parent = member({ id: 'herdr:wN:p2', state: 'done', addedAt: 0, stateAt: 0 })
  const child = member({ id: 'grok:c1', kind: 'subagent', parent: 'herdr:wN:p2', state: 'working', addedAt: 0 })
  const fresh = member({ id: 'herdr:wN:p3', state: 'done', addedAt: 0, stateAt: now - 1000 })
  const focused = member({ id: 'herdr:wN:p4', state: 'failed', addedAt: 0, stateAt: 0 })
  expect(finishedToDrop([job, parent, child, fresh, focused], now, 'herdr:wN:p4').map(m => m.id)).toEqual(['job:b1'])
  expect(progressOf('Writing parser tests', 'Map callers', 'map every caller')).toBe('Writing parser tests')
  expect(progressOf('Map callers', 'Map callers', 'x')).toBeUndefined()
})

const CLAUDE_ASK = `────────────────────────────────────────
 Bash command
 ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌
   python3 -c "print(42)"
   Run a Python one-liner

 Do you want to proceed?
 ❯ 1. Yes
   2. Yes, and don't ask again for: python3 *
   3. Yes, and switch to auto mode · auto mode handles these prompts for you
   4. No

 tab to amend · esc to cancel`
const CODEX_ASK = `Would you like to run the following command?
$ rm -rf build
› 1. Yes, proceed (y)
  2. Yes, and don't ask again for this command (a)
  3. No, and tell Codex what to do differently (esc)`

test("a member's permission question, read off its screen; approve presses the plain yes once, deny presses no", async () => {
  const q = questionOnScreen(`● 42\n${CLAUDE_ASK}`)!
  expect(q.text).toContain('python3 -c "print(42)"')
  expect(q.text).toContain('Do you want to proceed?')
  expect(q.text).not.toContain('╌')
  // A command that prints a rule cannot pass for the frame's top: the question reads as possibly cut, and nothing above it is hidden.
  const spoof = `────────────────────────────────────────
 Bash command
   rm -rf ~/important
   echo
 ────────────────────
   echo harmless

 Do you want to proceed?
 ❯ 1. Yes
   2. No`
  const sq = questionOnScreen(spoof)!
  expect(sq.cut).toBe(true)
  expect(sq.text).toContain('rm -rf ~/important')
  expect(q.options.map(o => o.n)).toEqual(['1', '2', '3', '4'])
  expect(answerKeys(q, 'approve')).toEqual(['1'])
  expect(answerKeys(q, 'deny')).toEqual(['4'])
  expect(q.cut).toBe(false)
  // Claude Code's never-ask-again option, with its curly apostrophe, is never the answer; nor is auto mode.
  expect(answerKeys({ text: '', cut: false, options: [{ n: '2', label: 'Yes, and don’t ask again for: python3 *', selected: false }, { n: '3', label: 'Yes, and switch to auto mode', selected: false }] }, 'approve')).toBeUndefined()
  const c = questionOnScreen(CODEX_ASK)!
  expect(c.text).toContain('$ rm -rf build')
  // No frame top in sight: it may be cut, and the lead may not approve it.
  expect(c.cut).toBe(true)
  expect(answerKeys(c, 'approve')).toEqual(['1'])
  expect(answerKeys(c, 'deny')).toEqual(['3'])
  // Never the option that stops asking.
  expect(answerKeys({ text: '', cut: false, options: [{ n: '1', label: "Yes, and don't ask again", selected: true }] }, 'approve')).toBeUndefined()
  // An update prompt is no permission question.
  expect(questionOnScreen('› 1. Update now (runs `npm install -g @openai/codex`)\n  2. Skip\n  3. Skip until next version')).toBeUndefined()
  expect(answerKeys({ text: '', cut: false, options: [{ n: '1', label: 'Yes', selected: true }] }, 'deny')).toEqual(['esc'])
})
