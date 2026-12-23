![Repete: your last workout, repeated with one tap](docs/assets/capa.png)

# Repete

A workout app that works offline, starts from the weights you lifted last time, and adapts your exercises to whichever gym you are in.

[Português](README.md) · **English**

> **Work in progress.** The design and architecture are settled, and the app code lands in phase 1. See the [roadmap](#roadmap).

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

<img src="docs/assets/prototipo.png" width="560" alt="Prototype showing the daily screen and the active workout screen">

The prototype is interactive: download [`docs/prototipo/index.html`](docs/prototipo/index.html) and open it in a browser. All data is fictional, and the interface is in Portuguese.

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

The device is the primary source of data. The cloud is a backup, so a weak signal never blocks a workout.

**Planned stack:** React, TypeScript, Vite, IndexedDB (Dexie), Supabase, Cloudflare Pages and the Claude API.

The reasoning behind each choice is in [Technical decisions](docs/decisoes.md) (in Portuguese).

## Roadmap

- [x] Research, design and architecture
- [ ] **Phase 1:** train with the app, offline and installed on the phone
- [ ] **Phase 2:** backup, restore and progress
- [ ] **Phase 3:** change the workout by text
- [ ] Demo mode, to try it without an account

## Privacy

This repository holds only code and fictional data. Workout history, measurements, photos and access keys never come here.

## Credits

- Exercise illustrations, from phase 1 on: Exercise data by RepDB ([repdb.co](https://repdb.co)). They have their own license and are not part of this repository.
- Fonts: Sofia Sans and Sofia Sans Extra Condensed.

Repete does not replace advice from a health or fitness professional.

## License

Code released under the [MIT](LICENSE) license.
