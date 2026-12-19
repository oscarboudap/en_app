# English Setlist

Offline-first English study PWA for a Spanish-speaking B2 learner working towards Cambridge C1 Advanced and C2 Proficiency.

## Run locally

Serve this directory over HTTP (ES modules and IndexedDB do not work reliably from `file://`):

```powershell
python -m http.server 8000
```

Open `http://localhost:8000/`. Run the logic checks from `tests.html`.

## Project layout

- `index.html`: semantic app shell and section navigation.
- `css/app.css`: responsive gig-poster styling and theme.
- `js/`: application, IndexedDB/fallback storage, SM-2-style scheduler and answer checking.
- `data/`: JSON learning banks, 36-month curriculum, and support content (including AI prompt templates, daily-task labels, and word lists).
- `sw.js`: offline precache. Increment `V` whenever a release changes cached files.

Learning bank files use a top-level `schemaVersion`, a `schema` description and an `items` array. Run `node tools/validate.mjs` before committing content changes; the same validator runs in the GitHub Actions workflow on pushes and pull requests. It checks schemas, required fields and answers, unique IDs and sentences, CEFR levels, and protected bank-size minimums. The transformation bank is checked for Cambridge-style uppercase keywords, 3-6-word answers, repeated answer tails and duplicate source openings.

The grammar course contains 100 lessons linked to the 36-month roadmap. Each lesson includes a short English explanation, a Spanish-speaker error note, examples, and two answer-keyed exercises; the Grammar screen can be filtered by roadmap month.

The listening bank contains 100 texts of 100-200 words with four multiple-choice comprehension questions each. The 100 dictations contain exactly two sentences and label their listening focus, including connectors, inversion and English word stress.

## Progress and AI

Progress is stored in IndexedDB and legacy `english-setlist-v1` localStorage data is migrated on first load. JSON backups are managed from Hoy; the API key is stored separately in IndexedDB and is not included in exports. AI requests go directly from the browser to Anthropic only after the learner saves a key in Ajustes. The app remains usable without the key.
