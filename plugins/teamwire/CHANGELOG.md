# teamwire 플러그인 변경 이력

## 0.1.29
- FOCUS를 패널 맨 아래(COMMS 다음, 단축키 줄 위)로 옮김: 팀원 FOCUS와 예약 FOCUS가 같은 자리에서 바뀌어 헷갈린다는 피드백 반영. 위쪽 섹션(배선도, SCHEDULED, ACTIVITY, COMMS)은 제자리에 있고 누른 항목의 상세만 아래에서 바뀜. 패널이 짧을 때 자리는 지금처럼 FOCUS가 먼저 받음

## 0.1.28
- 승인 대행 안전장치 보강(보안 리뷰 반영): 질문 위쪽을 숨겨 승인을 속이는 것을 막음
  - 질문 영역의 맨 위는 첫 칸에서 시작하는 실선(또는 상자 모서리)만 인정. 대화창 안의 내용은 들여쓰기되므로, 명령이 출력한 실선이 맨 위로 오인되지 않음
  - 질문 영역 안에 실선 같은 줄이 또 있으면 잘렸을 수 있다고 보고 대신 승인하지 않음
  - 질문에서 어떤 줄도 지우지 않음. 구분선만 있는 줄은 `---`로 남김

## 0.1.27
- 팀원 승인은 팀장이
  - 팀장이 맡긴 일을 하던 herdr 팀원이 권한 질문(승인창)에서 멈추면, teamwire가 화면에서 질문을 읽어 맡긴 일과 함께 팀장 대화에 한 번 알림(`$.prompt.submit`, 2초 폴링과 팀장 턴 종료 때. 도구 훅 안에서는 그 턴을 기다리게 되어 보내지 않음)
  - 팀장은 도구 `answer_member`로 답함. `approve`는 "이번 한 번 허용" 선택지만 누르고 "다시 묻지 않기"는 절대 고르지 않음. `deny`는 No(없으면 esc)
  - 누르기 직전에 질문을 다시 읽고, 질문이 없으면 아무것도 누르지 않음
  - ACTIVITY에 `approved by lead: …`로 기록
  - 도구 호출은 팀장 세션의 권한 확인을 거침
  - `TEAMWIRE_LEAD_APPROVES=0`이면 끔
- 팀 현황 도구 `team_status`: 팀장이 팀원 상태, 권한 모드, 맡긴 일, 지금 하는 일, 백그라운드 작업, 기다리는 질문, 팀 예약을 읽음
- FOCUS에 팀원이 기다리는 질문(`waits on`) 표시
- SCHEDULED의 프롬프트를 누르면 FOCUS에 주인, 반복 방식과 다음 실행, 프롬프트 전문을 펼침(다시 누르면 닫힘)
- FOCUS의 "press N to close"가 화면에 그려진 순서의 번호를 가리키도록 수정
- 승인 대행 안전장치(보안 리뷰 반영)
  - 질문은 대화창 맨 위(실선·상자 모서리)까지 통째로 읽고, 맨 위가 안 보이면 잘렸을 수 있다고 보고 대신 승인하지 않음
  - 알림 안의 코드펜스(```)는 지워 질문이 알림 형식을 벗어나지 못함
  - `answer_member`는 팀원이 실제로 승인 대기(blocked) 중이고, 화면의 질문이 팀장에게 보여 준 질문과 같을 때만 누름. 다르면 새 질문을 돌려주고 아무것도 누르지 않음
  - 누르는 선택지는 정확히 `Yes`·`Yes, proceed`(한 번 허용)와 `No`·`No, and tell … (esc)`(거부)만
- 권한 모드: 실행 옵션에 권한이 없으면 CLI의 설정 파일에서 읽음. grok `~/.grok/config.toml`의 `[ui] permission_mode`·`yolo`, Codex `~/.codex/config.toml`의 `approval_policy`·`sandbox_mode`. 이 머신의 grok처럼 설정이 `always-approve`이면 옵션 없이 띄워도 `bypass`로 표시(이전에는 `default`로 잘못 표시)

## 0.1.26
- Claude 팀원이 백그라운드 셸과 예약(cron)을 함께 가지면 화면 하단이 `2 background tasks`로 묶어 표시하는데, 이를 못 읽어 백그라운드 작업 중인 팀원이 REPLY READY로 보이던 문제 수정(데모에서 발견). 이제 `N background tasks`도 백그라운드 작업으로 읽어 WORKING을 유지하고 `bg 2 background tasks`로 표시. 예약만 있을 때는 Claude가 아무것도 표시하지 않으므로, 이 문구가 보이면 실제로 도는 작업이 있다는 뜻
- 화면 하단 줄을 찾는 기준을 넓힘: `↓ to manage` 안내가 없는 경우에도 모드 표시(`⏵⏵`, `⏸`)나 `for shortcuts`, `esc to interrupt`가 있는 줄이면 읽음

## 0.1.25
화면 개편(Fable 5.2 리뷰 3·4위):
- 팀원을 급한 순서로 배치: NEEDS YOU → WORKING → REPLY → IDLE. 숫자키 `1`~`9`도 그려진 순서를 따름
- 끝난 팀원은 줄기 끝 한 줄로 접음: `╰─┄┄ ✓ api-check · × lint · + 6 more · c clears`. 이름을 누르면 FOCUS가 열림
- 끝난 팀원은 10분 뒤, 팀장의 백그라운드 작업은 2분 뒤 자동으로 목록에서 빠짐. FOCUS 중인 팀원과 일하는 자식이 있는 부모는 남음. 빠진 팀원의 이름은 ACTIVITY·COMMS에 계속 이름으로 나옴
- 맡은 일 줄에 지금 하는 일 표시: `now: …`는 엔진의 진행 요약(`$.agent.list()` label). 도구 호출·모델 요청·진행 변화가 5분 넘게 없으면 산호색 `quiet 6m`. FOCUS에도 `now`
- 시간·사용량은 오른쪽 정렬, 이름은 24칸까지
- ORCHESTRATION 머리에 팀의 예약 작업 수 `◷ 2 scheduled`. SCHEDULED 섹션이 자리를 못 받아도 보임

## 0.1.24
- 팀원의 권한 모드 표시: herdr 팀원 정보 줄 끝에 실행 권한을 한 단어로 보여 줌
  - CLI마다 다른 "모두 허용" 모드는 `bypass`(산호색)로 통일: Claude `--dangerously-skip-permissions`, Codex `--dangerously-bypass-approvals-and-sandbox`/`--yolo`/`-a never -s danger-full-access`, Grok `--always-approve`, Devin `--permission-mode bypass`, Gemini `--yolo`
  - 나머지는 `accept edits`, `plan`, `auto`, `default`, Codex `--full-auto`는 `auto`
  - 출처는 herdr `pane process-info`의 실행 옵션. 에이전트 자신의 프로세스만 팀원당 한 번 읽고 모드만 남기며, MCP 서버 인자(토큰이 있을 수 있음)는 읽지 않음
  - Claude Code·Devin은 실행 중 모드가 바뀔 수 있어 화면 하단(`bypass permissions on`, `· bypass`)을 우선
  - FOCUS에도 표시
- 팀장 자신의 모드를 상단 칩에 표시(`◆ LEAD · IDLE · BYPASS`), 엔진 상태 `engine.mode`에서 읽음

## 0.1.23
신뢰성 개선(Fable 5.2 리뷰 반영):
- NEEDS YOU가 믿을 만해짐
  - 에이전트의 `waiting`(자기 백그라운드 작업이나 자식 에이전트를 기다리는 중)을 더 이상 NEEDS YOU로 보지 않음
  - 사람이 답해야 하는 요청(`approver: person`)이 1.5초 넘게 열려 있을 때만 NEEDS YOU. auto 모드 분류기가 바로 처리하는 요청은 뜨지 않음
  - 병렬 호출 중 하나가 끝나도 남은 요청이 있으면 유지
  - NEEDS YOU는 알림 바의 한 줄로 고정되어 다른 토스트에 밀리지 않음
- 끝나지 않던 팀원
  - Workflow 에이전트는 자기 턴이 끝날 때 DONE/FAILED
  - 에이전트 목록에서 두 번 연속 빠진 서브에이전트·팀원은 DONE
  - 백그라운드로 넘어간 에이전트(`async_launched`)를 DONE으로 보지 않음
  - 멈춘(`killed`) 에이전트는 FAILED가 아니라 DONE
  - 끝난 herdr 팀원의 grok 서브에이전트도 함께 DONE
- herdr
  - 거부된 명령은 팀원을 만들거나 답을 읽은 것으로 처리하지 않음: 일 맡기기는 명령이 실제로 허용된 뒤(`tool.run`)에 반영
  - herdr 목록에서 한 번 빠진 것은 무시하고 두 번 연속일 때만 사라진 것으로 봄
  - 백그라운드 작업을 남기고 쉬는 Claude 팀원은 REPLY가 아니라 WORKING 유지(쉬는 순간 화면 하단을 바로 읽음)
- 알림 정리
  - 작업 종료 알림은 그 사이에 일한 팀원만 세고, 팀장이 기다린 에이전트 하나뿐이면 토스트 생략
  - 답 준비 토스트는 패널이 보이거나 팀장이 그 팀원을 기다리는 중이면 생략
  - 상태줄은 일하는 팀원이나 기다리는 답이 있을 때만
- 부하
  - 끝난 팀원만 남으면 해당 종류의 폴링을 멈춤
  - 모델을 못 알아보는 CLI의 화면 하단 읽기는 5번에서 멈춤
  - 폴링이 겹치지 않음
  - 화면에 없으면 애니메이션을 멈춤
  - 승인 추적 목록이 쌓이지 않음
- 피드백
  - 증거를 코드에서 먼저 가림: 팀원·pane은 번호(`<member-1>`), 변수는 `$V1`, 경로·숫자·작업 문장은 자리표시자, 사람이 만든 에이전트 타입은 `<agent-type>`, 남은 자격 증명은 `$.session.redact`
  - 스킬은 올릴 파일을 먼저 만들어 그대로 보여 주고 그 파일을 올림
  - 같은 이슈가 있는지 먼저 찾고, teamwire가 안 떠 있어도 버전과 증상만으로 보고 가능

## 0.1.22
- 팀의 예약 작업을 한눈에: 새 SCHEDULED 목록이 팀장 자신과 herdr 팀원들의 예약 작업(CronCreate, `/loop`, ScheduleWakeup)을 실행이 가까운 순으로 보여 줌. `주인 · every 5 minutes · next 14:30 · 프롬프트`, 한 번만 도는 것은 `once · next 14:45`
- 동작 방식: 세션마다 teamwire가 자기 예약을 플러그인 저장소(`$.store`, 사용자의 세션들이 함께 쓰는 JSON 파일)의 `board:<세션 id>`에 올림. 소스는 CronCreate/CronDelete와 턴 끝의 `classic.Stop` `session_crons`. 세션이 끝나면 보드를 내리고, 일주일 동안 갱신이 없는 보드는 지움. 팀장은 herdr가 알려 주는 팀원 pane의 세션 id(`agent_session`)로 보드를 찾으며, 모르면 pane으로 찾음. 같은 pane에서 새로 시작한 세션은 이전 보드를 물려받지 않음
- 예약 작업이 실행되면 ACTIVITY에 `scheduled prompt fired: …`로 남음

## 0.1.21
- 팀장의 백그라운드 작업 표시: 백그라운드로 실행한(또는 Ctrl+B로 보낸) Bash와 Monitor가 `background · shell` / `background · monitor` 팀원으로 팀장에게 붙음(선 `╌╌╌`/`╍╍╍`). 이름은 description, 맡은 일은 명령. 작업 알림, `TaskStop`, 턴이 끝날 때 받는 실행 중 작업 목록(`classic.Stop`의 `background_tasks`)으로 DONE/FAILED가 됨. 놓친 작업은 그 목록에서 합류. 이것만으로는 패널을 열거나 토스트·상태줄·`team stood down`을 띄우지 않음
- herdr의 Claude 팀원이 돌리는 백그라운드 작업 표시: 화면 하단(`1 shell, 1 monitor · ← 2 agents · ↓ to manage`)을 10초마다 읽어 맡은 일 줄 끝에 `bg 1 shell, 1 monitor, 2 agents`로 보여 줌. FOCUS에도 표시
- 피드백 받기: 스킬 `teamwire:feedback`("teamwire 피드백 남겨줘")과 도구 `feedback_evidence`. 에이전트가 teamwire가 본 것(팀원, ACTIVITY, 팀장이 herdr를 부른 최근 명령 20개와 각 명령에서 읽은 것. 못 읽었으면 `nothing`)을 읽고, 프로젝트·회사·개인 정보와 이름·경로·작업 내용을 빼고 명령 형태만 남긴 보고서를 써서, 사용자 승인 후 devicki/dev-toolkit에 `teamwire-feedback` 라벨 GitHub 이슈로 올림
- `"$(cat brief.md)"`로 맡기면 역할이 비던 문제 수정: brief 파일의 첫 줄을 역할로 읽음(아직 없으면 2초마다 다시 읽음)
- `c clear finished`가 안 읽은 답(REPLY)도 지움. 일하는 중이거나 NEEDS YOU인 팀원만 남김

## 0.1.20
- 답을 낸 팀원(REPLY READY)의 탭이나 pane을 팀장이 닫으면 REPLY로 계속 남아 `c clear finished`로도 안 지워지던 문제 수정: herdr 목록에서 사라진 팀원은 일하던 중일 때만 DONE으로 바꿨음. 이제 REPLY나 IDLE이었어도 목록에서 사라지면 DONE(실패였으면 FAILED 유지)이 되어 지울 수 있음
- 역할 문구에 같은 명령이 정한 변수를 채움: `S=…; herdr agent prompt X "배정 문서 $S/brief.md 를 읽고 …"`가 `$S` 그대로 찍히던 문제 수정. 실행 중에야 정해지는 값(`$(…)`)은 그대로 둠
- 역할이 `2>/dev/null`로 찍히던 문제 수정: 변수로 된 대상의 역할을 이름 다음 단어에서 가져올 때(`--label aez3806-spec3 2>/dev/null`) 리다이렉션을 할 일로 봤음. 이제 리다이렉션은 역할 문구와 도우미 인자(`$1..$9`)에서 빠짐

## 0.1.19
- 새 탭의 셸에 에이전트를 띄우는 명령줄로 일을 맡기면(`herdr pane run <pane> 'claude-yolo "brief를 읽고 진행해"'`) 팀원이 안 잡히던 문제 수정: 에이전트가 없는 셸 pane에 보낸 텍스트(y/n 답 같은 것)로 보고 버렸음. 이제 에이전트 CLI(`claude`, `codex`, `grok` 등과 `claude-yolo` 같은 별칭)를 할 일과 함께 띄우는 명령줄이면 일 맡기기로 보고, 그 할 일을 역할로 씀. 할 일 없이 띄우기만 하면 그대로 무시
- `herdr pane wait-output`을 팀장이 그 팀원을 기다리는 것으로 봄

## 0.1.18
- 한 명령 안에서 에이전트를 띄우고 바로 맡기는 도우미 함수(`run() { herdr agent start "$1" …; herdr agent prompt "$1" "… $2 …"; }; run r6a a.txt "$pa" & …`)의 팀원이 안 잡히던 문제 수정(0.1.17 실사용 재현에서 발견): 명령이 돌기 전에는 r6a가 herdr 목록에 없어 버려졌음. 이제 이름을 못 찾은 변수 대상은 명령이 도는 동안 들고 있다가, herdr 조회에서 새로 나타난 에이전트와 맞춰 팀원으로 잡음
- 도우미의 역할 문구에 그 호출의 인자(`$2` → `a.txt`)를 채움. `--label r6a`처럼 이름이 먼저 나온 다른 명령의 인자는 쓰지 않음

## 0.1.17
- 반복문으로 이름을 만들어 맡긴 herdr 팀원이 안 잡히던 문제 수정: `for x in a b c; do herdr agent prompt "r6$x" … ; done`처럼 대상이 `r6$x`이면 명령에 글자 그대로 적힌 pane만 찾아서 놓쳤음. 이제 반복문 값마다 이름을 채워 herdr 목록의 이름·pane과 맞춰 팀원 셋으로 잡음. herdr에 아직 없는 이름은 팀원으로 만들지 않음

## 0.1.16
- grok 서브에이전트의 줄기를 grok 노드에서 내림: 0.1.15는 가이드가 팀장 줄기 바로 옆에서 내려와 여전히 팀장이 맡긴 일처럼 보였음. 이제 부모의 상태 표시(●) 바로 아래에서 `│`가 내려가고 자식은 `├┅┅▶` / `╰┅┅▶`로 갈라지며, 자식의 이름과 정보 줄은 그만큼 들여 씀. 배지 열은 부모와 맞추고, 아주 좁은 창에서는 정렬보다 이름 네 글자를 남김

## 0.1.15
- grok의 서브에이전트를 팀장의 팀원처럼 팀장 줄기에 연결하던 표시를 고침: 이제 부모 grok 바로 아래에 붙고, 부모의 선에서 `├┄▶` / `╰┄▶`로 갈라져 나옴. 팀장 줄기는 팀장이 직접 맡긴 팀원에게만 갈라짐. 부모가 지워진 서브에이전트는 따로 섬
- grok 서브에이전트 상태를 실제 기록에 맞춤: `cancelled`(`error: "Subagent was cancelled"`)와 `error`가 있는 종료는 FAILED. 서브에이전트가 실행한 명령이 실패해도 grok은 `completed`로 기록하므로 DONE
- 같은 명령 안에서 만든 brief(here-document)를 훅이 먼저 읽어 역할이 `delegate: <이름>`으로 남던 문제 수정: 못 읽은 brief는 2초마다 다시 읽어 역할을 채움

## 0.1.14
- 한 명령 안에서 brief를 here-document로 쓰고(`cat > f <<'EOF' … EOF`) 바로 `delegate.py run`이나 `herdr agent prompt`를 실행하면 팀원이 안 잡히던 문제 수정(0.1.13 실사용 확인에서 발견): 본문의 작은따옴표(`lead's`)가 따옴표 시작으로 읽혀 뒤의 명령까지 삼켰음. 이제 명령을 나누기 전에 here-document 본문을 빼고 읽음

## 0.1.13
- grok 팀원이 직접 부른 서브에이전트도 팀원으로 표시: grok이 서브에이전트마다 남기는 `~/.grok/sessions/<cwd>/<세션>/subagents/<id>/meta.json`(시작할 때 `running`, 끝나면 `completed`)을 2초마다 읽음. 세션 id는 `herdr agent list`의 `agent_session`(herdr의 grok 연동이 알려 줌). 이름은 서브에이전트 설명, 종류 `subagent · grok`, 모델과 도구 호출 수 표시. 생길 때 부모 grok에서 연결선과 메시지가 이어짐. 팀장이 일을 맡기기 전에 같은 grok이 부른 서브에이전트는 제외. `GROK_HOME`이 있으면 그 아래를 읽음

## 0.1.12
- dstack `delegate.py run`을 백그라운드로 돌리면 grok 팀원이 1초 만에 DONE이 되고 그 뒤로 상태를 따라가지 않던 문제 수정(0.1.11 실사용 확인에서 발견): 호출 직후 조회 때 grok이 아직 `herdr agent list`에 없어서 사라진 것으로 봤음. 이제 목록에서 한 번도 못 본 팀원은 일을 맡긴 뒤 2분 동안 시작 중으로 보고 상태를 유지

## 0.1.11
- dstack `delegate.py`로 grok에 일을 맡기면 팀원이 하나도 안 잡히던 문제 수정: herdr 호출이 Python 안에서 일어나 명령에 `herdr`가 없었음. 이제 `delegate.py run`은 일 맡김(역할은 `--brief` 파일의 첫 줄, 못 읽으면 `delegate: <이름>`), `wait`는 기다림, `close`는 완료로 표시. 팀원 이름은 `--name`. `D=…/delegate.py; python3 $D …`처럼 명령 안에서 정한 변수와 `for n in 1 2 3 4`(또는 `{1..4}`) 반복문의 이름도 풀어서, 알 수 없는 이름(`$(…)`, 정하지 않은 변수)은 가짜 팀원을 만들지 않고 건너뜀
- Bash를 `run_in_background`로 돌린 herdr 호출은 팀장을 기다림 상태로 두지 않음

## 0.1.10
- 에이전트가 없는 셸 패널에 글자를 입력한 것(`herdr pane send-text wQ:p2 'n'`로 업그레이드 y/n 질문에 답하기)을 일 맡김으로 보고 팀원으로 연결하던 문제 수정: `pane send-text`/`pane run`은 `herdr agent list`에 에이전트가 있는 패널일 때만 팀원으로 연결

## 0.1.9
- 팀장이 셸 함수나 반복문으로 herdr 패널에 일을 맡길 때(`ask() { herdr agent prompt "$1" "$2"; }; ask pG "…"`, `for p in pG pS; do herdr agent prompt "$p" …`) 이름이 `$1`, 일이 `$2`인 가짜 팀원 하나만 생기고 실제 팀원은 빠지던 문제 수정: 대상이 변수이면 명령에 적힌 패널 번호마다 팀원을 하나씩 연결하고, 패널 번호 다음 인자를 맡긴 일로 씀. 팀장 자신의 패널과 두 워크스페이스에 같은 번호가 있는 짧은 패널 번호(`p3`)는 제외

## 0.1.8
- 쉬던 팀원이 새 일을 맡으면 그 일을 깨운 팀장의 메시지로 task를 바꿈. 이전에는 처음 맡은 일이 계속 표시됨. JSON 형식의 프로토콜 메시지는 task로 삼지 않음
- FOCUS의 task를 단어 사이에서 줄바꿈하고, 한 줄보다 긴 단어만 나눔. 이전에는 단어 중간(`eve` / `nt`)에서 끊김. 3줄을 넘으면 마지막 줄을 `…`로 끝냄
- COMMS에 남기는 메시지 길이를 120자에서 400자로 늘림(task로 쓰기 위해). 화면에는 지금처럼 폭에 맞춰 잘림

## 0.1.7
- 상태 시각(`stateAt`)이 없는 팀원(이전 버전에서 연결된 팀원)은 답이 5분 넘게 안 읽혀도 stale 이 되지 않아 선에 전류가 계속 흐르던 문제 수정: 합류 시각을 기준으로 판단

## 0.1.6
- 일하는 팀원 이름과 일하는 팀장의 `◆ LEAD` 위로 빛이 지나가는 효과
- 패널이 낮아 빠진 섹션을 단축키 옆에 표시(`+ ACTIVITY 6 · COMMS 3 hidden`)
- 좁은 패널에서 `busy` 줄과 팀원 정보 줄이 폭을 넘어 다음 줄로 밀리던 문제 수정: 모든 줄을 패널 폭에서 `…`로 자름

## 0.1.5
- 다른 Claude 세션 팀원의 상태 표시: 각 세션의 상태 파일(`~/.claude/sessions/*.json`)을 2초마다 읽어 WORKING / NEEDS YOU(승인·질문 대기, 알림 포함) / IDLE / 종료 시 DONE. 이전에는 항상 IDLE. 읽기만 하며 다른 세션에는 아무것도 쓰지 않음

## 0.1.4
- 한글·한자를 두 칸으로 세어 자름. 맡긴 일이나 이름에 한글이 있으면 줄이 패널 폭을 넘어 다음 줄 왼쪽(`briefly: …`)으로 넘치던 문제 수정. FOCUS 줄바꿈과 ACTIVITY 정렬도 같이

## 0.1.3
- herdr 팀원: 이 팀장이 맡긴 일만 반영. 다른 세션이 같은 패널에 맡긴 작업으로 상태·ACTIVITY가 바뀌지 않음
- `send-keys`(승인 키, Enter)는 지시가 아니므로 COMMS·handoff에 남기지 않고 선에 짧은 흐름만

## 0.1.2
- 팀장 상자에 긴 모델 이름(`sonnet 5.5`)이 잘리지 않게, 도구 1개일 때 `1 tool`

## 0.1.1
- 테마: 파스텔 톤. 전선과 전류는 구리·노란색 계열, 경고(NEEDS YOU·실패·context 가득)는 붉은색, 여유(context)는 초록색만

## 0.1.0
- 첫 버전: 팀장이 일을 맡기면 `Team` 패널이 열려 팀원을 배선도로 표시. 선 위 전류로 지시(팀장 → 팀원)와 답 대기(팀원 → 팀장)를 구분
- 팀원: 서브에이전트, agent teams 팀원, 다른 Claude 세션, herdr 패널의 CLI 에이전트(`herdr agent prompt/read/wait/send-keys` 감지, `herdr agent list`로 상태)
- 종류별 선 모양, `종류 · 에이전트 · 모델 · effort` 줄, 팀장 대기 표시(`◆`), COMMS 최근 3건
- 모델·effort: Claude 에이전트는 `turn.step`, herdr CLI는 화면 하단에서 읽음
- 대시보드: 상태 타일, busy 막대, 팀장 context 게이지와 세션 비용(`session.measure`)
- 디자인: 팀장 중심의 둥근 부채꼴 배선, 섹션 제목과 구분선, 상태 칩, 키 칩 버튼
- ACTIVITY: 합류·시작·완료(소요 시간)·실패·승인 대기·읽음·팀 작업 종료 기록
- 알림: NEEDS YOU(토스트 + 데스크톱 알림), REPLY READY, 실패, 팀 작업 종료 토스트
- 5분 넘게 안 읽은 답은 stale 표시, 팀원별 경과 시간·도구 호출 수·출력 토큰
- FOCUS: 팀원 이름이나 `1`~`9`로 상세 보기
- 팀원끼리 메시지를 주고받으면 오른쪽 레일로 연결
- 패널이 닫혀 있으면 상태줄 요약
- 서브에이전트의 도구 호출이 승인을 기다리면 NEEDS YOU (`tool.check`)
