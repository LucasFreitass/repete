![Repete: your last workout, repeated with one tap](docs/assets/capa.png)

# Repete

A workout app that works offline, starts from the weights you lifted last time, and adapts your exercises to whichever gym you are in.

**[Open the app](https://repete.lucasfreitass.workers.dev)** · runs in the browser, no account needed (interface in Portuguese)

[Português](README.md) · **English**

[![Verificar](https://github.com/LucasFreitass/repete/actions/workflows/verificar.yml/badge.svg)](https://github.com/LucasFreitass/repete/actions/workflows/verificar.yml)

<img src="docs/assets/app.png" alt="Four app screens: today's workout, logging a set, swapping an exercise and the workout summary">

> **Work in progress.** The app is live and already logs workouts offline. Testing on an iPhone comes next. See the [roadmap](#roadmap).

The name comes from "rep" and the Portuguese verb *repetir*, "to repeat".

## The problem

I used to track my workouts on a simple web page. In practice:

- my weights were not always saved;
- I had to go looking for the page every time;
- when I trained at another gym with different equipment, the plan no longer worked.

Repete fixes these three problems, in that order of priority.

## What it does

| Feature | How it works | Phase |
|---|---|---|
| One-tap logging | Weight and reps are filled in from your last workout. If you matched it, just complete the set. | 1 |
| Gym switching | Each gym has its own equipment. The app shows only what has to change and suggests a substitute. | 1 |
| Demonstrations | Animated illustrations offline, plus video inside the app. | 1 |
| Offline use | Every set is saved on the device right away. | 1 |
| Backup and progress | Cloud sync, plus charts for weights lifted, body weight and measurements. | 2 |
| Changes by text | "I only have dumbbells today" becomes a proposed workout, applied only after you confirm it. | 3 |

## Design

The week is a barbell. Each finished workout loads a plate, using the colors of competition weightlifting plates.

It started as an [interactive prototype](docs/prototipo/index.html) that opens in any browser. All data is fictional, and the interface is in Portuguese.

## Architecture

```mermaid
flowchart LR
  subgraph Device
    UI[React app] --> DB[(IndexedDB)]
    DB --> Queue[Sync queue]
  end
  Queue -- when online --> PG[(Postgres)]
  UI -- text request --> Fn[Server function]
  Fn --> AI[Claude API]
  Fn -- validated proposal --> UI
```

The device is the primary source of data. The cloud is a backup, so a weak signal never blocks a workout. The sync queue, Postgres and AI arrive in phases 2 and 3.

| Folder | Contents |
|---|---|
| `src/dominio` | Pure rules: catalog, swaps, load progression and week |
| `src/dados` | Local database, workout session and file backup |
| `src/telas` and `src/componentes` | React interface |
| `tests` and `e2e` | Tests for the rules, the database and the whole app |

**In use:** React, TypeScript, Vite, IndexedDB (Dexie), Vitest, Playwright and Cloudflare Workers. **Planned:** Supabase and the Claude API.

The reasoning behind each choice is in [Technical decisions](docs/decisoes.md) (in Portuguese).

## Running it

Requires Node 22 or newer.

```bash
npm install
npm run imagens   # downloads the exercise illustrations
npm run dev
```

Tests:

```bash
npm test                        # rules and local database
npm run build && npm run e2e    # whole app, using your installed Chrome
```

One of the tests logs a workout offline, closes the app, opens it again and checks that the weights are still there.

## Roadmap

- [x] Research, design and architecture
- [x] **Phase 1:** logging, swaps, rest timer, plan editing and offline use
- [x] Published on Cloudflare
- [ ] Validation on an iPhone
- [ ] **Phase 2:** backup, restore and progress
- [ ] **Phase 3:** change the workout by text
- [ ] Demo mode, to try it without an account

## Privacy

This repository holds only code and fictional data. Workout history, measurements, photos and access keys never come here.

## Credits

- Exercise illustrations: Exercise data by RepDB ([repdb.co](https://repdb.co)). They have their own license and are not part of this repository.
- Fonts: Sofia Sans and Sofia Sans Extra Condensed.

Repete does not replace advice from a health or fitness professional.

## License

Code released under the [MIT](LICENSE) license.
