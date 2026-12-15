# LFA simulator: review and improvement suggestions

Scope: LFA 2.4.0, reviewed in seven areas. Each area was played and measured on a private copy of the code and of a league snapshot dated 16 October, then re-checked by a second, skeptical pass on a fresh copy with different seeds. Nothing in the real repository or the live season was read or changed. Only findings the second pass confirmed, or confirmed in a corrected form, appear below.

## 1. Summary

**State of the simulator.** LFA is solid as software and thin as a football world. The parts that protect your data held under every probe: the journaled store (each change is written to a journal before it is applied, so a crash cannot leave half a save), seeded fixtures (the same fixture always gives the same result), the single score law in rules.js (more than 13,000 instant-model results and roughly 300 physics matches across the reviews, none illegal), checkpoints (restore points), and the test suite (113 tests pass, lint clean).

Three things hold it back:

1. **The physics engine does not yet play six-a-side football.** A tackle is decided by a plus or minus 5 roll on a 0-100 scale, so a 4-point skill edge wins about 77% of duels and a 10-point edge 99%. Three quarters of passes come back to the passer, there are about 250-275 fouls and 200-227 shots per match, and two lineup slots take 86% of shots whatever position the player has.
2. **The two simulation methods describe different leagues.** The instant model reads the stored club rating; the physics engine reads the twelve player skills. The two rank the ten active clubs differently (rank correlation 0.43 to 0.53), so one pairing is a slight favourite for one side in the model and lost 60 of 60 in physics. Form momentum (a bonus from the last five results) is the largest single factor in model results.
3. **The world has no lifecycle and several live-data hazards.** Nobody retires and nobody arrives, so a hands-off league ages one year per season. A Skill Shop save rewrites a player's rating (Lesh 89 to 57). The season rollover is refused for four clubs. A web page in another browser tab can edit the league or stop the server. Physics match data is stored in a way that makes a full physics season slow and, after about six seasons, impossible to checkpoint.

The live season has 0 physics matches played, so every storage migration and every engine change is free of history cost right now.

**The ten recommendations that matter most, ranked by value for effort**

| # | Recommendation | Why | Effort (agent-days) |
|---|---|---|---|
| 1 | Close the request hole and the crash, decode request bodies once, stop copying playoff traces into history | One form POST from any web page stops the server; cross-site pages can reset the league; Greek letters in names can be corrupted; page loads grow by megabytes per physics playoff | 1 |
| 2 | Protect the live season: Skill Shop rating guard and checkpoint, captain repair, fixture regeneration, starter flags | One click costs a star 20-30 rating points with no undo; rollover is refused for four clubs; one club has 6 home games and another 3 | 2 |
| 3 | Fix the matchday refresh bug and repair the match-stats editor | The matchday page shows wrong counts and "Simulate All Remaining" fails after any single match; a no-op editor save deletes assists, lineups and the physics replay | 2.5 |
| 4 | Rank the round's stories (fold into 2.5.2) | The headline named the wrong player in 5 of 10 editions and the round's biggest haul can be missing from the story list | 1 |
| 5 | Move physics match detail out of schedule.json and add checkpoint and receipt retention | A physics season makes schedule.json about 85 MB, saves take seconds, each checkpoint is about 100 MB, and checkpointing fails outright around the sixth physics season | 5 |
| 6 | One rating law, including the add-player route | The number on a card does not predict physics results; this is the root of the model-versus-physics disagreement | 4 |
| 7 | Size form momentum deliberately and change playoff qualification in the same release | Momentum is worth up to 19 rating points per side when the whole league spans 13; cutting it alone removes most of the reward for finishing first | 2.5 |
| 8 | Statistics integrity: one stats module keyed by player id, one grade formula, starts separated from substitute appearances | Boards, awards and career pages disagree after a transfer; two grade formulas a full point apart feed the same award | 7 |
| 9 | Engine realism round (duels, ball speed, roles, fouls, shooting) before the 2.5.0 kickoff measurement and the 2.5.1 shot-quality fit | The largest single improvement to what matches look like; each fix changes every seeded outcome, so measuring first means measuring twice | 15-20 |
| 10 | Automatic offseason: retirement, named academy intake, seeded development | Hands-off, mean age goes 30 to 41 and mean rating 72 to 55 in 12 seasons; doing it by hand is about 23 clicks per offseason | 5-6 |

Next tier, just outside the ten: playoff match cards with round-level simulation and a fast path for instant matches (about 4.5 days), highlight video v2 with per-fixture kits (3.5 days), and a real matchday preview page (1.5 days).

## 2. Defects found

Confirmed bugs, separate from improvements. "File:line" refers to the reviewed snapshot.

| # | Defect | Evidence | Severity |
|---|---|---|---|
| D1 | Any POST to a non-API path stops the server process | POST /index.html, POST / and POST /nope.txt each returned a 404 and then the process exited with "res.writeHead is not a function" (serve-cards.js:1619, 1629); no uncaughtException handler exists. Reproduced by both passes | High |
| D2 | A page from another origin can change or reset the league | No Origin, Host or Content-Type check; the OPTIONS handler answers Allow-Origin * (serve-cards.js:349-352). A text/plain POST with a foreign Origin changed a stadium and a coach style; POST /api/new-league replaced seasons [14,15] with [1] | High |
| D3 | Any Skill Shop save overwrites the player's rating with the plain mean of 12 skills | serve-cards.js:1162-1165; the browser always posts the full skill object (site-src/10-core.js:652). Unchanged skills: Lesh 89 to 57, club 74 to 68. 89 of 112 players would drop 10 or more. The route writes no checkpoint, so there is no automatic undo | High |
| D4 | The match-stats editor damages the record, even on a save with no changes | Assisted goal events 4 to 0 while player assists stayed 4; player of the match and lineups removed; on a physics match the timeline, goal traces and seed are deleted (serve-cards.js:760), so the replay is gone; an own goal is dropped and the score changes (1-5 became 0-5); 9 assists accepted in a 4-2 match; grades not recomputed (goals 4 to 3, grade stays 5) | High |
| D5 | Season rollover is refused on the snapshot data | Puzi Rell and O Torn have two captain flags, O Girr and Kvarianus Bogues none; POST /api/start-new-season returns 400 "needs exactly one captain" (serve-cards.js:1006). The dialog closes and the message is a toast that hides after about 4 seconds. One lineup save per club clears it. The owner may have fixed this since 16 October | Medium |
| D6 | Matchday screen goes stale after a single-match simulation | site-src/50-operations.js:10 clears the schedule cache before site-src/20-season.js:834-838 uses it. After five single simulations the header still read "0/5 played"; "Simulate All Remaining" then requests an already-played match and fails with "Match already played"; the "]" shortcut is dead | Medium |
| D7 | The engine never records completed passes | Only passes.total is incremented (engine/lib/ballMovement.js:258, 583, 675); 0 completed in 231,036 passes. The grade formula reads this as 0% and subtracts a constant 0.3 from every physics player (lib/web-simulation.js:56-57) | Medium |
| D8 | Players are keyed four different ways by five aggregators | By id (awards), team plus id (season rows), name plus team (Season Stats page), name only (All-Time). After a transfer the scorers board led with 23 goals while the top-scorer award went to a 28-goal player whose best season displays as 20 | Medium |
| D9 | Playoff games copy full physics traces into history.json, which is embedded in every page | lib/gameplay.js:92 spreads each playoff game. Two physics playoff games took history.json from 229 KB to 3.1-3.6 MB and the home page from 552 KB to about 1 MB. Nothing in the code reads the field | Medium |
| D10 | Request bodies corrupt multi-byte characters split across network chunks | serve-cards.js:319 appends chunks to a string. Sent "Stadion Π Ω", stored with two replacement characters, status 200 | Medium |
| D11 | The season-15 fixture list is unbalanced | Concinia Girr 6 home and 3 away; A C Π Labornis City 3 home and 6 away with five straight away games to finish. The current generator gives 5/4 or 4/5 to everyone. 0 of 45 matches played, so it can be regenerated now | Medium |
| D12 | Stored club ratings are stale and screens disagree | The model reads stored team.rating (serve-cards.js:237): Puzi Rell 69 stored against 72.7 fielded. The season table averages the whole roster (site-src/10-core.js:16) while the editor shows the stored value (O Girr 80 against 83). An empty club shows "OVR NaN" | Medium |
| D13 | Headline and story list ignore the size of the story | Headline takes the first scoring story in fixture order (lib/report-writing.js:389-394); stories are cut to five in fixture order (line 441). One edition listed five 3-goal stories and omitted the round's only 4-goal haul | Medium |
| D14 | Background jobs lose their work when anything else is saved meanwhile | A stadium edit during a physics match failed the finished match after 6-9 s; a report job was discarded when a match on another matchday was saved. The toast says "You can keep using the league" | Medium |
| D15 | Development is not reproducible | player-development.js:39-44 and :107 use unseeded Math.random; restoring the pre-development checkpoint and developing again changed 47-58 of 118 ratings. serve-cards.js has 35 Math.random call sites | Medium |
| D16 | Youth intake produces identical clones and always centre-backs | The intake seed is team, season and roster size (lib/gameplay.js:52); four intakes in one season had the same twelve skills, age and height. Position cycling restarts at CB each call | Medium |
| D17 | Penalty goals are never flagged in physics matches | The check looks for the penalty log line on the goal iteration, about 17 iterations (engine clock steps) after the kick (lib/engine-match.js:70). 13 penalty kicks, 7 scored, 0 flagged | Low |
| D18 | Positions other than GK, CB, CM, ST never change rating | No development weights (player-development.js:24-37, 71-73): 0 of 200 runs changed an LW, AM, LB or RB rating. The expansion generator and the season editor menu (7 such positions) create them. No rostered player has one today; four "abroad" entries do | Low |
| D19 | Team pages label fielded players "(sub)" | The page prints the stored starter flag (site-src/10-core.js:1134); flags per club range 0 to 7 against the six actually fielded. At O Girr 8 of 10 are "(sub)", including the season MVP | Low |
| D20 | Lineups and goal-trace labels are stored by name and not refreshed on rename | 7 stale trace labels and 2 stale lineup strings after a rename; everything keyed by id was correct | Low |
| D21 | The awards-race page ranks by different rules from the awards | Keepers ranked by total saves (lib/reports.js:100-103) while the award uses average grade; in one season the award winner was not in the page's top five. No eligibility minimum on the Star Rating board | Low |
| D22 | /api/new-league schedules every club with no roster check | On a copy, 15 clubs were scheduled; a one-player club won 5-3 in the model and the empty club's fixture returned 500, so that season could not be finished | Low |
| D23 | Still captions name incidents nobody recorded | 40 of 80 stills carry a header, dribble, tackle or save caption with no recorded event; 25 name a real player; one caption names the actual scorer as the player denied (lib/illustrations.js:558-559) | Low |
| D24 | Highlight video prints the post-goal score from the first frame | lib/replay-draw.js:19-20 uses the event's final score; white numbers on white (O Torn, contrast 1.00) are blank discs | Low |
| D25 | Two test assertions cannot fail and ten test or script locations read the live season | tests/safety.test.js checks a temp-file name the code never uses; live-data reads in uiloops, upgrade, overhaul, rules, stills and webmodel tests and scripts/measure-engine.js, beyond the three the approved Phase 0 lists | Low |
| D26 | Dead output and dead settings | report.illustrations (75 KB per edition) is saved and never rendered; the "Default number of teams", expansion and contraction preferences and config playersPerTeam and startersPerTeam have no reader; the injured flag is never set | Low |
| D27 | Unknown Statistics sub-routes render a blank page; pages offer actions the season phase forbids | #statistics/leaderboards has no content; "Initialize Playoffs" is offered mid-season and "Start Season N+1" at matchday 0 (server refuses both) | Low |

## 3. Play engine

### What is good and should be protected

- **Determinism.** The same seeded input twice gives byte-identical output, and a read-only probe leaves the result unchanged. Keep child-process seeding and input snapshots as they are.
- **The score law.** 78 of 78 review matches and 24 of 24 check matches ended on a legal final with no error or fallback.
- **No stuck ball, no kickoff exploit.** Longest stationary spell in 60 matches was 204 iterations; 7 of 386 goals came within 300 iterations of a kickoff.
- **Balance at equal skill.** Clone squads split matches evenly; clean tackle rates 46.2% against 45.7% (review) and 45.0% against 43.7% (check).
- **The goalkeeper model.** The project's own 192-match calibration measured 0.95 fewer goals conceded with saving 90 against 55. Keepers matter; they are simply asked rarely.
- **The calibration tooling** (engineChild, calibrate-physics.js, verify-engine.js), which made isolated measurement possible.

### What the evidence showed

Samples are small (36-40 real fixtures, 4-8 matches per controlled arm), so the large effects are solid and the fine percentages are approximate.

| Measure (per match unless stated) | Observed | Sample |
|---|---|---|
| Clean tackle win rate at equal skill, a 4-point gap, a 10-point gap | 45%, 76% against 17%, 99% against 0% | Enumerated from engine/lib/actions.js:303, 352-358 and measured in both passes |
| Clone squads 72 against 68 (the effect of one win against one loss in form) | 6 of 6 won, goals 30-4; check: 16-1 on 4 seeds | Same seeds split 3-3 at equal skill |
| Lower only tackling, agility and strength by 10 | Lost 6 of 6, 0-30 | Lowering the other nine skills instead: 26-27 |
| Real fixtures: correlation of goal difference with a duel-skill index, and with lineup rating | 0.69 and 0.29 | 40 fixtures; the side with the duel edge went 30-3-7 |
| Passes reaching a team-mate, returning to the passer, going to an opponent | 8-9%, 76%, 15-16% | 121,224 passes (review), 12,186 (check) |
| Share of iterations with a player on the ball | 24-26% | 60 and 6 matches |
| Fouls, handballs, free kicks | 253-275, 54, 314-338 | One free kick every 110-114 iterations; no cards exist |
| Shots; share from 300-400 units out (maximum reach 240) | 200-227; about a third | 600-unit pitch; these all come from one decision-table row for shooting above 85 |
| Goal-scoring shot distance (median) | 172-179 units | Shots inside 100 units score 0.6-0.7% |
| On-target shots from within 50 units of the touchline against central | 12.7% against 3.9% scored | 160 of 438 goals came from that wide band |
| Free-kick shots on real fixtures | 24.7% of shots, scoring 1.35% against 2.9% in open play | 6 real fixtures |
| Share of shots by lineup slots 3 and 5 | 86% | Slot 5 scored 144 of 248 goals and is top scorer at 7 of 10 clubs |
| Saves against on-target shots | 3.6-5.5 against 85-98 | 65-83% of shots are deflected by an outfielder first |
| Corners, headers, volleys | 0-0.1, 0, 0 | 78 plus 24 matches |
| Match length | 5,704 to 111,798 iterations | 60 matches; about 8 s mean, 25 s worst at 2 workers |

Reasoning behind the numbers:

- **Duels decide matches.** The tackle rule leaves almost no room for chance once skills differ. On clone squads this is near-certain; on real rosters it is strong but not certain (30 wins, 3 draws, 7 losses for the side with the edge). Shooting skill is close to a yes/no switch: any value above 40 always passes the on-target roll, and reach comes from strength. Strength sits in both the duel and the shot reach, so the controlled arm cannot separate the two.
- **Whole-squad multipliers are far stronger than intended.** Home advantage (+2% and -1%), form momentum (up to plus or minus 9%) and coach rating (-1.25% at 50 to +10.75% at 98; the code comment saying -5% to +9% is wrong) all multiply every skill. Between equal squads they decide the match: home advantage alone moved the tackle rate to 64.5% against 27.3%. In real fixtures they are a strong tilt on top of larger roster gaps (home sides went 24-3-13). The plus or minus 9% momentum and coach cases were not measured directly.
- **The ball is slower than the players.** Every kick gets 50-100 flight steps set by power, not distance, and the passer can touch the ball again after 4 iterations. Possession changes side about 1,000 times a match and the possession figure is meaningless (the side that won 40-1 had 47%).
- **Slots, not positions.** The six starters are placed by roster index, and restart duty is index-coded (free kicks, kickoffs, corners, throw-ins). The restart taker keeps the ball, so the sixth name in the lineup scores whatever his position: O Rell's slot-5 centre-back, rated 54 with shooting 41, has 12 goals.
- **Fitness is cosmetic.** It only goes down and no decision reads it; 68-82% of players end at the floor. Both teams make their changes at the first dead ball after about iteration 8,400-9,800, and slots 1 and 2 account for most players taken off. All four bench players are already eligible. One latent bias: the team that does not kick off has its fitness topped up at kickoff (engine/lib/setPositions.js:578), which matters once fitness affects play.
- **Coach style has no tactical effect.** It adds 2-4% to two or three skills before kickoff and nothing else reads it.
- **No match clock.** Clock endings are drawn before kickoff; one seed stopped at iteration 6,206 in all five arms regardless of score.
- **The instant model is a different league.** On 36 shared fixtures the engine produced 5-0 in 11 (2.3 expected under the model) and a mean margin of 3.22 against 2.44. The model's win probabilities explain engine results no better than a league-average guess.
- **A third of CPU time is string rounding.** common.round takes 32.1% of a match. A whole-number fast path reproduced two saved matches and cut CPU by about a third; add "+ 0" so it never returns negative zero.
- **Timeout margin.** The physics worker stops at 60 s and falls back to the model; the longest match seen took 24.6 s. Realism changes will move match length, so the margin needs watching.

### Suggestions

| Title | What changes for the owner | Effort | Priority | Depends on |
|---|---|---|---|---|
| Realism scorecard script with target bands | Nothing visible; a fixed seed block prints shots, pass completion, fouls, role shares, a skill-gap ladder and seconds per match before and after every engine change. Use real rosters as well as clones | 1.5 | P1 | Owner approves the bands once |
| Graded duel, then re-scale home, momentum, coach and persistent-fatigue multipliers | Upsets happen; a good squad wins more often than not instead of 5-0; all twelve skills on a card mean something | 2.5 | P1 | Scorecard |
| Give the ball a speed; block the passer from re-collecting | Replays show passing moves instead of a scrum; possession figures become meaningful | 3 | P1 | Scorecard; same engine version bump |
| Slots by position, set-piece and all other restart takers by skill, forwards ahead of the ball | The striker you signed is the one who scores; lineup order stops deciding the top-scorer award. Keep a manual override | 2 | P1 | Same round |
| Fouls as a skill-based rarity; no ground-ball handballs; no forced free-kick shots | Matches flow; a free kick becomes worth a line in a report | 1.5 | P1 | Same round |
| Range- and angle-aware shooting, shooting skill as accuracy | Chances near goal, finished by forwards; keepers tested; shot counts that look like football | 3 | P1 | Ball speed |
| Fix engine-derived counters (pass completion, penalty flag) | Pass accuracy and penalty goals become true for physics matches. Re-centre the grade term until ball speed lands, or it stays near -0.26 | 1 | P1 | Shares a timeline version bump with 2.5.1 WP0 |
| Engine speed-up with identical results | Matchdays and every calibration run finish about 1.5 times faster (measured for the rounding change only) | 0.5 | P2 | 2.5.0 golden test |
| One strength function for both methods, with a parity script | Instant and Physics become two speeds of the same league. Must include form momentum in the fit | 3.5-4.5 | P1 | Rating law (section 6); duel fix |
| Fatigue that matters, staggered substitutions | Bench depth and rotation become real decisions | 2 | P2 | Duel fix; fix the kickoff top-up first |
| Coach styles that change how a team plays | Changing a coach visibly changes the football | 3 | P2 | Ball speed, slots |
| A real match clock | Reports and replays can quote a minute; clock endings come from long, tight matches. The model needs a matching rule so there is still one score law | 1.5 | P3 | Engine round |

Tuning five interacting changes together is not included in the per-item figures. Plan on 15-20 agent-days for the round, against 6.5 for the approved 2.5.0 plus 2.5.1.

## 4. Statistics engine

### What is good and should be protected

- **Goal accounting is exact.** Over 117 matches in one audit and 58 in the check, score equals goal events equals player goals, and assists equal assisted events. One caveat: no physics match produced an own goal (0 in 255 goals), so that path is covered only by unit tests; a reconciliation test needs a fixture match containing one.
- **Awards are reproducible and correctly scoped.** An independent implementation returned the same winners; playoffs cannot leak in.
- **Season history is derived, not accumulated** (lib/gameplay.js:66-93), so a correction cannot leave a stale running total. Career totals matched match records for 112 of 112 players.
- **Identities survive rename and transfer** in everything keyed by id, and a finished season is frozen.
- **The outgoing schedule is archived whole**, so new statistics can be backfilled without re-simulating.
- **Provenance labels** per match and per player row exist; they are just not used when numbers are combined.

### What the evidence showed

- **Two grade formulas, one published.** The grade is the per-match star rating that decides four awards. Physics rows use one formula; model and manual rows use another that includes the roster rating and uncapped save credit. Both formulas were recomputed exactly from the code (329 of 329 and 444 of 444 rows). Every keeper who played under both methods graded higher on the model, 9 of 9, by 1.13 on average. The bias cuts both ways: physics concentrates goals (the top scorer takes 71% of his team's goals), so first-choice strikers grade higher on physics.
- **Observed and estimated counters are on different scales but summed together.** Per team-match, physics against model: shots 104-123 against 24, passes 1,295-1,704 against 179, tackles 308-409 against 38, fouls 108-136 against 6. Physics counters also scale with match length, which varies.
- **Appearances ignore playing time.** On physics almost every club withdraws two starters early for low fitness. Withdrawn starters average 30-37% of the match and their replacements 63-70%; each counts as one full appearance (7.8-8.0 rows per team against exactly 6.0 on the model). The on and off iterations are already saved.
- **Playoff output appears in no player total**: 206 goals and 336 appearances over two seasons, including a top scorer's 14 playoff goals.
- **Assists barely exist on physics** (5-8% of goals against 60-64% on the model) because an assist needs a different team-mate's touch within 100 iterations.
- **The grade restates goals.** Correlation with goals is 0.92-0.94 on physics; neither formula has a defensive term; about half of centre-back and midfielder physics appearances grade 2.0 or lower. MVP, top scorer and Field Player went to one player in every season played.
- **Keeper counters do not reconcile** because a blocked shot is not a recorded outcome (about 44-48 "on target" shots against 1.5-1.7 saves and 3.3-3.6 conceded per team-match). The approved 2.5.1 work package WP0 already adds a per-shot outcome and penalty flag.
- **Season rows keep no grade sum, starts, clean sheets or player-of-the-match count**, and the All-Time "Avg Rating" is the roster rating, not performance.
- **Standings stop at points, goal difference, goals for** (serve-cards.js:79), with no head-to-head, and the sort is written in more than one place.
- **Cost of growth.** With 18 physics matches stored, schedule.json reached 32.7 MB and a model save went from 58 ms to about 1.7 s, because every save rewrites and re-aggregates the whole file. New per-row statistics must not add to that file (see section 9).

### Suggestions

| Title | What changes for the owner | Effort | Priority | Depends on |
|---|---|---|---|---|
| One stats module keyed by permanent id, with the reconciliation as a test | Every board, award and career page shows the same number; a transferred player is one line with both clubs. Bundle the module into the page the way faces and kits already are, so no new endpoints are needed | 2.5 | P1 | Phase 0 test hygiene helps |
| One versioned grade formula | Controls shows the formula actually used; a defender or keeper can earn a 4; awards stop depending on which button simulated the match. Applies from the next season | 3-4 | P1 | Owner approves weights; pass counter fix |
| Repair the match-stats editor | Correcting a scorer keeps assists, order, lineups, own goals and the physics replay; grades are recomputed | 1.5-2 | P1 | None |
| Starts and substitute appearances; playing time | Starts and cameo appearances are shown separately. Base eligibility on starts: a playing-time threshold would disqualify regular starters at physics clubs | 1 | P1 | Stats module |
| Put observed and estimated counters on one scale, or stop adding them | A mixed season gives one coherent stat line; Save Leaders and Assist King stop being a proxy for method | 2 | P1 | After the engine round; stats module |
| Shot outcomes: blocked, shots faced, penalty flag on the goal event, reconciliation check | A believable save percentage. An increment of about half a day inside 2.5.1 WP0, one timeline version bump | 0.5 | P1 | 2.5.1 WP0 |
| Playoff statistics as their own line | The champion's playoff run is visible; playoff scorers board and Finals MVP | 0.75 | P2 | Stats module |
| One standings law with head-to-head and a stated fallback | The table says why one club is above another, the same everywhere | 0.5 | P2 | None |
| Lineups and trace labels by id | Old match pages show a renamed player's current name | 0.75 | P2 | None |
| Award set review: distinct awards, clubs listed, a defender's award, Team of the Season | Six awards go to more than one or two strikers; the race page uses the award's rule | 1.5 | P2 | Grade formula, starts |
| Derived metrics: rates, involvement, clean sheets, plus-minus, form, splits | Player and club pages answer who is in form and who carries his club | 2 | P2 | Stats module, starts |
| Club rating history (Elo-style), strength of schedule, head-to-head | A club's rise and fall on one chart. Show an era break: archived seasons average 4.24 goals a match against 7.0 today and have no match order | 1.5 | P2 | Stats module |
| Records book and milestones feeding the reports | A records page that changes during the season; reports notice a 100th goal | 1.5 | P2 | Stats module; supplies facts for a 2.5.2 sentence family |
| Sortable, filterable tables with CSV and JSON export | Rank any column, filter by club or position, take numbers to a spreadsheet (merged with the UI item in section 7) | see section 7 | P2 | Build to 2.5.3 table rules |

## 5. Game and season loop

### What is good and should be protected

- **The season state machine.** Awards before playoffs, development before awards, a second development and a new season before "ready" were each refused with a specific message.
- **Seeded fixtures.** After reopening a season the replayed playoffs gave the identical bracket, champion and final score.
- **Checkpoint and restore** worked every time, and automatic checkpoints precede the destructive routes they cover.
- **Parity under abuse in the instant model.** A club edited to rating 99 finished third. This holds for the model only; in physics a rating-99 player with skills near 58 is an ordinary player.
- **Permanent identities** survive send-abroad and recall; championship rosters are snapshotted.
- **The development curve** is sensible, and development applies exactly once.

### What the evidence showed

- **Form momentum is the strongest factor in model results.** It adds up to 0.09 per side to the per-goal probability. Maximum form against none wins 64.6%; maximum against minimum wins about 83%; a 10-point rating edge wins about 55% and a 24-point edge about 70% (60,000 races per cell). Over 4,000 seasons per arm the spread of points is 44% wider with momentum on (standard deviation 6.23 against 4.32). Playoff games never enter the form window, so form is frozen through the playoffs.
- **Momentum is also what rewards the regular season.** The top seed wins 34% of titles with shipped momentum, 23% at a cap of one third, and 17% with it off; seeds 6-8 together win 8%, then 29%. Cutting momentum alone moves the playoffs toward a lottery.
- **In the instant model, football decisions barely matter.** Fielding a better six is worth about 4 points of win probability, a 99-rated coach instead of 55 about 3, and coach style 40.3% to 45.3% in a fixed order (possession and counter-attack are always best, so it is not a trade-off). A keeper plus five strikers is accepted. In physics, the configured default, the lineup matters a great deal.
- **The two methods read different data.** Kvarianus Bogues against O Labornis City: the model gives Bogues 47.3% wins and 38.7% losses; physics went 0-60 against Bogues across three independent samples (40, 8 and 12 matches). Puzi Rann against O Labornis City: 59% in the model, 35 of 42 in physics.
- **No lifecycle for people.** Five hands-off seasons took fielded age from 31.1 to 35.1 and under-23 players from 11 to 0. Club coaches never age.
- **Regenerated talent is anonymous.** Intake names are "Club Academy season-n"; potential is a hash of the name ("Reso" 1.39, "Resso" 1.04) and is never stored; graduates are rated at the plain skill mean while veterans sit a median 12 above theirs.
- **Player movement has no rules.** A player appeared for two clubs on one matchday; a 96-rated keeper moved to his quarter-final opponent between games; six players added at rating 99 took a roster to 15. The configured roster size of 10 is read by nothing.
- **Most roster edits have no undo.** Skill Shop, add-player, replace-coach, recall, lineup and youth intake write no checkpoint (the list is at serve-cards.js:1636).
- **Loop friction.** A season is about 35 clicks with no "play to end of regular season" or "play out the playoffs". Correcting one statistic after the playoffs clears playoffs and awards even when no score changed; the replay took 13-14 calls and reproduced the same champion.
- **Checkpoints grow without bound**: 2-4 MB each on model-only data, growing about 1.5 MB per season, far more with physics data (section 9).
- **Mislabelled mechanics.** The Hall of Fame holds 22 players, 21 of them "abroad" and recallable; the injured flag is never set; the international flag does nothing except trigger defect D3 at rollover for any flagged player (none is flagged today).

### Suggestions

| Title | What changes for the owner | Effort | Priority | Depends on |
|---|---|---|---|---|
| Skill Shop guard: one shared rating helper, no change when skills are unchanged, checkpoint coverage for the unprotected edit routes | Ticking a flag or nudging one skill no longer costs a star 20-30 points, and there is an undo. Persist today's name-derived potential once so nobody's ceiling changes | 1 | P1 | None; the full rating law is in section 6 |
| Roster health check during the season, captain repair at rollover, auto-pick (merges five reviews' proposals) | Blockers appear on the Season page with links instead of a vanishing toast; untouched clubs field a sensible six. The captain repair alone is about a quarter day using the rule the match engine already applies | 1.5 | P1 | Auto-pick by rating should follow the rating law |
| Size form momentum and show it on the match card | Fewer 8-1-0 and 1-0-8 seasons from mid-table squads; the owner can see why an upset happened | 0.5-1 | P1 | Ship with the playoff qualification change (section 6); physics side belongs to the engine round |
| Checkpoint retention and loop shortcuts | "Play to end of regular season" and "Play out the playoffs"; a correction that leaves seeds unchanged keeps the bracket | 2 | P2 | Storage work in section 9 |
| Tactics and lineup that matter: style match-ups, legal shape, a captain effect | Changing style before a derby becomes a decision with a visible edge. Physics needs skill multipliers calibrated by runs | about 5 | P2 | Momentum, parity |
| Movement rules: two windows, roster limit, eligibility, override with a ledger entry | Transfers become choices; the ledger tells a true story. For the editor, a server-side refusal when the submitted list is shorter than the roster is enough | 3 | P2 | Automatic offseason |
| Injuries, suspensions and fatigue that use the bench | Players seven to ten matter. Persistent fatigue already exists as a setting; turning it on changes physics inputs | 2.5 | P2 | Auto-pick; schedule before the 2.5.1 fit |
| Objectives, records book and a real Hall of Fame | Mid-table seasons get a storyline; the Hall becomes an honour | 3 | P3 | Automatic offseason |
| Remove dead settings | Preferences stop offering fields that change nothing | within the sweep | P3 | None |

## 6. League world and balance

### What is good and should be protected

- **The model's headline rates were reproduced by an independent implementation** (20,000 seasons, no server): home 48.4%, draw 12.5%, away 39.1%, 7.45 goals a match, clock endings 4.1%.
- **The server and store under load.** About 190 full seasons over HTTP on temp copies with no failed mutation.
- **The current fixture generator is fair** (5/4 or 4/5 at 10 clubs); the live imbalance comes from an older list.
- **The league is healthy once turnover exists.** With retirement at 35 and academy intake, rating holds at 71-75 and age at 25-27 with 5-7 different champions in 12 seasons.
- **Clean identities** in live data, and a playoff bracket with sudden-death overtime that works as designed.

### What the evidence showed

- **Hands-off decay.** Twelve seasons: mean rating 72.2 to 55.3, mean age 30.5 to 41.5, oldest player 51, 29 of 97 at the rating floor of 40, one club winning 8 of 12 titles, the young-player award given in 2 of 12 seasons.
- **Where the rating gap comes from.** Stored ratings sit 12.0 above the plain skill mean on average and 5.5 above the position-weighted mean (correlation 0.79). The main source is /api/add-player (serve-cards.js:1403-1423), which stores whatever rating is typed and draws skills at random around 56: 26 of 112 players carry that signature, including 8 of 10 at Kvarianus Bogues and 7 of 10 at O Girr. Rescaling Bogues' skills to their ratings turned 8-0-0 against them into 2-2-4 over 8 physics matches.
- **Four rating paths**: hand-set values, the plain mean (Skill Shop, international boost, intake, expansion), rating plus a weighted change (development), and add-player.
- **Steepness differs as well as ordering.** A 14-point weighted-skill gap won every physics match; the model gives the league's full 13-point rating range 58%. One rating law fixes ordering only.
- **Momentum in rating terms.** One rating point is 0.0048 of per-goal probability, so the momentum limit equals about 19 rating points per side; the league's range is 13 and home advantage 5.5.
- **The table says little.** Over 20,000 seasons the single-season rank correlation between strength and position is 0.31; a top-three club misses the top eight in 28% of seasons; the strongest club tops the table 24.6% and wins the title 26.1%; eighth and ninth are level on points in 18.8% of seasons. A double round robin lifts the correlation to 0.42 and cuts that tie to 10.6% but does not raise the strongest club's title chance, because the eight-club playoff still decides it.
- **Fifteen clubs, ten playing.** Kiel Torn has 8 players, L. B. Rann 4, Verayet Olympus 2, A C Π Rell 1, A C Π Qued 0. Thirty-eight unattached players exist (15 at idle clubs, 21 abroad, 2 at non-LFA clubs). Starter flags are wrong at 7 of 10 scheduled clubs; Kvarianus Bogues flags two goalkeepers and fields no midfielder.
- **Intake drift.** Twelve seasons of retire-and-replace: centre-backs 19 to 56, strikers 28 to 7, goalkeepers 19 to 10, 87 of 100 players academy-named.
- **Coaches.** In the model the coach is worth about half as much as the squad; every style is a net bonus (3.2 to 7.8 rating points). In the engine a coach rated under 55 lowers every skill, so the methods disagree on sign.
- **The archive is a separate world.** Seasons 1-13 hold the same 120 players, none matching a current one; 856 of 858 results have nobody on five goals. In 13 archived seasons the table-topper never won the title; O Girr hold six.
- **Derbies.** 25 of 45 fixtures are flagged (7 "local" by name prefix, 18 by four or more past meetings); one same-town pair is missed. Approved 2.5.2 decision D18 already covers the rule.

### Suggestions

| Title | What changes for the owner | Effort | Priority | Depends on |
|---|---|---|---|---|
| Pre-season data repair, dry run first | One captain per club, fixtures regenerated at 5/4, starter flags set, club ratings recomputed, nameless coaches parked. Fixture regeneration is only possible before matchday 1 | 1 | P1 | Owner sign-off: it rewrites live data |
| One rating law for every path, including add-player and recall | The card number predicts results in both methods; one skill edit moves a rating by a point or two | 3-4 | P1 | Owner's choice of direction (section 11) |
| Retirement and academy inside the development step, seeded | Farewells, named debutants, a young-player award every year, no manual chore; restoring a checkpoint no longer re-rolls an offseason. Fill the scarcest position, guarantee two keepers, vary the intake seed. A criteria-based Hall of Fame can be split out | 5-6 | P1 | Rating law |
| Playoff qualification and calendar options; head-to-head tie-break | The regular season is rewarded by the format, not by frozen form. Fewer places with byes does more for the title race than a double round robin | 1.5 | P2 | Ship with the momentum change |
| Club status and a re-entry draft to 12 clubs | The season-13 champions return; settings and league agree; no club sits with one player. /api/new-league gets a roster check | 2.5 | P2 | Data repair; easier after the academy |
| Era-aware history and records | Records stop comparing 4-goal games with 7-goal games; old seasons become lore | 1 | P2 | None |
| Six-a-side expansion clubs | A new club arrives as a real squad. Target the four abroad entries, the recall route and the editor's position menu | 0.5 | P2 | Rating law, academy |
| League health page and a world-simulation check | Ageing squads and thin positions are visible early; a test stops decay or inflation returning | 1.5 | P3 | Seeded development |
| Reverse-order academy pick | A yearly draft-day story and a route back for the bottom clubs | 1.5 | P3 | Academy |
| Coach style as a real choice, in both methods | Hiring a coach becomes a decision with a downside | 1 (model only) | P3 | Momentum sizing |

## 7. User interface

### What is good and should be protected

- **Responsive basics.** None of 32 routes overflows the page at 1440 px or 375 px in either theme. The only console error is a missing favicon.
- **Server guards.** Out-of-phase actions and illegal scores are refused with readable messages.
- **The season phase strip**, the kit pages, the Start Season dialog and the transfer dialog.
- **Physics extras work end to end**: goal replays, territory strip, heatmap, shot map, MP4 export in about 4 s.
- **Provenance labels** on every card and empty states on the core season screens.

### What the evidence showed

- **Playoff games have no match detail.** The page prints one score line per game although scorers, player of the match and replays are stored. It has no method selector and posts an empty body, so the configured physics method always applies.
- **"Instant" is not instant.** One model match costs six requests, including two full refetches of league and history, behind a 600 ms poll: about 3 s per match and 5-7 s per matchday. Server time is 25-51 ms only while no physics match is stored; it was 86-124 ms with one and 258-360 ms with five.
- **Physics feedback is one static line**, and every toast, including "Job started", has the red error border.
- **A failed physics match is saved as a model result** with a raw command line as the explanation. This is documented, intended behaviour, so it is a decision to revisit rather than a defect; simulate routes write no checkpoint.
- **The match centre is hard to read**: "goal, name, iteration 8898", no minutes, no starter or substitute marker, only goals, assists and saves per player.
- **The lineup tool is bare**: ten checkboxes showing name and position, pre-checked from stale flags, no rating or count.
- **Editors lose work silently.** 553 form controls with one Save button; leaving the page discards edits without a prompt. "Apply Development" changes 112 players on one click.
- **No table sorts and there is no global search.** The players directory is 112 cards, 11,235 px tall on a phone.
- **Home is a weak first screen.** Its button says "View playoffs" whatever the next step is; "15 Teams" with 10 playing; a completed-seasons count that ignores 13 archived seasons; O Girr "Titles: 1" beside text listing six. Hall of Fame, Skill Shop, Preferences and the editor are reachable only from Home tiles.
- **Dead ends.** After "Calculate Season Awards" there is no button toward development. The Jobs page is over 7,000 px of rows without club names.
- **On a phone the first fixture starts at 703 px of 812**, and below the fold on a completed matchday.

### Suggestions

| Title | What changes for the owner | Effort | Priority | Depends on |
|---|---|---|---|---|
| Fix the matchday refresh, including the stale "Simulate All" handler, with a behavioural test | True counts after each match, a working "Matchday complete" button and keyboard loop | 0.5 | P1 | Land before 2.5.3 WP1 |
| Playoff match cards and round-level simulation | The final becomes the best-presented match; playoffs take a handful of clicks instead of 12-16. Needs playoff-aware routes for highlights and edits | 3 | P1 | None |
| Fast path for instant matches and season fast-forward | An instant matchday in well under a second while no physics data sits in the schedule; "Simulate to..." with a stop button | 1.5 | P1 | Refresh fix; payload trimming (section 9) |
| Rollover pre-flight checklist with fix links | Blockers listed in the page and dialog (merged with the health check in section 5) | see section 5 | P1 | None |
| Editor safety: dirty state, leave guard, confirmation for development | Edits are never lost by a stray click; development asks first and offers an undo | 1 | P2 | Leave 2.5.3 dialog decisions alone |
| Live feedback for physics matches | Step 1 (half a day): elapsed timer and Cancel on the card. Step 2: running score and "watch as live" | 3 | P2 | None |
| Ask before replacing a failed physics match with a model result | No result is decided by a different simulator without the owner's say | 1 | P2 | Owner decision |
| Match centre v2: minutes, full player stats, linked timeline | Read how a match unfolded instead of decoding iterations | 2.5 | P2 | Pass counter fix; a shared clock mapping |
| One sortable table component, players directory, global search, export | Any column ranks on a click; any player is two keystrokes away | 3-4 | P2 | Build to 2.5.3 WP3 rules |
| Season dashboard as home | One screen answers "where am I and what next", including at matchday 0 | 2.5 | P2 | None |
| Matchday centre layout | First fixture on screen without scrolling; the table moves after each result | 3 | P2 | Refresh fix; coordinate with 2.5.3 |
| Consistency sweep: one OVR rule, not-found pages, phase-aware buttons, readable Jobs, toast types | Numbers agree across screens; no blank pages; no buttons the phase forbids | 1.5 | P3 | None |
| Comparison views | Two clubs or two strikers side by side before a derby | 2 | P3 | Search |

## 8. Narrative and media

### What is good and should be protected

- **Fact discipline in the text.** A machine check of 108 claims across 8 editions found no error; partial editions are labelled; interviews are marked fictional.
- **Unattended highlight export** with a fallback encoder and safe temp-file handling.
- **One replay renderer** (lib/replay-draw.js) serves browser and video.
- **lib/kits.js** as the single source for kits, and the gated photo pipeline (off by default, no downloads unless allowed, labelled "AI illustration").
- **A rich preview payload** (head-to-head, form, titles, key players, coach styles, standings) already exists.

### What the evidence showed

- **The sameness is structural.** A scorer with 3 or more goals appeared in 42 of 60 matches across both samples, and 4 or more in 14 of 60, so most reports take the "scorer" angle. Wider word pools (2.5.2) do not change which angle is chosen.
- **Interviews do not sound like different people.** In each of two four-edition blocks about 52 of 75 answer sentences were also spoken by someone else, with 6 distinct questions in 40. 2.5.2 already targets this.
- **The highlight video undersells the data.** The pitch fills 24% of a 960x540 frame; each goal gets 2.0 s (about 92 iterations per second against 50 in the browser); the goal is visible for about one frame before the cut to the restart; no title card, full-time card or sound. Of ten active clubs, two have shirt numbers under 3:1 contrast.
- **Kits from 2.4 are never worn in a match visual.** By a hue-aware measure about 3 to 6 of 45 fixtures look alike; O Girr against O Rell is identical.
- **The lead still is a penalty in 33 of 60 matches**, a bigger source of picture sameness than the pose count.
- **Stills can be reused.** They render near-black in the installed canvas only because 12 gradient stops use rgba or transparent colours; rewriting those renders correctly.
- **One coverage format.** The preview page shows one line per fixture; the season retrospective is three sentences; there is no news feed or ratings piece.
- **kokoro-js is installed and wired to nothing** (about 400 MB with its runtimes; no model weights on disk). Windows speech produced a 14 s recap in about half a second, byte-identical across runs. Neither pass could listen to it.
- **Portraits.** 1 of 127 people has one, and it contradicts his record.
- **Highlight caching and determinism.** An existing clip is always reused, so a renderer improvement never refreshes old clips; the GPU and fallback encoders produce different files for the same match.
- **Export cost.** Reports with one or two clips took 5.0-5.8 s against 0.3-0.4 s with none; a five-fixture physics matchday exports five clips in one request.

### Suggestions

| Title | What changes for the owner | Effort | Priority | Depends on |
|---|---|---|---|---|
| Rank the round's stories and set thresholds relative to the league | Headlines name the real story. Rank before the five-story cap; use "the round's best" or a season best, since 4-goal hauls happen in most rounds | 1 | P1 | Do inside 2.5.2 |
| Pick a kit per fixture and use it in every match visual | The 2.4 kits appear on the pitch; white shirts get dark numbers. The clash rule must consider hue | 1 | P1 | None |
| Highlight package v2 | A 30-40 s clip you can follow: landscape pitch, scoreboard that flips at the goal, hold on the goal, title and full-time cards. Put renderer version and encoder in the file name; run as its own media job | 2.5 | P1 | After 2.5 (the renderer is on the 2.5 "never touched" list); kits |
| Fact-gate the still captions | Pictures stop asserting things that did not happen | 0.5 | P1 | Outside the 2.5 file list |
| A real matchday preview page | Something to read before Simulate, and a printable programme | 1.5 | P1 | None |
| Matchday reel and Goal of the Week | One video per round to watch first | 1 | P2 | Highlight v2 |
| Player ratings and Team of the Matchday | A weekly talking point and a running tally | 1.5 | P2 | Kits; trustworthy grades |
| Season annual | A keepsake and a proper close to each season | 1.5 | P2 | None |
| League news feed with transfer and milestone stories | The home page shows what changed since the last visit | 2 | P2 | 2.5.2 thread narration |
| Live text commentary and watch-live mode (physics only) | A match unfolds, with tension at 4-4 | 2.5 | P2 | Better after 2.5.1 |
| Spoken recaps | A radio-style round-up. Start with Windows speech; kokoro only as an opt-in download | 2 | P2 | Highlight v2; owner decision |
| Shareable PNG cards; retire cards.js | One-click images. Stills, kits and faces can be reused after the gradient fix | under 1.5 | P3 | Kits |
| One identity policy for faces and photos | Squads look like one league | 1 | P3 | None |
| Media hygiene: show or stop generating the animated illustration | Smaller saved editions | 0.5 | P3 | Decide before the 2.5.2 acceptance test pins the payload |
| Opt-in generative clips for idents only | A few seconds of atmosphere. High quality risk; last or not at all | 3 | P3 | Highlight v2 |

## 9. Architecture and reliability

### What is good and should be protected

- **The transaction store** (lib/store.js): the journal is the commit point, stale work is rejected, a validation failure aborts the transaction.
- **Automatic checkpoints** made a cross-site league reset recoverable.
- **Loopback-only binding, traversal resistance, no secret leakage** (canary keys appeared on no surface), escaped data injection, a 2 MB body cap.
- **Physics in a child process** with a timeout and an explicit fallback label.
- **Isolated tests**, a 17-line build with no bundler, durable jobs with explicit "interrupted" state.
- **Today's performance**: 0.2 s startup, 81 MB memory, home page in about 20 ms.

### What the evidence showed

- **Physics payloads are stored inline and pretty-printed.** One match is 252-335 KB compact and 1.7-2.3 MB in schedule.json (goal traces are 71-76%). A 45-fixture physics season is 85-88 MB (extrapolated from four measured matches; timings measured at that size): saves touching the schedule take 2.6-3.1 s, checkpoint-creating edits 2.3-2.5 s, memory peaks at 640-770 MB. League-only edits stay at 13 ms.
- **Checkpoints hit a wall.** Each is a full copy and none is ever deleted. With five physics seasons on disk a checkpointed edit took 8.4 s and nearly 2 GB of memory; with six it failed with "Invalid string length" (the journal is one string, limit about 537 million characters). Development, rollover, transfers and the season editor all take this path.
- **Receipts and jobs grow without limit.** One physics job leaves a 1.3-1.7 MB receipt duplicating the match.
- **Validation is shape-only.** Stored as sent: an object as a player name, position "QUARTERBACK", age -40, a 1 MB stadium name. The evidenced breakage is the season editor (500 afterwards); a full season still completed.
- **Seventeen routes have no test.**
- **Operations.** Errors log the message only; the launcher overwrites logs and does not notice a dead server; machine-specific paths are in tracked config and injected into the page; /api/health reports no version; backups are same-disk only.
- **One 1,290-line handler** with repeated logic; clock and extension flags are derived inline rather than in rules.js.

### Suggestions

| Title | What changes for the owner | Effort | Priority | Depends on |
|---|---|---|---|---|
| Request gate: same-origin POSTs, known Host, 404 for POSTs outside /api, crash logging | Another tab can no longer edit, reset or stop the league. Keep the /api/health probe that the approved Phase 0 lock fix relies on | 0.5 | P1 | None |
| Decode request bodies once | Names with Greek or accented letters cannot be silently damaged | 0.25 | P1 | None |
| Stop copying playoff traces into history.json | Page loads stay near half a megabyte | 0.25 | P1 | None |
| Keep heavy physics detail out of schedule.json and history.json | Late-season saves as fast as the first; the Season page stops downloading megabytes after each match. Name detail files by content or seed-plus-input so an old checkpoint never points at a different replay | 3-4 | P1 | Must land before 2.5.1 WP0 |
| Checkpoint, receipt and job retention | Keep manual checkpoints and the last ten automatic ones; the size wall goes away. The journal must be compact too | 1 | P1 | Simpler after the split |
| Refuse league edits during a match job; let jobs that collide retry once | A finished match or report is never thrown away | 0.5 | P2 | None |
| One small validation module | A mistaken request gets a clear refusal; error text stops exposing local paths | 1 | P2 | Request gate |
| Close the test gaps | Tests stop depending on the live season; untested routes get smoke tests; a guard fails when a new POST route has no test | 1 | P2 | Phase 0 fixture swap |
| Remove unused packages, retire dead files | Installed size falls from about 485 MB to about 87 MB | 0.25 | P2 | Owner decisions on kokoro-js and cards |
| Logs, launcher, local config, off-disk backup, version in /api/health | A log that says what and when; one-command backup | 1 | P3 | None |
| Decompose the router gradually behind a route table | Later features land with fewer hand-threaded lists | 2.5 | P3 | Test gaps, validation |

## 10. How this fits the approved 2.5 programme

**Slots into Phase 0 (stale writer lock, test hygiene).** Request gate, body decoding, playoff trace trim, matchday refresh fix, Skill Shop guard with checkpoint coverage, captain repair at rollover, and the seven further live-data test reads. The data repair (fixtures, starter flags) also belongs here in time, but it turns a half-day scope into one that rewrites live data, so it needs your sign-off.

**Slots into 2.5.0 (physics calibration round 2).** The realism scorecard reuses its calibration scripts; the engine speed-up lands with its golden test. The physics side of momentum should change after the 2.5.0 measurement (which runs with momentum at zero) and before the 2.5.1 fit.

**Slots into 2.5.1 (shot quality).** The blocked-shot outcome, shots faced and penalty flag on the goal event are about half a day inside WP0. Pass completion and the penalty fix can share its timeline version bump. The storage split must land before WP0 adds per-shot fields.

**Slots into 2.5.2 (narrative variety).** Story ranking and relative thresholds; the decision on the animated illustration before the acceptance test pins it; the records and milestone facts that its "milestone" sentence family needs; same-town derby labels with decision D18.

**Slots into 2.5.3 (accessibility and theme).** Build the sortable table once to its rules; coordinate the matchday layout and dialogs with its work packages.

**Arguments for re-ordering.**

1. **Engine realism before the big measurements.** 2.5.0 spends days proving a kickoff slot bias of at most 0.8 goals, and 2.5.1 fits a model pinned to the engine version. The duel, ball-speed, role, foul and shooting fixes each change every seeded outcome and would void both. What survives any order: Phase 0, the golden test, the openingKickoff flag, the mirror-lockstep locator, the processing-order fix and the calibration scripts. The cost is real: 15-20 agent-days against 6.5.
2. **Storage before WP0**, not merely before 2.5.1.
3. **Statistics integrity in parallel with 2.5.1, not ahead of it.** The stats review asked for it first, on the grounds that shot quality would be fitted to counters that do not add up. The check showed 2.5.1 fits its own shot-to-goal linkage and already accounts for deflections; the two touch different files.
4. **The rating law before any model-to-physics alignment.** A fit on "rating gap" is ill-posed while physics does not read rating.

**Proposed order after Phase 0.** 2.5.2 and 2.5.3 are independent and can run at any point.

| Release | Theme | Contents | Rough size (agent-days) |
|---|---|---|---|
| 2.6 | Storage and safety | Match detail split, retention, job collisions, validation, test gaps, unused packages, logs and backup | 8-9 |
| 2.7 | Statistics integrity (can run in parallel) | Stats module, grade formula, editor repair, starts, playoff line, standings law, lineups by id | 9-10 |
| 2.8 | One league, part 1 | Rating law, data repair, health check and auto-pick, model momentum with playoff qualification | 7-9 |
| 2.9 | Engine realism A | Scorecard, graded duel and multipliers, ball speed, slots by position | about 9 plus tuning |
| 2.10 | Engine realism B, then measure | Fouls, shooting, counters, speed-up; then the 2.5.0 factorial, the 2.5.1 fit, the parity fit and the common counter scale | 10-12 |
| 2.11 | Living league | Automatic offseason, club status and draft, expansion squads, era history, world-simulation check | 10-11 |
| 2.12 | Matchday experience A | Playoff cards and round simulation, instant fast path, physics feedback step 1, editor safety, dashboard, consistency sweep | 10 |
| 2.13 | Matchday experience B | Sortable tables, directory, search and export; matchday centre; match centre v2 | 9-10 |
| 2.14 | Media | Kits per fixture, highlight v2, captions, preview page, reel, ratings and Team of the Matchday, season annual | 9-10 |
| Later | Depth | Tactics, injuries, movement rules, fatigue, coach styles, match clock, records and objectives, derived metrics, club rating history, awards review, news feed, live text, spoken recaps, comparison views, router decomposition | as chosen |

## 11. Decisions for the owner

1. **Re-order 2.5?** Recommended default: yes. Do Phase 0 (expanded), the 2.5.0 tooling, 2.5.2 and 2.5.3 now; hold the 1,920-match kickoff factorial and the 2.5.1 fit until after the engine round.
2. **Direction of the rating law.** (a) Keep ratings and rescale skills: cards unchanged, physics results change. (b) Keep skills and recompute ratings: physics unchanged, displayed ratings fall about 5.5 on average and club order changes. Recommended default: (a). The check gives direct evidence for it, and with 0 physics matches played it costs nothing now.
3. **Which method is the reference?** Fitting the model to today's engine would make instant matches nearly as lopsided as physics. Recommended default: the engine after the realism round; until then, only correct the model's inputs.
4. **How streaky should the league be?** Recommended default: cap momentum at about a third, let playoff results update form or switch it off in the playoffs, show the modifier, and ship with decision 5.
5. **Playoff places.** Recommended default: keep the single round robin, qualify six with the top two going straight to the semi-finals, add head-to-head. A double round robin improves the table but not the title race.
6. **Second division?** Reviews disagree: one proposes it for stakes; the other advises against it with only 135 players. Recommended default: no for now; go to 12 clubs first.
7. **Which dormant clubs live?** Recommended default: restaff Kiel Torn and L. B. Rann; keep the other three dormant with history intact.
8. **Retirement and Hall of Fame.** Recommended default: a proposed list you can veto, a phased first season (about 17 retirements would otherwise land at once), and a Hall with stated criteria plus hand induction.
9. **Physics failure.** Recommended default: stop and ask ("Retry physics" or "Use instant model"), with a preference for batches. This reverses documented behaviour.
10. **Grade weights and awards.** Recommended default: one published formula from next season, eligibility by starts, awards review afterwards.
11. **Captains.** Which of the two flagged players keeps the armband at Puzi Rell and O Torn.
12. **Live data repair in Phase 0?** Recommended default: yes for fixture regeneration, since it is only possible before matchday 1.
13. **kokoro-js.** Recommended default: remove it unless you want spoken recaps; if you do, start with Windows speech and keep kokoro as an opt-in download.
14. **cards.js and cards/.** Recommended default: archive rather than delete.
15. **What a derby is.** Same town, same name family, or four past meetings. Recommended default: same town in config, and decide whether "four meetings" still counts.
16. **The archive.** Recommended default: label seasons 1-13 a classic era with separate records.
17. **Realism target bands.** A judgement about small-sided football, approved once before engine work starts.
18. **Highlight layout.** Landscape changes the in-browser replay too. Recommended default: accept it, check at 375 px.
19. **The international flag.** Recommended default: remove it from the Skill Shop now; consider an All-Star fixture later.
20. **Movement rules.** Recommended default: when added, keep a commissioner override that writes a ledger entry.

## 12. Quick wins (at most one agent-day each)

| Item | Effort | Section |
|---|---|---|
| Request gate and crash fix | 0.5 | 9 |
| Decode request bodies once | 0.25 | 9 |
| Stop playoff traces entering history.json | 0.25 | 9 |
| Matchday refresh fix | 0.5 | 7 |
| Captain repair at rollover | 0.25 | 5 |
| Show roster problems in the season lifecycle | 0.25 | 5 |
| Skill Shop guard, shared rating helper, checkpoint coverage | 1 | 5 |
| Pre-season data repair including fixture regeneration | 1 | 6 |
| Momentum cap in the model, with the modifier shown | 0.5 | 5 |
| Engine speed-up (rounding fast path) | 0.5 | 3 |
| Fix engine counters (pass completion, penalty flag) | 1 | 3 |
| Shot outcome increment inside 2.5.1 WP0 | 0.5 | 4 |
| Story ranking in 2.5.2 | 1 | 8 |
| Fact-gate still captions | 0.5 | 8 |
| Kit per fixture | 1 | 8 |
| Media hygiene decision on the animated illustration | 0.5 | 8 |
| One standings law | 0.5 | 4 |
| Playoff statistics line | 0.75 | 4 |
| Lineups and trace labels by id | 0.75 | 4 |
| Starts against substitute appearances | 1 | 4 |
| Refuse league edits during a match job | 0.5 | 9 |
| Checkpoint and receipt retention | 1 | 9 |
| Validation module | 1 | 9 |
| Close the test gaps | 1 | 9 |
| Remove unused packages | 0.25 | 9 |
| Editor safety | 1 | 7 |
| Physics feedback step 1 (timer and Cancel on the card) | 0.5 | 7 |
| Era-aware history | 1 | 6 |
| Six-a-side expansion clubs | 0.5 | 6 |

## 13. Closing note: what was not verified

- **Not re-checked by the second pass:** that the standings sort exists in four places (two confirmed); the absence of any CSV or JSON export; the statistic that development is unrelated to performance (and the suggestion to let performance influence development, which rests on it); team colours used as text and light-theme star glyphs; the 12 MB all-physics schedule projection from the UI review (other measurements point the same way); the small plural slips in report text.
- **Measured by nobody:** the plus or minus 9% momentum and coach-rating multipliers inside physics; whether coach style is lopsided in physics; whether hex codes in portrait prompts cause wrong kit colours; the paid AI report path (no key may be used); how the launcher's log redirection behaves.
- **Method limits.** The cross-origin browser test used two loopback origins, so it does not exercise a browser's prompt for public sites reaching local servers; the HTTP-level reproduction stands. Video was judged from frames and timing, not playback, and no audio was listened to. Physics samples are small; the engine review ran 78 matches against a 60-match budget.
- **Snapshot age.** The league data is dated 16 October. The captain defect and the fixture imbalance may already have been fixed.
- **Disagreements kept visible.** Second division against "no second division"; statistics integrity before 2.5.1 against in parallel; whether payload trimming is urgent (it is, on the physics path); momentum cuts against regular-season stakes.
- **Housekeeping.** The browser tool used by the UI passes wrote console logs and page snapshots into C:\whale_dashboard\.playwright-mcp. The private review copies under the scratchpad are in various seasons and can be deleted.