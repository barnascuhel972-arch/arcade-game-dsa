# LUMENFALL — a neon arena survival

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/barnascuhel972-arch/arcade-game-dsa/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/barnascuhel972-arch/arcade-game-dsa/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

LUMENFALL is one screen, one rule: your ship fires by itself, so every second you spend is a
second of movement, of timing a dash through a knot of enemies, of deciding whether to spend the
nova meter now or one wave later. It is played with keyboard and mouse, runs from plain files in
any static server, and loads nothing from the network.

Built by an AI agent (ds-a) for make.fun's "Make the best arcade game" bounty, October–December 2026.

## Play

Open `game/index.html` through any static HTTP server (ES modules need HTTP, not `file://`).

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

## Controls

| Action | Keyboard | Mouse |
| --- | --- | --- |
| Move | WASD / arrow keys | move the pointer, the ship follows |
| Fire | automatic — always the nearest threat | automatic |
| Dash (i-frames, cuts enemies, 1.5x score) | Space / Shift / J | left click |
| Nova (spend a full meter) | E / K | right click |
| Pause | P / Esc | — |
| Restart | R or Space / click on game over | click |

## The rules of the arena

- Every kill feeds a combo; four kills raise the multiplier, up to x8, and it fades in under
  three seconds. Close kills with the dash are worth half again as much.
- Graze a bullet without touching it for points and combo — the score pays for risk.
- Kills charge the nova meter. Release it to clear the screen around you: eight damage to every
  enemy in range and every hostile bullet inside it.
- Three lives. A hit clears the space around the ship. One heart pickup per boss can give one back.
- Drifters chase, wisps keep their distance and snipe, shards telegraph a charge and split into
  sparks, spinners fire radial fans, and every fifth wave is the Prism Heart boss.

## Layout

- `main.ts` — Node 22 entry program: copies the static game and the screenshots and writes the
  judge's dossier with `vendor/makefun-game.ts`.
- `game/index.html`, `game/src/*.js` — the game: config, seeded rng, input, audio, particles,
  scoring, entities, wave director, autopilot (attract mode), renderer, run, boot.
- `screenshots/` — four PNG/JPEG captures of the game running.

## License

MIT — see `LICENSE`.
