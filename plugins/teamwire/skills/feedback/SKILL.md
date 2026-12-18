---
name: feedback
description: >
  Report a teamwire problem or idea to its maintainer as a GitHub issue that holds only what helps fix teamwire: versions, the symptom, and command shapes with every name, path and task replaced. Posts only after the user approves the draft.
  Triggers: "teamwire 피드백 남겨줘", "teamwire가 팀원을 못 잡았어 알려줘", "teamwire 개선 의견 보내줘" / "send teamwire feedback", "report a teamwire bug".
  Not for: problems in herdr, Claude Code or a member agent itself, or anything outside the teamwire pane.
---

# /teamwire:feedback — a teamwire report with nothing private in it

> **One line**: read what teamwire saw, write a report about teamwire alone, show it, and post it as an issue on devicki/dev-toolkit after the user says yes.

## Hard rules
1. The report is about teamwire only. It never says which project, product, repository, client or company the work was for, nor whether the work is company or personal.
2. Leave out, or replace with a placeholder: names of people, teams, projects, products, repositories, branches, hosts, workspaces and accounts; ticket or issue keys (`ABC-123`); file paths; URLs other than teamwire's repository; emails, tokens and keys; the text of any task, brief, prompt, reply or code; member names (`<member-1>`, `<member-2>`, in order of appearance). When unsure, leave it out.
3. Keep the shape. herdr and `delegate.py` subcommands, flags, quoting, `$VAR`, `$(…)`, loops, functions, pipes and redirections stay as written; each word inside them that names something becomes a placeholder: `<member-1>`, `<pane>`, `<tab>`, `<workspace>`, `<path>`, `<brief file>`, `<task text>`.
4. Never paste the evidence, not even a part. It is raw and private.
5. Post nothing until the user has read the whole draft and said yes. The repository is public: say so.
6. Reply in the user's language; write the issue in English.

## Step 1: what went wrong
From the user's words and the conversation: what the pane showed, what they expected, and roughly when. Ask one short question only if you cannot tell what went wrong.

## Step 2: evidence
Call the deferred tool `mcp__teamwire__feedback_evidence` (load it with ToolSearch `select:mcp__teamwire__feedback_evidence`). Find the member, the state and the lead's command that matter: a handoff whose line says `read: nothing` is the usual sign of a handoff teamwire missed. Run `herdr --version` when herdr is involved. If the tool is not there, teamwire is not loaded in this session: say so and stop.

## Step 3: draft
Title: `teamwire: <the symptom in a few words>`.

````markdown
**teamwire** <version> · **Claude Code** <version> · **herdr** <version or n/a> · **OS** <linux | macos | windows>

### What happened
<what the pane showed, in teamwire's words: states, badges, roles, counts>

### Expected
<what should have shown>

### Command shape
```sh
<the lead's command, every name replaced by rule 3>
```
teamwire read: <the evidence's `read:` line for it, replaced the same way>

### Steps to reproduce
1. <with placeholders>

### Notes
<anything else that helps fix teamwire; leave the section out when there is none>
````

## Step 4: check, then ask
Read the draft again against rule 2, line by line. Then show the user:
- the whole title and body;
- what you replaced or left out, by kind (paths, member names, task text), never the values;
- the GitHub account it will post as (`gh api user --jq .login`), and that devicki/dev-toolkit is public.

Ask for a yes. Change the draft as the user asks and show it again.

## Step 5: post
After a yes, write the body to a temporary file and run:

```sh
gh issue create --repo devicki/dev-toolkit --label teamwire-feedback --title "<title>" --body-file <file>
```

If the label is refused, run it again without `--label`. If `gh` is missing or not signed in, give the user the draft and `https://github.com/devicki/dev-toolkit/issues/new?labels=teamwire-feedback` to post it themselves. Reply with the issue URL.
