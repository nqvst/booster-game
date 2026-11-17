# Booster

Two-engine rocket capture-the-flag in the browser. Pick a mode on the start screen:

- **PvE**: co-op vs the computer. Steal red's flag, land it on your pad. Red wins if its turrets shoot you
  down often enough first (`rules.cpuKillsToWin`; crashes don't count). Invite friends to fly with you.
- **PvP**: team capture-the-flag, up to 4 v 4, on symmetric maps where each team's turrets guard its base.
  The host opens a lobby, shares the invite link and moves players between teams, then starts the match.
  After a win everyone goes back to the lobby.

Starting a mode drops you on a random map of that mode; after a win the game moves on to another one.

PvE is also a race: the clock under the score runs until a side wins, and the fastest wins per map are on the
scoreboard (start screen → Fastest times), shared by everyone. Whoever holds a map's fastest time flies with
the Rainbow rings trail until someone beats it. Achievements (start screen) unlock the other skins.

Your name shows above your rocket for the others: blue for your team, red for theirs.
Multiplayer is peer-to-peer, see [TURN.md](TURN.md).

**Skins**: the start screen lets you pick your rocket's body, paint, engine flame and trail (exhaust, rainbow,
glitter, petals, ash). Most options are locked until you reach a goal: capture flags, win matches, burn engine time, go
down often enough. Click a locked option to see its goal and how far you are. Progress and your pick are saved
in the browser only; other players see your skin, not your progress. `?unlock` in the URL unlocks everything for
that page load without saving, to try skins out.

Live: https://nqvst.github.io/booster-game/

## Develop

```bash
npm install
npm run dev      # game at http://localhost:5173, art preview at /art.html
npm run editor   # map editor at /editor.html
npm test
npm run typecheck
npm run lint     # ESLint with eslint-rules/, then scripts/check-exports.ts
```

| Path | What |
| --- | --- |
| `src/sim/` | Game rules. Pure, no DOM: same inputs → same state. Core types are here and in `src/maps/parse.ts` |
| `src/art/`, `src/render.ts` | Drawing. `art/skins.ts` lists skins and what unlocks them, `art/trail.ts` draws trails |
| `src/progress.ts`, `src/skin-picker.ts` | Skin unlock goals, counted from what the screen shows; the menu's skin picker |
| `src/net.ts`, `src/snapshot.ts`, `src/remote-game.ts` | Multiplayer: connections, the binary snapshot format, joiner-side smoothing |
| `src/maps/*.json` | Maps, one file each. Picked up automatically |
| `src/editor/` | Map editor |
| `src/progress.ts`, `src/scores.ts`, `src/career.ts` | Achievements, fastest times, and the glue that tells the player about both |
| `src/art/skins.ts`, `src/art/trail-kinds.ts` | What achievements unlock: rocket bodies, paints, flames, trails |
| `worker/` | Cloudflare Worker: TURN relay credentials and the scoreboard |

### Achievements, skins and the scoreboard

A new achievement: a line in `GOALS` (`src/progress.ts`), counted from a stat there. A new skin option: a line in
`SKINS` (`src/art/skins.ts`) naming the goal that unlocks it; a new trail also needs its particle in
`src/art/trail-kinds.ts`. `/art.html` shows every trail. `?unlock` in the game's URL unlocks everything for a look
(nothing is saved or sent).

Achievements and each player's own best times live in the browser. The shared scoreboard is the Worker
(`worker/scores.ts` has the rules and the wire format): one best time per player per map, top 10 shown.
Times are reported by the game and only checked for shape, so anyone handy with dev tools can post a fake one.
A run doesn't count once the host has touched the Gameplay settings. Best times set while the Worker
can't be reached are sent the next time it answers.

The dev server talks to a local Worker instead of the live one: `cd worker && npx wrangler dev`.
Without it the game still runs, the scoreboard just says it wasn't reached.

### Maps

`npm run editor`, draw, ⌘S. Saves `src/maps/<name>.json` and reloads open game tabs.
A map has a biome (desert, jungle, nautic): it sets how rock looks, the hills behind the map, the rain
odds and which blocks the editor offers. Blocks are solid; props (lamps, signs, saucers…) are decoration
that rockets fly through, and all props work in every biome. New material, prop or biome: `src/art/solids.ts`,
`src/art/props/` or `src/art/theme.ts` BIOMES (+ ground art in `src/art/ground.ts`), then its name in
`src/maps/parse.ts`; the editor and `/art.html` pick it up.
A map has a mode. PvE maps: orange pad for the players, red pad and cannons for the computer. PvP maps must be
symmetric (`npm test` checks): build the left half, press Mirror. Cannons belong to the side they stand on.
`npm test` checks every map can be played: spawn slots clear, turrets standing on something, no turret
with a shot at the players' pad, and a route to the flag wide enough for a rocket.
Commit the JSON to ship it. Saving only works on the dev server; the editor isn't deployed.
Play a map with `?map=<name>` (skips the start screen) or the dropdown in the game; it lists the current mode's maps.

## Release

GitHub Pages deploys on every push to `main` (`.github/workflows/pages.yml`):
typecheck → lint → test → build → deploy. Any failure stops the deploy.

1. Check locally: `npm run typecheck && npm run lint && npm test && npm run build`
2. Worker changed? Deploy it first (see below): the game on `main` may depend on it.
3. Push or merge to `main`.
4. Watch the run in the repo's Actions tab, ~1 min.
5. Smoke test on the live URL: start a game, Invite, join from a phone on mobile data (not wifi).
   That's the case that needs the relay.

The Worker is **not** deployed by CI. Deploy it by hand when anything in `worker/` changes:

```bash
cd worker
npx wrangler deploy
```

Rollback: revert the commit on `main` and push. For the Worker, `npx wrangler rollback` in `worker/`.
