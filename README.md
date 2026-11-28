# S404 — The English League (Home Edition)

Static React + TypeScript + Vite Progressive Web App for Upper-Intermediate English study (Units 7–9), designed for browser-local learning and free hosting on **GitHub Pages**.

---

## 1. Architecture Overview

- **100% Static Frontend:** Built with React 19, TypeScript, Tailwind CSS v4, and Vite 8 (`dist/`). No Node server, API routes, login flow, or PostgreSQL database required.
- **Educational Content Preserved:** 408+ curated questions across Units 7–9, 6 Practice Lab exercises, and 6 interactive activity types (`multiple_choice`, `true_false`, `sentence_completion`, `vocab_matching`, `open_ended`, `speaking_writing`).
- **Local Persistence:** Student XP, rank, streaks, unit mastery, badges, quiz history, writing drafts, and mistake review queue persist locally in `localStorage`.
- **Homework JSON Transfer & Teacher Inspector:**
  - **Student Backup & Restore:** Download progress as `.json` and restore with explicit confirmation.
  - **Teacher Homework Inspector:** Inspect student `.json` homework files strictly in memory without altering local browser state.
- **PWA & Subpath Offline Support:** Configurable `VITE_BASE_PATH` (`/` or `/s404/`), base-scoped `manifest.webmanifest`, and precaching Service Worker (`public/sw.js`).

---

## 2. Project Structure

```
.
├── .github/workflows/
│   ├── ci.yml                  # Typecheck, unit tests, and `/` + `/s404/` static builds
│   └── deploy.yml              # GitHub Pages artifact build & deploy workflow
├── public/
│   ├── manifest.webmanifest    # Base-scoped PWA web app manifest template
│   └── sw.js                   # Offline cache & SPA navigation Service Worker
├── src/
│   ├── components/             # Home, Solo Quiz, Practice Lab, My Progress, Homework views
│   ├── data/                   # Seeded units, practice exercises, and 408+ question bank
│   ├── lib/                    # Scoring/grading rules, local store, quiz helpers, PWA registration
│   ├── types/                  # Shared TypeScript interfaces
│   ├── App.tsx                 # Home Edition shell & state wiring
│   └── main.tsx                # App mount & Service Worker registration
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 3. Local Development & Verification

```bash
npm install
npm run lint
npm test
npm run dev
```

Build for root domains (`/`) or GitHub Pages subpath (`/s404/`):

```bash
VITE_BASE_PATH=/ npm run build
VITE_BASE_PATH=/s404/ npm run build
npm run preview
```

---

## 4. GitHub Pages Deployment

`.github/workflows/deploy.yml` builds `dist/` with `VITE_BASE_PATH=/s404/` from `feat/home-edition` (or `workflow_dispatch`) and publishes via `actions/upload-pages-artifact` and `actions/deploy-pages` using GitHub Actions Pages permissions (`pages: write`, `id-token: write`).
