# 深渊档案 · Abyss Archive

The accident recorder is still in the Archive of a failing deep-sea station. Recover it while the freight team is working, then extract via the Dock, the rescue Bell or the powered medical pod. A technician is stranded along the flooded route. The engineer controls the loading hatch and sonar array. The hauler can transport the recorder or intercept a tagged diver. Their next move comes from an external planner.

## Run on Windows x64

Open PowerShell in the folder containing `adventure.pl`. The setup script requires Conda and internet access on first installation. It creates the dedicated `abyss-archive` environment, installs Pyperplan, verifies the official SWI-Prolog download against its SHA-256 digest and extracts it under that environment. Repeat the setup command to reuse the installation.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
conda run --no-capture-output -n abyss-archive swipl -q -s web_server.pl -g serve -t halt
```

打开[深渊档案](http://127.0.0.1:8042/)，选择 **开始潜航**。新局先让工程机和搬运机分别出场，然后介绍目标和第一步操作。两段出场可跳过，也可以在游玩中从设置重看。场景里的人物脚下有名字。系着救援绳跟你进入救生钟的是技师，两台机器人都走不了舱外路线。

每局首次进入一间舱室时会显示设施卡。卡片说明当地可执行的操作、效果和代价。关闭后再次入舱不会打断行走。「勘察 → 查看本舱操作说明」可以根据当前设备状态重看。阅读、刷新页面和查看舱图都不会消耗回合。

### 同舱时该做什么

工程机和搬运机与你争夺同一只黑匣子。工程机会开货舱、维修设备。你拿到箱子后，它能在控制室开启追踪。搬运机负责夹取、投送，也负责截停携箱的潜水员。两台机器合计每回合最多行动一次。搬运机刚刚移到你身边时，下一步轮到你走。带箱被锁定后，若你主动走进搬运机所在的舱室，它可以当场截停你。移动按钮会提前标出这个风险。

种子 42 有一个可以重复验证的选择。从泊位向东、向南，在控制室启动压力泵，向东、向北进入档案室。此时第 5 回合刚结束，你和搬运机站在同一只箱子旁。

| 你的第 6 个行动 | 对手这一回合做什么 | 下一步 |
|---|---|---|
| 拾取黑匣子 | 搬运机失去取件目标，工程机改为开启追踪 | 你还能先行动。向南离开，搬运机只能用这次行动跟进。 |
| 在档案室等待 | 搬运机夹走黑匣子 | 你仍然活着。如果之前带了干扰器，可以在转运站投送前尝试截货。 |

等待是主动让过一次行动，会扣除当回合的基础氧气。观察地图、装备、预报或当前行动的说明都不需要等待。留意海沟入口的潮汐变化，同时检查机器人能否利用这个回合截停你。敌人的职责和行动阶段采用文字标明。这种提示方式参考了[任天堂对 E.M.M.I. 巡逻、搜索及追击的说明](https://www.nintendo.com/en-gb/News/2021/June/Metroid-Dread-Report-Vol-2-Researching-the-E-M-M-I-1997672.html)。提前公开敌方意图、让玩家有机会应对的设计参考了[《陷阵之志》开发者对回合战斗的说明](https://store.steampowered.com/app/590380/Into_the_Breach/)。

**一次值得等待的情况。** 种子 42 下，先在泊位拿干扰器，到枢纽用气瓶开锁。进档案室抄录货单后，直接去转运站取备用氧气瓶。这时搬运机刚在档案室夹起箱子，而你已经在它必经的转运站。选择「等搬运机进站」，下回合先干扰货钳，再从托盘拾取。带着留好的气瓶穿过海沟，即可从救生钟上浮。

```prolog
start(42), take(jammer), e, equalize(tank), e, s, take(oxygen_tank).
wait, intercept_cargo, take(black_box), s, w, escape.
```

### How the web interface works

SWI-Prolog serves the page, its local artwork, and three same-origin JSON endpoints. `GET /api/state` reads the dive, `POST /api/action` submits one game command, and `POST /api/start` starts a new dive. The server runs the same Prolog rules and external Pyperplan process used by the terminal game. The browser renders the result, including the currently legal buttons, robot positions, queued team actions and final report.

A session cookie identifies the dive. Refreshing the page restores its current turn while the server session exists. Separate browser profiles can play independently. Two tabs in one profile share a dive; each change carries a revision so a stale or duplicate request cannot spend the same turn twice. Sessions live in memory and expire after two hours of inactivity or when the server stops. The server listens on the local loopback interface. To stop it, interrupt the server in its terminal. If port 8042 is already in use, run with `-g "serve(8044)"` and open that port instead.

### Terminal play

中文文字版使用同一套房间、背包、规划和结算规则。在项目目录运行 `conda run --no-capture-output -n abyss-archive swipl -q -s play_zh.pl -g play -t halt`。下面是用于课程演示与调试的原版命令入口。

```powershell
conda run --no-capture-output -n abyss-archive swipl -q -s adventure.pl
```

At the SWI-Prolog prompt, enter each command with its final period. Use `start.` for a fresh seed or `start(42).` to reproduce the examples. A new start resets the current dive. Use `halt.` to exit.

| Command | Effect |
|---|---|
| `look.`, `map.` | Inspect local exits and their locks, or locate the diver (D), engineer (E) and hauler (H) across the station |
| `status.`, `inventory.` | Check oxygen, the next pressure forecast, tracking and pack weight |
| `plan.` | Inspect the team objective, remaining ground actions and reason for replanning |
| `n.`, `s.`, `e.`, `w.` | Move one room; `go(e).` also works |
| `take(Item).`, `drop(Item).` | Move one unit between your pack and the floor |
| `use(oxygen_tank).` | Spend one tank to gain 6 oxygen, capped at 20 before the turn charge |
| `use(jammer).` | Clear tracking and block it for the current and following robot turns |
| `intercept_cargo.` | In Transfer with the loaded hauler, spend a jammer to eject the recorder onto the tray. Enter the Archive first to copy its manifest. One override per dive |
| `equalize(tank).`, `equalize(pump).` | Open the Archive diver lock using a full tank at the Hub or station power at Control |
| `equalize(manifold).` | Bleed the diver lock in Manifold using two extra suit oxygen and one turn. Keep the bottled tank. |
| `divert(freight).`, `divert(medical).` | Spend the Relay’s single fuse. Cut freight power, or return with the recorder to authenticate the medical pod. |
| `authorize.` | At Control, file the recorder's departure clearance during a jammed scan and receive 5 suit oxygen |
| `vent.` | In Transfer, exhaust the released spare cylinder to hide from tracking for one team action |
| `rescue.` | In the Trench, share 2 suit oxygen plus this turn's base cost to tether the technician |
| `wait.`, `escape.` | Pass one turn, or launch with the recorder from a cleared Dock, a Bell with a full tank, or the powered Infirmary |
| `instructions.`, `retry.` | List commands, or retry a paused planner request after repairing the fault |

## Playing a turn

You start with 18 suit oxygen and one full tank. A jammer hangs at the Dock. You can carry 6 weight units. The recorder weighs 4, a tank weighs 2 and a jammer weighs 1. Taking all three would leave you overweight. Supply has two spare tanks and two spare jammers. The same tank can open the Hub lock, replenish suit oxygen or inflate the Bell, and each use consumes it.

A successful launch ends the dive immediately. Other accepted actions cost 1 oxygen in calm conditions or 2 during a surge. Entering the Trench costs 3 or 6 in total. Rescue adds 2 to that turn's base cost. Oxygen exhaustion ends the dive before the team can act. Otherwise the robots share one planned action. Map, plan, forecast and rejected commands are free.

The diver lock and robot freight hatch have separate controls. When the engineer opens the freight hatch, it also releases a single spare cylinder accessible from either side of the Transfer/Trench wall. During a jammed scan the diver can override its clamp. Taking or venting the spare empties the rack on both sides. A robot cannot follow the exterior guide rope. When a cached intercept would capture a stationary diver, the suit warns you before your next action.

The pickup and delivery deadlines come from the team's current plan. A forecast of pickup on turn 6 means you can still use your **sixth** action to take the recorder if you are already in the room. Using that action to enter the Archive gives the hauler time to collect it. After collection, watch the delivery forecast. The override releases the box onto the floor, so you still need 4 free weight units and a separate action to take it. Waiting too long lets the engineer repair the freight clamp and the hauler collect and deliver the box again.

The final dive report includes the extraction or loss location, charged turns, oxygen, recorder custody and technician outcome. A successful launch within 9 charged turns earns the speed target. The rescue is credited when the tethered technician reaches the surface. Use `status.` to read the report again.

## 北层路线与设计依据

北层三个房间与下层构成回路。潜艇泊位向北是继电室，中央枢纽向北是调压舱，档案室向北是医务舱。分流开关每局只能用一次。种子 42 下，第二回合切断货运会将取件从第 6 回合推迟到第 10 回合。若玩家未夺取黑匣子，工程机必须前往继电室复电，搬运机才能完成投送。另一种打法是保留熔丝，先到调压舱用余氧开锁，取到黑匣子后凭事故编号启动医疗救生舱。

- 《陷阵之志》的主创说明了提前展示敌方意图如何影响玩家决策。本作将外部规划器队列中的取件、投送或截停意图展示给玩家。切断货运会改变该队列和期限。[开发者访谈](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-subset-games-i-into-the-breach-i-)
- 任天堂在《皮克敏 4》访谈中讨论以有限时间安排路线和工作的 Dandori。北层据此提供机会成本：用熔丝争取时间，或者保留它换取一个撤离地点。[任天堂开发者访谈](https://www.nintendo.com/en-gb/News/2023/July/Ask-the-Developer-Vol-10-Pikmin-4-Chapter-1-2416028.html)
- 像素界面的参考包括《破碎的像素地牢》以及《星露谷物语》的主菜单、背包和地图画面。这里只在游玩时常驻现场和行动控件，其他内容按需打开。场景和角色为本作绘制，中文点阵字采用 Fusion Pixel，字体许可随资源附带。[GitHub 项目](https://github.com/00-Evan/shattered-pixel-dungeon) · [界面案例](https://interfaceingame.com/games/stardew-valley/) · [字体来源](https://github.com/TakWolf/fusion-pixel-font)

## First-play check

For a spoiler-free trial, start a fresh dive and use the in-game instruments. Try to recover the recorder once, then replay the same seed with a different priority: launch sooner or bring the technician out. Both `look.` and `plan.` are free.

For a classroom playtest, give 3–5 first-time players two dives each before showing the walkthroughs. Ask when they expect the hauler to collect the box, which action they can still take on that turn, and what they would change after their first ending. Record whether they noticed the last recovery window and whether they can explain their second route. These observations measure how well the game communicates its rules; automated tests exercise the rules themselves.

## Demonstrations

Each line below is one query you can paste at the Prolog prompt. Every sequence begins a new dive.

**Medical pod.** Seed 42. Keep the fuse for the medical circuit and open the lock with suit oxygen. The pod surfaces on turn 13 with 5 oxygen. Spending the fuse on freight closes this route for the rest of the dive.

```prolog
start(42), n, e, equalize(manifold), e, s, take(black_box).
n, use(oxygen_tank), w, w, divert(medical), e, e, escape.
```

**Freight blackout.** Seed 42. Cut power to buy time to breathe from the tank. A second tank from the released cylinder rack inflates the Bell. This route surfaces on turn 12 with 4 oxygen. To see the engineer actually restore power instead, wait at Relay through turn 9 after cutting the circuit.

```prolog
start(42), n, divert(freight), e, equalize(manifold), use(oxygen_tank), e, s, take(black_box).
s, take(oxygen_tank), s, w, escape.
```

**Dock departure.** Spend the initial tank to enter the Archive quickly. Keep the jammer for the manifest terminal. On seed 42 the sub launches after 11 charged turns with 8 oxygen.

```prolog
start(42), plan.
take(jammer), e, equalize(tank), e, take(black_box), plan.
s, w, use(jammer), authorize, w, n, escape, status.
```

**Bell departure and an optional rescue.** Use the Control pump and keep your tank. At the Trench on seed 42 you have 2 suit oxygen. Go west immediately and the Bell can launch on turn 9 with 1 oxygen. To bring the technician too, breathe from your tank and collect the engineer-released spare for the Bell. This version takes 12 turns and ends with 2 oxygen.

```prolog
start(42), e, s, equalize(pump), e, n, take(black_box).
s, s, look.
use(oxygen_tank), take(oxygen_tank), rescue, w, escape.
```

**Read the next tide.** On seed 18 the following approach reaches Transfer with a full tank, an intercept warning and a Trench forecast of `[6,3,3]`. Taking the two immediate moves south and west exhausts the suit. Venting the shared spare covers one turn while the surge passes. The same diver can then reach the Bell with 1 oxygen.

```prolog
start(18), e, s, equalize(pump), e, n, take(black_box), s, status.
vent, s, w, escape.
```

**Watch a complete freight transfer.** The initial plan contains eight grounded steps. By the fifth turn the engineer has opened the Archive hatch. The hauler picks up the box on turn 6 and deposits it in Transfer on turn 8. The console reports `RECORDER LOST`.

```prolog
start(42), plan.
wait, wait, wait, wait, wait, plan.
wait, wait, wait, status.
```

**Recover a missed pickup.** Packing a jammer makes you a turn late on the pump route. Entering the Archive copies its freight manifest. Follow the hauler south. You act first on turn 8, the last turn before dispatch.

```prolog
start(42), take(jammer), e, s, equalize(pump), e, n, s.
intercept_cargo, plan.
take(black_box), s, w, escape.
```

The old deposit step fails validation. Pyperplan sends the engineer to Transfer and schedules a clamp reset, a new pickup and a new delivery. Taking the recorder immediately changes the goal to pursuit. The Bell surfaces after 11 charged turns with 1 oxygen. To watch the **actual repair** instead, repeat the first two lines and replace the last line with `wait, wait, wait.` The engineer resets the clamp on turn 9, the hauler picks up on 10 and delivers on 11. Waiting instead of using the override at the original deadline leads to delivery on turn 8.

**Interrupt the pursuit.** Remain in the Archive and use your jammer. Pyperplan reports no solution for two robot turns. After the signal clears, the engineer reactivates tracking and the hauler intercepts on turn 9.

```prolog
start(42), take(jammer), e, equalize(tank), e, take(black_box).
use(jammer), plan, wait.
wait, wait, status.
```

## Why the shortcut stays

Nintendo's Pikmin 4 team describes building time-limited tasks around the player's choice of order and tools. Ubisoft describes its Mirage Black Box missions as one objective with multiple approaches and escape options. For this dive, the common objective is the recorder. The Hub shortcut spends the tank and changes what the diver can do on the way out. The Control detour saves that cylinder but gives the robots more time to reach the box. [Nintendo developer interview](https://www.nintendo.com/au/news-and-articles/ask-the-developer-vol-10-pikmin-4-chapter-2/) · [Ubisoft mission overview](https://news.ubisoft.com/en-gb/article/zJUtpFNur3zcTBZ3kmePG/assassins-creed-mirage-shows-off-new-stealth-assassination-tools-and-abilities)

Subset Games' Into the Breach postmortem describes telegraphing attacks. Here the player can inspect the planned intercept, the immediate flood cost and the next two tides before committing. Mega Crit's Slay the Spire talk describes using play data to tune balance. We compared fixed command sequences by turns, oxygen at launch and endings using real planner runs. [Subset Games postmortem](https://media.gdcvault.com/gdc2019/presentations/Into%20the%20Breach%20Postmortem%20Final.pdf#page=37) · [Mega Crit balance talk](https://www.gdcvault.com/play/1025731)

| Fixed strategy, seeds 0–31 | Charged turns on a win | Successful runs | Oxygen on successful launch |
|---|---:|---:|---:|
| Hub tank, jammer at Control, Dock clearance | 11 | 32/32 | 6–11 |
| Control pump, immediate Trench crossing, Bell | 9 | 29/32 | 1–6 |
| Hub tank, jam the Transfer rack, take the spare, Bell | 10 | 22/32 | 1–5 |
| Relay blackout, Manifold bleed, spare tank, Bell | 12 | 30/32 | 1–7 |
| Keep fuse, Manifold bleed, medical pod | 13 | 32/32 | 2–8 |

These counts describe scripted play under a pinned planner. A diver can change course after reading the tide or the team's plan. To reproduce the third row, use the Dock demonstration through recorder pickup, then enter `s, use(jammer), take(oxygen_tank), s, w, escape.` The optional rescue gives remaining oxygen a concrete use.

## Knowledge representation and planning

| Assessment area | Implementation and evidence |
|---|---|
| Prolog and knowledge base · 30 | Room, corridor, weight and role facts describe the station. Dynamic facts track positions, floor quantities, the inventory list, oxygen, device state and terminal outcomes. List selection and arithmetic implement stacking, consumption, carrying limits and oxygen forecasts. The map, legal movements and PDDL links share the same corridor facts. |
| Plan execution · 20 | Each request exports a fresh problem to a private temporary directory. SWI-Prolog launches Pyperplan, parses its solution and applies at most one validated ground action per team turn. The freight, pursuit, clamp-repair and blackout demonstrations exercise all eight action schemas. The engineer's new `restore-grid` action requires a disabled circuit and the engineer at the Relay. |
| Plan dynamics · 20 | Both robots occur in the same planning problem. The engineer establishes facts needed by the hauler. Taking the recorder changes the logical goal from `delivered` to `captured`; dropping it switches the goal back and exports its actual floor location. A moving diver or a changed signal invalidates the pursuit snapshot. |

The default transfer requires `move`, `open-hatch`, `collect-box` and `deposit-box`. Only the engineer can open the powered hatch from Control. The hauler needs access and a box at its current location to collect it. Loose boxes in other rooms are already accessible. An interception requires `activate-tracking` and `intercept`, with the hauler in the diver's current room, a clear signal, active tracking and the box still in the diver's pack. Moving the hauler and intercepting the diver consume separate robot actions. A diver who enters the hauler's room while tracked can be intercepted during the same turn.

The runner uses the active Conda environment's Python with `-m pyperplan -s bfs`. Search operates on a snapshot. The game retains unexecuted steps, checks the next action against live facts, and obtains a fresh plan when the pursuit target changes or a step is illegal. A second illegal head in the same turn pauses execution. Confirmed no-solution results are cached for the same goal and signal snapshot. A changed pursuit snapshot triggers another solve.

The runner distinguishes a confirmed unsolvable goal from missing output, nonzero process exit, malformed actions or a 15-second timeout. Temporary files are cleaned after each request. On a tool failure the diver's already accepted action and oxygen charge remain recorded, the team step is pending and further player actions are blocked. After fixing the cause, `retry.` resumes that planner stage. An initial planning failure can likewise be retried at turn zero.

## Reproduction and checks

Tested on Windows x64 with SWI-Prolog **11.0.1** (Windows distribution **11.0.1-2**), Conda Python **3.12.16** and Pyperplan **2.1**. The domain uses the PDDL 1.2 STRIPS fragment with typed objects, conjunctive positive preconditions and add/delete effects. The planner uses unit-step breadth-first search. Oxygen, pack weights and weather are Prolog rules. The dive seed controls pressure, and a fixed Python hash seed stabilizes planner tie-breaking in the tested environment. [SWI-Prolog distribution](https://www.swi-prolog.org/download/stable/bin/swipl-11.0.1-2.x64.exe.envelope) · [Pyperplan 2.1](https://pypi.org/project/pyperplan/2.1/)

```powershell
conda run --no-capture-output -n abyss-archive swipl -q -s tests.pl -g run_tests -t halt
conda run --no-capture-output -n abyss-archive python test_web.py
```

The suite runs the real planner for full dives. It covers all three extractions, civilian rescue, three loss conditions, the old rush, cylinder conservation, tide timing, both robot roles, all eight planner actions, the last freight override, repair, forecasts and final reports. It also checks inventory, reproducibility and fault recovery. Fault-injection cases introduce a stale action or temporarily hide the Conda prefix to exercise recovery.

Run `node --test test_turn_choices.cjs` for the action and wait preview checks. The HTTP tests start a temporary server on an unused loopback port. They submit browser actions through cargo recovery and medical extraction, check the Chinese repair event and map directions, check two independent sessions, race two clicks, and verify that unknown commands leave the dive intact.

With Playwright and its Chromium browser installed, run `node test_entryfilm.cjs` and `node test_encounters.cjs` against the running game. The checks open isolated browser sessions, verify that reading and replaying the opening spends no turns, and play both sides of the same contested pickup. Set `ABYSS_URL` to test another port, or `PLAYWRIGHT_MODULE` to reuse an existing Playwright installation.

The game entry point is `adventure.pl`. The optional web interface uses `web_server.pl`, `web_game.pl`, the shared Chinese presentation in `archive_zh.pl`, and the files under `web/`. The planner bridge is `archive_planner.pl`, and the game domain is `archive-domain.pddl`. The four starter files are retained as course references.
