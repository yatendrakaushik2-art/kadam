# Kadam · कदम

A study plan that shows only the thing to do now. Built for one INI-CET attempt on 22 May 2027 (tentative date).

Static site, no build step, no server, no tracking. Progress stays in the phone's browser storage.

## What it does

- **Today**: pick the day's page in the morning (at most four cards), then see one step at a time with a timer.
- **Subjects**: every topic with three marks: video, recall, questions. Marrow modules are listed by how often their topics are asked.
- **Plan**: four rounds, the next seven days, exam countdowns. Dates move by themselves when a day is missed.
- **More**: mistakes list, important topics with ticks, rules, settings, backup.

## The plan

| Round | Ends about | Work |
|---|---|---|
| First | 29 Jan 2027 | each video once, same-day recall, ZV Recommended questions |
| Second | 5 Mar | revision 2, remaining CoreBTR PYQs, Marrow group 1 |
| Third | 21 Apr | revision 3, rest of CoreBTR questions, Marrow groups 2 and 3 |
| INI-CET sprint | 13 May | revision 4, INI-CET 2023 to 2026 papers, wrong questions again |

All 835 Marrow modules (16,181 questions) and all 9,707 CoreBTR questions are scheduled before the exam. This needs 7 hours a day in January, 9 in February and 10 from March, Sundays for tests. Group 3 closes the third round so that a late week costs the least-asked modules first.

## Code map

| Path | Role |
|---|---|
| `js/plan.js` | Planner. Pure functions, no DOM. Queue of cards, daily capacity, forward simulation |
| `js/app.js` | Screens, saved state (`localStorage` key `kadam-v1`), timer |
| `js/data.js` | Generated. Do not edit |
| `tools/build_data.py` | Builds `js/data.js` from `tools/source/*.txt` |
| `tests/plan.test.js` | Checks totals, no repeats, and that everything ends before the exam |
| `sw.js` | Network-first service worker. Raise `VERSION` on each release |

```sh
python3 tools/build_data.py   # after editing tools/source
node tests/plan.test.js       # before every push
```

## Rules worth knowing before changing anything

- The study day changes at 04:00, not midnight.
- There is no "overdue" state, on purpose. Unfinished cards are simply next.
- Card ids (`a:ren:0`) are saved on the phone. Changing them loses progress, so add a migration.
- Question counts per topic are shared out from subject totals, so they are estimates. Module tiers come from matching names to the important-topics list, also an estimate.
- Time assumptions: 1.5 minutes per question with its explanation, videos at 1.25x.
