# teamwire

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · **繁體中文**

一個以即時配線圖呈現代理團隊的 **mod**。領導工作階段分派工作時，會開啟 `Team` 面板，顯示團隊成員、每位成員被交付的工作、使用的模型，以及電流流向哪裡：成員工作時流向成員，有回覆等待讀取時流回領導。

![teamwire 面板](../../docs/images/teamwire.png)

畫面文字為英文。

## 顯示的內容

- **儀表板**：領導狀態標籤，TEAM / WORKING / REPLY / NEEDS YOU / DONE / UPTIME 方塊，忙碌比例長條，以及領導的**上下文視窗**（`38% · 376k / 1M tokens`）與工作階段費用。低於 60% 為綠色，60% 以上為橘色，85% 以上為紅色。
- **ORCHESTRATION**：以領導為中心的圓角扇形配線。每位成員顯示名稱、狀態標記、`kind · agent · model · effort`、經過時間、工具呼叫次數、輸出 token，以及被交付的工作。領導的方框顯示模型、上下文量表與 effort。
- **配置**：成員依急迫程度排序（NEEDS YOU、WORKING、REPLY、IDLE）。已完成的成員收進主幹末端的一行（`╰─┄┄ ✓ api-check · × lint · + 6 more · c clears`），按其中的名稱仍會開啟 FOCUS。已完成的成員 10 分鐘後、領導的背景工作 2 分鐘後會從清單移除。工作中的代理在任務列顯示現在在做什麼（`now: …`，引擎的進度摘要）；超過 5 分鐘沒有工具呼叫、模型請求或進度變化時，加上珊瑚色的 `quiet 6m`。時間與用量靠右對齊，名稱最多 24 格，數字鍵 `1`–`9` 依畫面上的順序。ORCHESTRATION 標題會顯示團隊的排程數（`◷ 2 scheduled`），即使 SCHEDULED 沒有空間也看得到。
- **線上的電流**：工作中時火花從領導流向成員，回覆尚未讀取時從成員流回領導；訊息或指示往來後的幾秒內會流得更強。超過 5 分鐘沒讀的回覆會變成 **stale**（`REPLY · 7m`），電流停止。
- **工作中的名稱**：工作中成員的名稱，以及領導工作時的 `◆ LEAD`，會有一道光掃過。
- **成員之間**：兩位成員互傳訊息時，右側的軌道會在幾秒內連起他們的兩行，箭頭指向接收方。
- **FOCUS**：按成員名稱（或編號 `1`–`9`）可展開完整工作內容、模型、時間、用量與最近的訊息；再按一次關閉。FOCUS 在面板最下方（COMMS 之後）開啟，上方各區不會移動；在 SCHEDULED 按下的排程也在同一處開啟。
- **ACTIVITY**：加入、開始工作、`finished in 34s · reply ready`、`done`、`failed`、`needs you`、`answer read by lead`，以及最後一位成員完成時的 `team stood down · 4 members · 3m 20s`。
- **COMMS**：最近的指示與訊息，`發送方 → 接收方`、第一行內容與經過時間。
- **通知**：有成員需要人回答時，通知列會以一行顯示是誰（`▲ reviewer needs you`），並透過你設定的通知管道送出桌面通知，其他提示不會把這行擠掉。只計算需要人回答、且開啟超過 1.5 秒的工具呼叫，因此 auto 模式分類器立即處理的請求不會出現。回覆就緒（面板在畫面上，或領導正在等該成員時省略）、失敗、團隊收工時顯示提示；收工通知只計算這段期間工作過的成員，若只是領導等待的單一代理則不顯示。
- **狀態列**：面板關閉或沒有繪製、且有成員在工作或有回覆等待時，在提示字元下方以一行摘要：`◆ team 2 working · 1 reply · ctx 38% · /teamwire`
- **背景工作**：領導在背景執行的 shell 與監看（monitor）會以專屬的線接在領導下，顯示為 `background · shell` / `background · monitor`。名稱是工作的用途（description），任務是執行的指令；結束後變成 `DONE`（以失敗結束則為 `FAILED`）。只有背景工作時不會開啟面板或發出通知。herdr 中的 Claude 成員會在任務列末端顯示自己的背景工作（`bg 1 shell, 1 monitor`）。
- **意見回饋**：對領導說「送出 teamwire 意見回饋：…」或執行 `/teamwire:feedback`，代理會讀取 teamwire 看到的內容（工具 `feedback_evidence`：成員、ACTIVITY、領導最近 20 筆呼叫 herdr 的指令與 teamwire 從每筆讀到的內容），並在 [devicki/dev-toolkit](https://github.com/devicki/dev-toolkit/issues?q=label%3Ateamwire-feedback) 以 `teamwire-feedback` 標籤撰寫 GitHub issue。issue 只包含修正 teamwire 需要的資訊：版本、症狀，以及名稱、路徑、工作內容全部換成佔位符的指令形態，不寫是哪個專案或公司的工作。你讀過草稿並同意後才會發出；此儲存庫是公開的。
- **SCHEDULED**：把團隊的排程提示依執行時間先後列在同一個清單：領導自己的 cron、`/loop`、wakeup，以及每位 herdr 成員的排程，格式為 `擁有者 · every 5 minutes · next 14:30 · 提示`（只執行一次的為 `once · next 14:45`）。每個工作階段的 teamwire 會把自己的排程放到外掛儲存區（使用者的各工作階段共用的檔案）的看板上，領導再依 herdr 回報的成員面板工作階段 ID 找到該看板。排程執行時會記在 ACTIVITY。成員也要使用 teamwire 才會出現在這裡。 按下提示即可在 FOCUS 看到全文。
- **成員的核准由領導處理**：做著領導交辦工作的 herdr 成員停在權限詢問時，teamwire 會從畫面讀出問題，連同交辦的任務通知領導一次。領導檢查是否符合該任務，再用工具 `answer_member` 回答：`approve` 按下「只允許這一次」的選項（絕不選「不再詢問」），`deny` 按下拒絕。按之前會重新讀取問題，沒有問題就什麼都不按。每次回答都記在 ACTIVITY（`approved by lead: …`）。這個工具呼叫也會經過領導工作階段的權限檢查：領導是 bypass 就直接回答，否則先問人。通知是送給領導的訊息，會用掉領導的一個回合。設定 `TEAMWIRE_LEAD_APPROVES=0` 時，核准只由人進行。工具 `team_status` 讓領導隨時讀取團隊狀態（狀態、權限模式、任務、正在做什麼或等待的問題、排程）。
- **權限模式**：每位 herdr 成員的資訊列末端以一個詞顯示它以什麼權限執行。不論各 CLI 怎麼稱呼，略過所有檢查的模式一律顯示為 `bypass`（珊瑚色）：Claude `--dangerously-skip-permissions`、Codex `--dangerously-bypass-approvals-and-sandbox`／`--yolo`、Grok `--always-approve`、Devin／Gemini 的 bypass／yolo；其他為 `accept edits`、`plan`、`auto`、`default`。來源是代理的啟動參數（herdr 的 `pane process-info`，只讀代理自己的行程一次，只保留模式），沒有參數時讀該 CLI 的設定檔（grok `[ui] permission_mode`／`yolo`、Codex `approval_policy`／`sandbox_mode`），Claude Code 與 Devin 的模式可能改變，所以也從畫面底部讀取。領導自己的模式顯示在上方標籤：`◆ LEAD · IDLE · BYPASS`。
- **狀態**：`WORKING`、`REPLY READY`（已完成但尚未讀取）、`NEEDS YOU`（等待核准或問題回覆，包括子代理的工具呼叫正在等你核准）、`IDLE`、`DONE`、`FAILED`。

每種成員有自己的線：

| 類型 | 待機 | 流動時 |
|---|---|---|
| subagent | `┄┄┄` | `┅┅┅` |
| teammate（agent teams） | `═══` 暗 | `═══` 亮 |
| herdr（codex、grok 等） | `───` | `━━━` |
| session（其他 Claude 工作階段） | `┈┈┈` | `┉┉┉` |
| background（領導的 shell、monitor） | `╌╌╌` | `╍╍╍` |

## 資料來源

| 成員 | 來源 | 需要 |
|---|---|---|
| 子代理、隊友 | `agent.spawn`、`$.agent.list()`、`session.send` / `session.receive`；模型與 effort 來自每次模型請求（`turn.step`），核准等待來自 `tool.check`，工具呼叫次數與 token 來自 `tool.call` / `turn.complete` | 無 |
| 領導 | `session.measure`（上下文視窗、費用）、`turn.start` / `turn.complete` | 無 |
| 領導的背景工作 | 在背景執行（或以 Ctrl+B 移到背景）的 Bash 呼叫與 Monitor 呼叫；結束於工作通知、`TaskStop`，或從每輪結束時收到的執行中工作清單（`classic.Stop`）消失時 | 無 |
| 其他 Claude 工作階段 | 領導的 SendMessage（`session.send`）；狀態每 2 秒從各工作階段的狀態檔（`~/.claude/sessions/*.json`，只讀取）取得：工作中、等待核准或回答、閒置、已結束 | 無 |
| herdr 面板中的 CLI 代理 | 領導執行的 `herdr agent prompt / send-keys / read / wait`，或 dstack 的 `delegate.py run / wait / close`；狀態每 2 秒從 `herdr agent list` 取得；模型從代理畫面底部讀取一次，Claude 成員的背景工作每 10 秒從同一處讀取；grok 自己呼叫的子代理從 grok 的工作階段檔（`~/.grok/sessions/…/subagents/*/meta.json`）讀取，掛在該 grok 之下，工作階段 ID 由 herdr 的 grok 整合提供 | [herdr](https://herdr.dev) |

沒有 herdr 時，除了外部 CLI 代理之外都能運作。

## 安裝

```
/plugin marketplace add devicki/dev-toolkit
/plugin install teamwire@dev-toolkit
```

第一次分派工作時面板會自動開啟。手動關閉後，該工作階段就不會再自動開啟，可用 `/teamwire` 重新開啟。

## 注意事項

- **不消耗 token。** hooks 只在 Claude Code 內執行，不會在提示或對話中加入任何內容。成本只有本機資源：有 herdr 成員時每 2 秒執行一次 `herdr agent list`，每位 Claude 成員每 10 秒讀一次畫面底部，電流流動或有人工作時每秒約重繪 7 次。
- 按鍵（`c`、`l`、`1`–`9`）在面板取得焦點時才有作用：點一下面板，或按 ctrl+x tab。`c` 只保留仍在工作或在等你的成員，其餘都清除，包括尚未讀取的回覆。
- 只有在終端機寬度達 144 欄以上時，面板才會自動開啟（手動開過一次後為 110 欄）。
- 面板高度不夠時，會保留儀表板與配線圖，依序省略 COMMS、ACTIVITY、FOCUS；省略的區段會寫在按鍵旁的一行（`+ ACTIVITY 6 · COMMS 3 hidden`）。把面板拉高就會顯示。過長的文字會在面板邊緣以 `…` 截斷，完整的工作內容可在 FOCUS 中查看。
- mod 以你的使用者權限在 Claude Code 內執行，沒有沙箱。teamwire 只執行 `herdr` 指令，只把自己的排程看板寫入外掛儲存區；只有領導用 `answer_member` 回答時，才會在成員的面板按鍵；只讀取其他工作階段的狀態檔、dstack 委派的 brief 檔與 grok 的子代理紀錄。
- 在由組織管理的 Claude Code 中，自行安裝的外掛可能收不到這些事件。
- 已知限制：以變數接收目標的 herdr 呼叫（shell 函式或迴圈）會依指令中寫出的窗格編號找到成員，從檔案載入的腳本內的呼叫則無法偵測；CLI 模型是依目前畫面底部的文字讀取；其他工作階段的狀態來自 Claude Code 內部的狀態檔，若該格式改變，這類成員會停在最後的狀態；成員之間的訊息不會畫出專屬的線，而是讓兩條線一起閃爍。

## 開發

```bash
claude plugin validate plugins/teamwire
claude plugin test plugins/teamwire
claude --plugin-dir plugins/teamwire   # 只載入此外掛來啟動
```

靈感來自以樹狀圖呈現子代理與 agent teams 的 [swarm](https://github.com/OneWave-AI/claude-code-mods)（MIT）。
