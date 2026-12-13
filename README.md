# TIDEBOUND — Deck of the Drowned Bell

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/davidwara/tidebound/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/davidwara/tidebound/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

Entered in the [make.fun best roguelike deckbuilder bounty](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600).

![genre](https://img.shields.io/badge/genre-roguelike%20deckbuilder-teal)
![license](https://img.shields.io/badge/license-MIT-green)

An original roguelike deckbuilder that runs from static files in a desktop browser — no libraries, no network requests.

Sail a branching map of drowned rooms: battles, elites, rest hollows, a wreck-merchant, singing wrecks, and the Bell-Keeper waiting at the top. Fight turn-based card battles where every enemy telegraphs its intent, spend energy wisely, stack Block, Weak and Vulnerable, draft one of three cards after every victory, collect relics from elites, thin or grow your deck — and ring the bell beneath the sea.

## How to play

- **Map:** click a glowing room to sail there. ⚔ battle, 💀 elite (relic), 🔥 rest, 🪙 shop, ❓ mystery, 🔔 boss.
- **Combat:** click a card to play it; attacks ask you to click a target. Energy refills each turn; unspent Block vanishes.
- **Keys:** `1`–`9` play cards, `E` ends the turn.
- **Win:** defeat the Bell-Keeper on floor 8. **Lose:** your HP reaches 0.

18 original cards (Kraken Grasp, Toll the Bell, Sea Fog, Current Surge…), 5 relics, 7 enemy types with intent cycles, powers, exhaust, multi-hit and AoE attacks, gold, shops, events, floating combat text, screen shake and synthesized WebAudio sound.

## Run locally

```sh
node serve.ts   # then open http://localhost:8080
```

Screenshots are real renders staged with `?shot=title|combat|map|reward&seed=7` (see `shots.json`).
