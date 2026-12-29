# Humanizer Web App (GitHub Pages) — Design

## Intent and Why
Turn `humanizerAspa` into a shareable static web app hosted on GitHub Pages. The user wants to send one link to a friend so the friend can open it in a browser, paste text or upload documents (PDF, Word `.docx`, `.txt`, `.md`), humanize the prose immediately with zero setup or API keys, copy the result, and download it as `.docx` or `.pdf`.

## Goals
- Provide a single shareable GitHub Pages URL with no login, backend, or API key required.
- Keep all document parsing, rule-based rewriting, and export 100% client-side in the browser (files never leave the user's device).
- Support input via direct paste and file upload (drag-and-drop or file picker) for `.pdf`, `.docx`, `.txt`, and `.md`.
- Apply safe, deterministic fixes and flag judgment-call patterns based on the 26 patterns in `SKILL.md`.
- Protect direct quotations, inline code, fenced code blocks, URLs, numbers, and dates from accidental rule edits.
- Show clear output controls: **Copy**, **Download `.docx`**, and **Download `.pdf`**.
- Keep the existing `SKILL.md`, `skills/humanizer/SKILL.md`, `package.json`, and plugin validation checks intact (`AGENTS.md`: no build step in the repo).
- Deploy cleanly via GitHub Actions to GitHub Pages and verify the app in a real browser using Chrome DevTools.

## Non-Goals
- No backend server, database, authentication, or hosted AI/LLM API.
- No Bring-Your-Own-Key (BYOK) LLM integration in this version.
- No guarantee of preserving complex source layouts (tables, images, headers/footers, embedded fonts) during `.pdf`/`.docx` round-tripping; text/paragraphs and simple headings are preserved.
- No attempt to bypass AI detectors (matches `README.md`: edits English prose for human readers).

## Anti-Goals
- Never upload a user's document or pasted text to any external server.
- Never alter direct quotations, code blocks, URLs, email addresses, or numeric facts during auto-rewriting.
- Never break the existing agent skill repo structure or `validate.yml` checks.

## Constraints
- GitHub Pages serves static files only (HTML/CSS/ES modules).
- Repo rule (`AGENTS.md`): no build step, keep `SKILL.md` and `skills/humanizer/SKILL.md` identical, keep `package.json` free of a `version` field and frontend dependencies.
- All third-party browser libraries (PDF.js, Mammoth.js, docx, jsPDF) must be loaded from pinned CDN URLs with clear error messages if a CDN fails or is blocked offline.
- Target modern desktop and mobile browsers.

## Approaches
1. **Approach A — Plain HTML, CSS, and ES modules in `docs/` (Chosen):** Zero build step, matches `AGENTS.md`, keeps `package.json` untouched, lightweight and fast to deploy to GitHub Pages. Uses pinned CDN libraries for `.pdf` and `.docx` import/export.
2. **Approach B — Vite + React/TypeScript app in `web/` (Rejected):** Adds a build step, `node_modules`, and heavier maintenance for a focused single-page tool.

## Architecture and Design

### File Layout
```
docs/
  index.html            # Main page, semantic layout, pinned CDN scripts
  styles.css            # Clean editorial UI, responsive grid, accessible focus/contrast
  app.js                # UI controller: drag/drop, paste, stats, view toggles, copy & export
  humanizer-engine.js   # Pure ES module: segment protection + 26-pattern rule engine
  file-io.js            # Client-side import (.pdf, .docx, .txt, .md) & export (.docx, .pdf)
  superpowers/specs/    # Design specs (not uploaded by the Pages workflow)
.github/workflows/
  pages.yml             # Deploys only docs/ web files (index.html, styles.css, *.js) to GitHub Pages
```

### UI Layout and Flow
1. **Header:** Product name ("Humanizer"), short tagline, privacy badge ("Runs in your browser — nothing is uploaded"), and a link back to the GitHub repo.
2. **Input Panel:**
   - Drag-and-drop / file picker zone accepting `.pdf`, `.docx`, `.txt`, `.md` (shows filename, type, size, word count, and a Clear button once loaded).
   - Large editable textarea for pasting or editing extracted text.
   - Controls: **Mode** toggle (`Auto-fix safe patterns` vs `Review only`), optional **Strict copyedit** checkbox, primary **Humanize** button, **Try sample** button (loads an AI-sounding sample draft), and **Clear**.
3. **Output Panel:**
   - Tabs: **Humanized** (clean editable result), **Highlights / Changes** (before/after summary grouped by pattern with count badges and line-level snippets for both auto-fixed and review-only findings), and **Diff** (word/line diff view).
   - Summary bar: original vs humanized word count, number of auto-fixes applied, number of review suggestions flagged.
   - Action bar: **Copy**, **Download .docx**, **Download .pdf**.
4. **Error / Status States:** Clear inline banners for unsupported file types, empty files, scanned/image-only PDFs (no extractable text), or CDN load failure.

### Rule Engine (`docs/humanizer-engine.js`)
A pure, testable ES module that works both in the browser and in Node.js for automated testing.
- **Protection pass (runs first):** Masks fenced code blocks, inline code, direct quotations (`"..."` / `“...”` — keeping quotes untouched inside, and not normalizing quote marks inside direct quotes), URLs, and email addresses using placeholders restored at the end.
- **Pattern coverage (26 patterns from `SKILL.md`):**
  - *Safe auto-fixes:*
    - §4 Staged run-up openers (`Here's what you need to know.`, `Let's dive in.`, `In today's fast-paced world,`, etc.)
    - §8 Excessive em-dashes (collapses repeated em-dashes in one sentence when >= 2 appear, converting spaced em-dashes to commas/parentheses cleanly where unambiguous)
    - §10 Unnecessary hyphenated predicates (`is well-documented` → `is well documented`, etc. for common pairs)
    - §12 Stock AI words & phrases (`delve into` → `look into` / remove, `utilize` → `use`, `leverage` → `use`, `tapestry`, `seamless`, `game-changer`, `synergy`, `commence` → `start`, `facilitate` → `help`, etc.)
    - §13 Inflated significance clichés (`marks a pivotal moment` → `is an important step` / flagged, `testament to` → `shows`)
    - §15 Common shallow `-ing` tails (e.g., `, underscoring the importance of`, `, highlighting the need for` — flagged for review or trimmed safely)
    - §18 Avoiding `is`/`are`/`has` (`serves as a` → `is a`, `features built-in` → `has built-in`, `boasts` → `has`)
    - §19 Decorative bold (flags excessive bold in plain sentences; optional safe strip in Markdown prose only)
    - §20 Decorative emoji/hype prefixes on Markdown headings (`## 🚀 Our Exciting ...` → `## ...`)
    - §21 Curly quotation marks normalized to straight quotes outside protected direct quotations (and preserves inside direct quotes)
    - §22 Chatbot residue (`Great question!`, `I'd be happy to help.`, `I hope this helps!`, `Let me know if you'd like me to dive deeper!`, `Certainly!`)
    - §24 Heading repeated in first sentence (flags for review)
    - §25 Meta-document lead-ins (`The table below compares`, `In this article, we will`)
  - *Review-only flags (never blindly rewritten to protect meaning):*
    - §1 Not X but Y contrasts
    - §2 One-line closers and dramatic fragments (`That's the real win.`, `Let that sink in.`)
    - §3 Sayings that sound deep (`At its core,`, `X is the currency of Y`)
    - §5 Arguing with no one (`I'm not saying we should...`)
    - §6 Forced triads (lists of three generic nouns/adjectives)
    - §7 Repeated sentence openings (3+ consecutive sentences starting with the same word)
    - §9 Stacked qualifiers (`could potentially`, `might possibly`)
    - §11 Passive voice and missing subjects
    - §14 Vague connection or association (`was associated with`)
    - §16 Sales language (`nestled in the heart of`, `breathtaking`, `unmatched`)
    - §17 Borrowed authority (`experts say`, `studies show` without a source)
    - §23 Knowledge-limit disclaimers (`Little is known about`, `as an AI`)
    - §26 Re-explaining what the reader knows (`As you know,`)
- Each finding records: `{ patternNumber, category, label, severity: 'fixed' | 'review', match, suggestion, reason }`.

### Document Import and Export (`docs/file-io.js`)
- **Import:**
  - `.txt`, `.md`: `File.text()`
  - `.docx`: `mammoth.extractRawText({ arrayBuffer })` (preserves paragraph breaks)
  - `.pdf`: `pdfjsLib.getDocument({ data: arrayBuffer })`, extracting text items per page with line breaks reconstructed by Y-coordinate delta and clear page separators. Shows a helpful warning if extracted text is empty (e.g., scanned PDF).
- **Export:**
  - `.docx`: `docx` library (`Document`, `Packer`, `Paragraph`, `HeadingLevel`, `TextRun`), turning Markdown-style `#` headings into Word headings and blank-line-separated blocks into paragraphs, saved as `<original-name>-humanized.docx`.
  - `.pdf`: `jsPDF` with clean margins, typography, automatic line wrapping, heading styling, and multi-page pagination, saved as `<original-name>-humanized.pdf`.

### Deployment
- Add `.github/workflows/pages.yml` using `actions/configure-pages`, `actions/upload-pages-artifact` (staging only `docs/index.html`, `docs/styles.css`, `docs/*.js`, plus `.nojekyll` so `docs/superpowers/` is not published), and `actions/deploy-pages`.
- Enable GitHub Pages (with `build_type: workflow`) via `gh api` when deploying, if permitted by repo settings.

### Verification Plan
- **Unit tests (Node.js):** Verify `docs/humanizer-engine.js` with a quick test script (`tests/humanizer-engine.test.mjs` or scratch/test run) covering protection of quotes/code/URLs/numbers, auto-fixes, review flags, and idempotency.
- **Browser verification (Chrome DevTools MCP):** Start a local static server serving `docs/`, open it with `chrome-devtools`, test pasting AI-sounding prose, clicking **Try sample** & **Humanize**, checking console errors, toggling tabs (`Humanized`, `Changes`, `Diff`), verifying Copy / `.docx` / `.pdf` export handlers work cleanly, and taking a screenshot to verify layout & readability.
- **Repo checks:** Confirm `cmp SKILL.md skills/humanizer/SKILL.md`, `npx --yes skills@1.5.20 add . --list`, and `claude plugin validate .` still pass.

## Decisions Left to the Builder
- Exact visual palette, typography, and spacing (aim for clean, calm editorial styling with strong contrast and comfortable reading width).
- Exact pinned CDN versions for `pdf.js`, `mammoth.js`, `docx`, and `jspdf`.
- Whether to include a subtle copy/export toast confirmation.
