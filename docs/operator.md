# The Operator section

What the section can say, where each number comes from, and what the match data cannot tell. Code: `pipeline/ownership.py`, `src/lib/operator/` (all counting, no drawing), `src/components/playcall/pages/operator/` (the eight views of the report) and `tree/` in it (the map).

## What the data has

| Question | Known from the feed | Worked out | Not in the feed |
| --- | --- | --- | --- |
| Who has an Operator | Inventories of all ten when the buy phase starts, when the barriers drop, at the plant and at the end of the round. Every hit and kill with it | Who holds it in between, from the value of what a player carries: a rifle swapped for an Operator adds 1,800 credits. Marked "read" until an inventory or a shot proves it | A pick-up or drop event for weapons |
| How they got it | Credits and inventories before and after the buy phase | Bought, kept, handed over by a teammate, bought by a teammate (whose credits went down), picked up from a teammate or an enemy. What nothing explains stays "unknown" | Who dropped it for whom in words |
| Where it stands | The position of all ten with every event, about once a second | The spot between two records less than a few seconds apart. The opening is the longest stay between 1:35 and 1:20 | Where a player looks. Held angles and scoped-in time |
| Movement | The same positions | Ways along the floor between records, drawn dashed. Never through walls | The exact path |
| Shots | Hits: time, damage, both positions | First contact: the first hit with it, on its carrier, or the carrier's death | Missed shots |
| Utility | Caster, ability, second, position of the caster, direction | Whether it was thrown near the Operator, toward its area, or elsewhere | Where it lands, who is blinded, revealed or slowed, whether a trap went off |
| Economy | Credits, value and weapon of every player at the start and the end of the buy phase, patch of the match | Whether the usual player could pay, streaks, saved Operators | Which team took a timeout |
| Tells players can use | Clear lines between two players over the floor, distance to a sound | Whether somebody on the other side could have seen or heard it | Heights, smokes in the way, voice |
| Team, map, agents, opponent, date, event, score | All of it | The date the lineup changed | Scrims, comms, plans |

A round without inventories is **unknown**. It is never counted as a round without an Operator.

The feed looks at inventories about a second into the buy phase. Whoever buys in that second would look as if they had kept the weapon, so `undo_early` puts their credits and inventory back to what they were: everybody earns at least 1,000 credits between two rounds, so a player with less money than before has already paid for something.

## How sure a number is

One round is one trial, however many carriers, throws or kills it holds. Rounds of one match are not independent, so every level asks for several matches too. The rules live in `src/lib/operator/evidence.ts` and are the same on every view.

| Level | A share | A difference between two groups |
| --- | --- | --- |
| Strong | 20 rounds or more from 4 matches, holds with any one match left out, same in the earlier and the later half | The group has that size, the other has 12 rounds or more, at most 5% false finds, and the later matches show it again |
| Moderate | 12 rounds from 3 matches, holds with any one match left out | At most 10% false finds |
| Emerging | 6 rounds from 2 matches | At most 25% false finds. One in four of these is luck |
| Not enough rounds | Anything less. Never shown as a finding | |

- Differences use Fisher's exact test. Everything that was tried together is adjusted together (Benjamini-Hochberg), and the page says how many cues were tried and how many were kept.
- Of cues that say the same thing in the same rounds only the best is kept.
- **Checked on later matches** looks for tells in the first 55% of the matches only and counts how often they are right in the rest, against a guess that always gives the more common answer.
- Nothing from after a cue is used to find it. A location tell only counts rounds in which the Operator had not shown itself yet.
- Words follow the numbers: "comes with" and "together with" for what happens in the same rounds. The section never says that one thing caused another.

## Who can see a tell

- **Players can notice it**: credits on the scoreboard, the last round, or somebody on the other side had a clear line or was within 35 m in most of its rounds.
- **Sometimes**: in some of its rounds.
- **Recording only**: in hardly any. Useful to prepare, useless as a call in the round.

## The map

`/operator/map` shows every round a team starts with an Operator as one network: team, map, side, position, round. It adds no finding of its own. Counts, habits, signs and answers come from the same engine as the report, and each one lights up its rounds in the picture.

| Level | Shows |
| --- | --- |
| Team | One bud a round, on the map it was played on. The longer its branch, the longer the Operator lived |
| Map | The real map with the first spot of every Operator round, tied to attack or defense |
| Side | Positions around the map, with a line to each spot. Fewer than two rounds from one spot go under *Other spots* |
| Position | One circle a round, with its clock around it. *Play all* runs them on the same clock |
| Round | The replay: all ten players, utility and kills, with the round clock as a ring to drag. A second round can run along |

Click a circle or its name, or zoom into it. Escape goes one level up, the left and right arrows go through the rounds, space plays and pauses. The map picked at the top and the map that is open are always the same one. Bookmarks and notes on a round are those of the report's round library.

- `src/lib/operator/tree/`: the tree, its filters and the sentences in the panel, without any drawing.
- `src/app/api/operator/tree/`: one request for the team, then one a map, built from the match data when they are asked for.
- The outline of a map is traced from its picture (`server/outline.ts`), so it stays sharp when zoomed.
- [D3](https://d3js.org) works out the layouts, [React Flow](https://reactflow.dev) shows the network and [Motion](https://motion.dev) moves it. All three are free and open source.

## The report

| View | Answers |
| --- | --- |
| Overview | Who has it, how often, where it opens, who helps, when to expect it, and up to five findings |
| Positions | Every opening, the way it goes and its fights, up to any second. Two players or two groups side by side |
| Utility and set-ups | What the five throw with it against without it, set-ups found by grouping similar rounds, and where the other four stand |
| Tells | Signs for whether there is one, where it is, whether it has help and what it does next, both ways around |
| Rotations | Where it goes after a contact, a kill, a death of a teammate or simply the clock |
| Economy | Every round as a cell: new, kept, picked up, lost. Conditions, the first one of a half, and an estimate for a situation |
| Counterplay | What to do about each threat, with its basis: observed working, inferred from their habits, or general principle |
| Rounds | Every round behind the rest, with filters, replay, comparison, bookmarks and notes |

The player brief (Present) shows the picked findings one a slide and prints one a sheet. Picks, rewritten lines, bookmarks and notes stay in the browser, per matchup and map.

## Checking it

- `node --test tests/operator.test.ts` runs the engine on made-up rounds with planted habits (`tests/operatorFixture.ts`): exact counts come out, a sign after the fact does not, and rounds without a habit give almost no tells.
- `node --test tests/operatorTree.test.ts` does the same for the map: every Operator round is in the tree once, at the spot it was opened from, and every filter leaves the right ones.
- `python -m unittest discover -s tests` follows the Operator through made-up events.
- `npm run operator` writes the files again after a change to `pipeline/ownership.py`. `npm run positions` writes them too.
