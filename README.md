# Kadam · कदम

A study plan that shows only the thing to do now. Built for one INI-CET attempt on 22 May 2027 (tentative date).

Static site, no build step, no server, no tracking. Progress stays in the phone's browser storage.

## What it does

- **Today**: tap the subject for the day. Its next videos lead the page, unticked work from before comes below. Then one step at a time with a timer.
- **Subjects**: each subject laid out like the CoreBTR app: its videos (watched, revised), every topic QBank, and the three smart modules (#ZVRecommended, PYQs, all excluding PYQs), each with its own tick. Marrow modules are listed by how often their topics are asked.
- **Plan**: four rounds, the next seven days, exam countdowns. Dates move by themselves when a day is missed.
- **More**: mistakes list, important topics with ticks, rules, settings, backup.

## The plan

| Round | Ends about | Work |
|---|---|---|
| First | 1 Feb 2027 | each video once, same-day recall, ZV Recommended questions |
| Second | 8 Mar | revision 2, remaining CoreBTR PYQs, Marrow NEET PG 2022 to 2026 papers, Marrow group 1 |
| Third | 30 Apr | revision 3, rest of CoreBTR questions, INI-CET 2021-22 papers, Marrow groups 2 and 3, then NEET PG 2018-21 and AIIMS 2017-20 papers |
| INI-CET sprint | 17 May | revision 4, INI-CET 2023 to 2026 papers, a quarter of Marrow questions again |

All 835 Marrow modules (16,181 questions) and all 9,709 CoreBTR questions and all 6,118 Marrow PYQ questions are scheduled before the exam, with no spare days. This needs 9 hours a day in December, 10 in January and 11 from February, Sundays for tests. Group 3 closes the third round so that a late week costs the least-asked modules first.

## Code map

| Path | Role |
|---|---|
| `js/plan.js` | Planner. Pure functions, no DOM. Queue of cards, daily capacity, forward simulation |
| `js/app.js` | Screens, saved state (`localStorage` key `kadam-v1`), timer |
| `js/data.js` | Generated. Do not edit |
| `tools/build_data.py` | Builds `js/data.js` from `tools/source/*.txt` |
| `tests/plan.test.js` | Checks totals, no repeats, and that everything ends before the exam |
| `sw.js` | Cache-first service worker. Each `VERSION` precaches a complete copy; the page reloads itself once when a new one is ready. Raise `VERSION` on each release |

```sh
python3 tools/build_data.py   # after editing tools/source
node tests/plan.test.js       # before every push
```

## Rules worth knowing before changing anything

- The study day changes at 04:00, not midnight.
- There is no "overdue" state, on purpose. In the first round new videos of the chosen subject (`S.set.focus`) lead, and watched topics with revision or questions left get about a third of the day, below them. Never let old work fill the top of the page: that is what made him stop opening the app (26 Dec 2026).
- New topics never jump the subject's order. If the next topic is longer than the time left, `propose` puts only its first steps on the page (`cut[id]` = number of steps, up to 5 cards a day in the first round so the end dates do not slip) and names the rest as next study day's work. Before 1.9.1 it was skipped for a shorter later topic, and he thought it was lost.
- On the Today page a line through a step means one thing: done. Tapping a step writes the same tick the Subjects page shows. "Not today" is a separate button and only dims the step (`days[date].skip`); the step stays in the plan. Before 1.9.0 the strike meant "not today", and he read it as finished.
- Ticks are saved under each step's own name (`step.k`), not its place in a card: `a:ren:0#1` (first round), `b:ren:pyq:0`, `f:ren:rest:0`, `M:Medicine|2` (a Marrow module), `c:ren:again:3`. Sittings can therefore regroup after a data fix without moving a tick. Renaming a step loses its tick, so add a migration (`migrate` in `plan.js` shows the pattern; `S.k2` marks it done).
- Marrow groups are frozen in `tools/source/groups.txt`. A new module needs a line there, or it gets a group from the name matching.
- All 6,118 Marrow PYQ questions are planned at 1 minute each (repeats of CoreBTR PYQs). The oldest papers are the last cards of the third round, so lost days cost those first. The sprint repeats 25% of Marrow QBank questions only.
- CoreBTR has 126 videos but 206 topic QBanks. Never show one as the other. `tools/source/qtopics.txt` holds the Questions tab as the app lists it (4 Dec 2026, General Pathology updated 22 Dec). The test compares every subject with it.
- A bank tick (`Q:pat:0`, `S:pat:zv`) also marks the plan steps it covers. `S.via` records which, so unticking takes back only those.
- ZV and PYQ counts per video are shared out from subject totals, so they are estimates. Module tiers come from matching names to the important-topics list, also an estimate.
- Time assumptions: first round 2 minutes per question, later rounds 1.5, videos at 1.25x. The first revision gets 1.5 minutes per minute of video (`REV_FIRST`), about 5 minutes a BTR page with writing. Later revisions are deliberately shorter.
- "I have watched this already" on a card and "Tick what I have already finished" mark work done without the app.
