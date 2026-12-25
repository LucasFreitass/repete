![Repete: your last workout, repeated with one tap](docs/assets/capa.png)

# Repete

A workout app that works offline, starts from the weights you lifted last time, and adapts your exercises to whichever gym you are in.

**[See the demo](https://repete.lucasfreitass.workers.dev/?demo)** · sample data, no account needed, interface in Portuguese · [open the empty app](https://repete.lucasfreitass.workers.dev)

[Português](README.md) · **English**

[![Verificar](https://github.com/LucasFreitass/repete/actions/workflows/verificar.yml/badge.svg)](https://github.com/LucasFreitass/repete/actions/workflows/verificar.yml)

<img src="docs/assets/app.png" alt="Four app screens: today's workout, logging a set, swapping an exercise and the workout summary">

> **Work in progress.** The app is live and has been through its first full workout on an iPhone. See the [roadmap](#roadmap).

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
| Progress | Charts for frequency, weights lifted, body weight and measurements, plus photo comparison. | 2 |
| Backup | Uploads every change on its own and restores everything on a new device. Photos never leave the phone. | 2 |
| Changes by text | "I only have dumbbells today" becomes a proposed workout, applied only after you confirm it. | 3 |
| Start without an account | Pick a three-way split or a five-day plan, or build your own. Workouts adapt to the equipment you check. | 4 |
| Plans from the AI you already use | The app copies the request, you paste it into Claude or ChatGPT and bring back the answer. You can ask for changes before approving, and go back to the previous plan. | 4 |

## Design

The week is a barbell. Each finished workout loads a plate, using the colors of competition weightlifting plates. Tapping a plate opens that day's workout, to catch up or get ahead without changing the plan.

It started as an [interactive prototype](docs/prototipo/index.html) that opens in any browser. All data is fictional, and the interface is in Portuguese.

## Architecture

```mermaid
flowchart LR
  subgraph Device
    UI[React app] --> DB[(IndexedDB)]
    DB --> Diff[Only what changed]
  end
  Diff -- when online --> PG[(Postgres)]
  UI -- text request --> Fn[Server function]
  Fn --> AI[Claude API]
  Fn -- validated proposal --> UI
```

The device is the primary source of data. The cloud is a backup, so a weak signal never blocks a workout. AI is only used when someone asks for a change, and the whole app works without it. To build a new plan, the app doesn't call an AI at all: the conversation happens in the assistant the person already uses.

| Folder | Contents |
|---|---|
| `src/dominio` | Pure rules: catalog, swaps, load progression, week and progress |
| `src/dados` | Local database, workout session, file and cloud backup |
| `src/telas` and `src/componentes` | React interface |
| `servidor` | Function that talks to the AI and tracks monthly spending |
| `supabase/migrations` | Backup tables, permissions and functions |
| `tests` and `e2e` | Tests for the rules, the databases and the whole app |

**In use:** React, TypeScript, Vite, IndexedDB (Dexie), Supabase (Postgres), Vitest, PGlite, Playwright, Cloudflare Workers (with Durable Objects) and the Claude API.

The reasoning behind each choice is in [Technical decisions](docs/decisoes.md) (in Portuguese).

## Running it

Requires Node 24 or newer.

```bash
npm install
npm run imagens   # downloads the exercise illustrations
npm run dev
```

Tests:

```bash
npm test                        # rules, local database and backup permissions
npm run e2e                     # whole app, using your installed Chrome
```

One of the tests logs a workout offline, closes the app, opens it again and checks that the weights are still there. Another turns on the backup, opens the app on a new device and checks that everything came back.

### Your own backup

The app works without a backup. To turn yours on, create a Supabase project, run the SQL in `supabase/migrations` and replace the URL and public key (`sb_publishable_...`) in `.env.production` with yours. Also turn off open sign-ups ("Allow new users to sign up") and create your account from the dashboard.

### Your own AI

The app also works without AI. It uses the backup account to decide who can ask, so set up the backup first. Then:

1. In `wrangler.jsonc`, replace `SUPABASE_URL` and `SUPABASE_KEY` with yours and set the monthly spending limit in `LIMITE_MENSAL_USD`.
2. Publish with `npm run build` and `npx wrangler deploy`.
3. On Cloudflare, add your Claude API key as a secret named `ANTHROPIC_API_KEY`. Without it, the change button stays hidden.

## Roadmap

- [x] Research, design and architecture
- [x] **Phase 1:** logging, swaps, rest timer, plan editing and offline use
- [x] Published on Cloudflare
- [x] First full workout on an iPhone
- [x] Airplane mode test on an iPhone
- [x] **Phase 2:** charts, body weight, measurements, photos, and backup tested on a local Postgres
- [x] Backup turned on in the published app
- [ ] Restore test on an iPhone
- [x] Demo mode, to try it without an account
- [x] **Phase 3:** change the workout by text, tested with a simulated AI
- [ ] Real AI turned on in the published app (off for now)
- [ ] Sample text request in the demo
- [x] **Phase 4:** a start that fits anyone, and plans built with the AI they already use, tested with Claude on an iPhone

## Privacy

This repository holds only code and fictional data. Workout history, measurements, photos and access keys never come here.

## Credits

- Exercise illustrations: Exercise data by RepDB ([repdb.co](https://repdb.co)). They have their own license and are not part of this repository.
- Fonts: Sofia Sans and Sofia Sans Extra Condensed.

Repete does not replace advice from a health or fitness professional.

## License

Code released under the [MIT](LICENSE) license.
