# GO: The Way of the Stone

A no-build, static browser Go game. It runs on GitHub Pages and locally with any static file server. No account, paid API, package install, or backend is required.

## Play

Open `index.html`, or serve the project directory, for example:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. GitHub Pages deploys the standalone game from this repository's `main` branch through the Actions workflow.

The standalone Go game is hosted at `https://shivam-peace.github.io/way-of-the-stone/`; Criss-Cross remains in the Mini-Games repository. The game supports 9×9, 13×13, and 19×19 boards, local CPU play, and pass-and-play on one device. The field guide and five-step tutorial are available from the menu and during a match. Settings, rating, achievements, and recent match results are stored in browser `localStorage`; clearing site data clears that progress.

Use the **Share** icon to copy/share the Go game link or open the source repository. This game deploys independently; Criss-Cross remains in the Mini-Games repository.

## Rules and scoring

The rules engine validates occupied points, captures, liberties, suicide, simple ko, passes, and resignation. Two consecutive passes end a game; it also ends automatically if neither color has any legal move. Results use Chinese area scoring: living stones plus one-color enclosed empty area, with 7.5 komi for White. The live territory estimator requires one-color boundaries with sufficient support so an isolated stone does not claim an otherwise open board; review the final estimate rather than treating it as formal adjudication. Captured-stone counters are informational and do not change area score.

This casual implementation uses **simple ko**, not positional/situational superko. It does not include a formal dead-stone marking or life-and-death adjudication phase; players should capture unsettled groups before passing. The score display is an area estimate, and empty regions touching both colors are neutral.

## CPU strength

The CPU is a local, dependency-free heuristic with progressively larger candidate sets, lower randomness, tactical capture/liberty checks, and shallow reply checks at higher settings. Levels 1–5 intentionally play weakly; higher levels spend more computation on move selection, but none are calibrated Go ranks and even Level 20 is **not a strong engine opponent**. KataGo, its model weights, and a WASM engine are not bundled. The UI discloses this when choosing a level and during play.

CPU calculations run in the browser's main thread. The heuristic should be suitable for practice and casual play, not a claim of professional strength.

## Multiplayer

Friend mode is local pass-and-play only. Online rooms, matchmaking, and remote play are not implemented. GitHub Pages is static hosting; online multiplayer would need a separate signaling/game server (or a suitable hosted realtime service), which this project does not configure or pretend to provide.

## Files and tests

- `index.html`, `style.css`, `script.js` — responsive interface, game lifecycle, settings, progression, manual, and tutorial.
- `go-engine.js` — Go position and rules operations.
- `cpu-ai.js` — scalable local CPU heuristic.
- `tutorial.js` — beginner lesson and glossary content.
- `tests/go-engine.test.js` — focused rules and AI tests.

Run the tests with Node.js:

```sh
node --experimental-default-type=module --test tests/go-engine.test.js
```