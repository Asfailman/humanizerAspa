# Humanizer Web App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a zero-backend, client-side Humanizer web app in `docs/` that lets users paste text or upload `.pdf`/`.docx`/`.txt`/`.md` files, applies deterministic rules from `SKILL.md`, copies the result, downloads `.docx`/`.pdf`, and deploys to GitHub Pages.

**Architecture:** Plain HTML, CSS, and ES modules under `docs/` with no build step. `docs/humanizer-engine.js` is a pure ES module tested with Node's built-in test runner; `docs/file-io.js` wraps pinned CDN libraries (`pdf.js`, `mammoth.js`, `docx`, `jspdf`) for browser import/export; `docs/app.js` wires the UI; `.github/workflows/pages.yml` deploys only the web files from `docs/` to GitHub Pages.

**Tech Stack:** HTML5, CSS3, ES2022 modules, Node 22 `node:test`, pinned CDN builds (`pdfjs-dist`, `mammoth`, `docx`, `jspdf`), GitHub Actions (`actions/deploy-pages`).

**Spec:** [`docs/superpowers/specs/2026-12-29-humanizer-web-design.md`](../specs/2026-12-29-humanizer-web-design.md)

## Global Constraints

- No build step in the repo; no frontend dependencies added to `package.json`.
- Keep `SKILL.md`, `skills/humanizer/SKILL.md`, and plugin manifests untouched (`cmp SKILL.md skills/humanizer/SKILL.md`, `npx --yes skills@1.5.20 add . --list`, and `claude plugin validate .` must still pass).
- 100% client-side: no user text or uploaded file is ever sent to a server.
- Protect direct quotations, fenced code blocks, inline code, URLs, email addresses, and numeric facts from accidental auto-rewrites.
- Never publish `docs/superpowers/` to GitHub Pages.
- Load third-party browser libraries only from pinned CDN URLs with clear error messages if unavailable.

## Review Focus

- **Direct quotations containing curly quotes or AI buzzwords:** Must stay character-for-character intact even when surrounding prose is rewritten.
- **Code blocks and inline code containing em-dashes, quotes, or stock words:** Must remain untouched inside ```` ``` ```` fences and single backticks.
- **Scanned/image-only PDF or empty file upload:** Must show a clear inline warning instead of silently producing an empty rewrite.
- **Unsupported file extension (e.g., `.png`, `.zip`) or blocked CDN library:** Must show a specific, actionable inline error message.
- **Idempotency:** Running `humanizeText()` twice on the same output in `auto` mode must produce the same text and zero new `fixed` findings on the second pass.

---

### Task 1: Core Rule Engine (`docs/humanizer-engine.js`)

**Files:**
- Create: `docs/humanizer-engine.js`
- Test: `tests/humanizer-engine.test.mjs`

**Interfaces:**
- Produces:
  - `countWords(text: string): number`
  - `computeWordDiff(original: string, rewritten: string): Array<{ type: 'same' | 'removed' | 'added', value: string }>`
  - `humanizeText(input: string, options?: { mode?: 'auto' | 'review', strictCopyedit?: boolean }): { text: string, findings: Finding[], stats: { originalWords: number, finalWords: number, fixedCount: number, reviewCount: number } }`
  - `Finding`: `{ patternNumber: number, category: string, label: string, severity: 'fixed' | 'review', match: string, suggestion: string, reason: string }`
  - `SAMPLE_DRAFT: string`

- [ ] **Step 1: Write the failing test suite `tests/humanizer-engine.test.mjs`**

Test with `node:test` and `node:assert/strict`:
- Protects fenced code blocks (` ```js ... ``` `), inline code (`` `delve --seamless` ``), URLs, emails, and direct quotations (`"We must leverage synergy"` and `“utilize the pivotal tapestry”`) verbatim.
- Auto-fixes §4 staged run-ups (`Here's what you need to know.`, `In today's fast-paced world,`), §8 repeated em-dashes in a single sentence, §10 common hyphenated predicates (`is well-documented`), §12 stock AI words (`delve into`, `utilize`, `leverage`, `commence`, `facilitate`), §13 `testament to`, §18 `serves as a` / `features built-in` / `boasts`, §20 decorative heading emoji (`## 🚀 Our Exciting Launch`), §21 curly quotes outside direct quotes, §22 chatbot residue (`Great question!`, `I hope this helps!`, `Let me know if you'd like me to dive deeper!`), and §25 meta-document lead-ins (`The table below compares`).
- Flags review-only patterns without altering text: §1 `not just X, but Y`, §2 `That's the real win.` / `Let that sink in.`, §3 `At its core,`, §5 `I'm not saying we should`, §6 forced triad, §7 3+ repeated sentence openings, §9 `could potentially`, §11 passive voice, §14 `was associated with`, §15 `, underscoring `, §16 `nestled in the heart of`, §17 `experts say`, §23 `Little is known about`, §24 repeated heading in first sentence, §26 `As you know,`.
- `mode: 'review'` leaves input text completely unchanged while still returning findings.
- `strictCopyedit: true` does not alter `serves as` / `delve`? Or better: `strictCopyedit: true` restricts auto-fixes to strictly lossless cleanups (chatbot residue §22, curly quotes outside direct quotes §21, decorative heading emoji §20, unnecessary predicate hyphens §10) while keeping stylistic rewrites as `review`.
- Idempotency: `humanizeText(humanizeText(SAMPLE_DRAFT).text).text === humanizeText(SAMPLE_DRAFT).text` and `fixedCount === 0` on pass 2.
- `computeWordDiff('hello world', 'hello friend')` returns `same`/`removed`/`added` tokens.
- Empty/whitespace-only input returns empty text and zero findings.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/humanizer-engine.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `docs/humanizer-engine.js`).

- [ ] **Step 3: Implement `docs/humanizer-engine.js`**

Implement clean, modular helpers:
1. Placeholder masking/restoring for fenced code blocks, inline code, URLs, emails, and direct quotes (`"..."` / `“...”` — keeping quote text and original quote marks verbatim).
2. Ordered rule definitions covering all 26 patterns from `SKILL.md`, separating deterministic auto-fixes from review-only regex/heuristic checks.
3. Spacing/capitalization cleanup after removals (without collapsing intentional blank lines or Markdown structure).
4. `countWords`, `computeWordDiff` (LCS-based word diff with a fast safeguard for very large inputs > 2,000 tokens), and `SAMPLE_DRAFT`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/humanizer-engine.test.mjs`
Expected: PASS (all tests green).

- [ ] **Step 5: Commit**

```bash
git add docs/humanizer-engine.js tests/humanizer-engine.test.mjs
git commit -m "feat(web): add client-side 26-pattern humanizer engine"
```

---

### Task 2: Client-Side File Import & Export (`docs/file-io.js`)

**Files:**
- Create: `docs/file-io.js`
- Test: `tests/file-io.test.mjs`

**Interfaces:**
- Produces:
  - `SUPPORTED_EXTENSIONS: string[]` (`['.pdf', '.docx', '.txt', '.md']`)
  - `getBaseName(fileName: string): string`
  - `validateFile(file: { name: string, size?: number }): { ok: boolean, ext?: string, error?: string }`
  - `reconstructPdfPageText(items: Array<{ str: string, transform?: number[] }>): string`
  - `parseTextBlocks(text: string): Array<{ type: 'heading' | 'paragraph', level?: number, text: string }>`
  - `importDocument(file: File): Promise<{ text: string, fileName: string, ext: string, warning?: string }>`
  - `exportDocx(text: string, baseName?: string): Promise<string>` (returns downloaded filename)
  - `exportPdf(text: string, baseName?: string): Promise<string>` (returns downloaded filename)

- [ ] **Step 1: Write the failing test suite `tests/file-io.test.mjs`**

Test pure helpers directly in Node:
- `getBaseName('my-report.final.docx') === 'my-report.final'` and `getBaseName('README') === 'README'`.
- `validateFile` accepts `.pdf`, `.docx`, `.txt`, `.md` (case-insensitive) and rejects `.png` / `.zip` with a clear error naming supported formats.
- `reconstructPdfPageText` inserts newlines when the Y-coordinate (`transform[5]`) shifts significantly and spaces on the same line.
- `parseTextBlocks` converts `# H1` / `## H2` into heading blocks and blank-line-separated text into paragraph blocks, skipping empty leading/trailing blocks.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/file-io.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `docs/file-io.js`).

- [ ] **Step 3: Implement `docs/file-io.js`**

- Use `file.text()` for `.txt` / `.md`.
- Use `globalThis.mammoth.extractRawText({ arrayBuffer })` for `.docx`, throwing a clear error if `mammoth` CDN didn't load.
- Use `globalThis.pdfjsLib.getDocument({ data: arrayBuffer })` for `.pdf`, iterating pages and using `reconstructPdfPageText`; return a warning if extracted text is empty (scanned/image-only PDF).
- Use `globalThis.docx` (`Document`, `Packer`, `Paragraph`, `HeadingLevel`, `TextRun`) to build `<baseName>-humanized.docx` and trigger browser download via a temporary `<a download>` blob URL.
- Use `globalThis.jspdf.jsPDF` with clean margins, font hierarchy, line wrapping (`splitTextToSize`), and multi-page pagination to save `<baseName>-humanized.pdf`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/file-io.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add docs/file-io.js tests/file-io.test.mjs
git commit -m "feat(web): add client-side pdf/docx/txt/md import and export"
```

---

### Task 3: Static Web UI (`docs/index.html`, `docs/styles.css`, `docs/app.js`)

**Files:**
- Create: `docs/index.html`
- Create: `docs/styles.css`
- Create: `docs/app.js`

**Interfaces:**
- Consumes: `docs/humanizer-engine.js` (`humanizeText`, `computeWordDiff`, `countWords`, `SAMPLE_DRAFT`) and `docs/file-io.js` (`importDocument`, `exportDocx`, `exportPdf`, `getBaseName`).

- [ ] **Step 1: Write `docs/index.html`**

Semantic HTML5 structure:
- Header with title **Humanizer**, subtitle, privacy pill ("Runs in your browser — nothing is uploaded"), and GitHub repo link.
- Two-column workspace (`Input` panel + `Output` panel) collapsing to one column on mobile.
- Input panel: drag-and-drop zone + hidden `<input type="file" accept=".pdf,.docx,.txt,.md">`, loaded-file pill, textarea, mode toggle (`Auto-fix safe patterns` / `Review only`), `Strict copyedit` checkbox, buttons (`Humanize`, `Try sample`, `Clear`).
- Inline status/error banner (`role="alert"` / `aria-live="polite"`).
- Output panel: summary stats bar (original words, humanized words, auto-fixes, review flags), tabs (`Humanized`, `Changes`, `Diff`), editable humanized textarea, grouped findings view, word diff view, and action bar (`Copy`, `Download .docx`, `Download .pdf`).
- Pinned CDN `<script>` tags for:
  - `pdf.js` (`https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs` or UMD `pdfjs-dist@3.11.174/build/pdf.min.js` for broad compatibility with global `window.pdfjsLib`)
  - `mammoth.js` (`https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js`)
  - `docx` (`https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js`)
  - `jspdf` (`https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js`)
- `<script type="module" src="./app.js"></script>`.

- [ ] **Step 2: Write `docs/styles.css`**

Clean, calm editorial aesthetic:
- Warm off-white paper canvas, crisp white cards with subtle borders, slate ink text, single teal/indigo accent color.
- High-contrast text (`>= 4.5:1`), visible focus rings, comfortable line-height and measure.
- Styled dropzone (active drag state), badges (`Fixed` vs `Review`), diff highlights (soft red strikethrough for removed, soft green for added), responsive breakpoint at `900px`, toast notification.

- [ ] **Step 3: Write `docs/app.js`**

Wire up:
- Drag-and-drop & file picker → `importDocument(file)` → populate input textarea + file chip + inline warning if any.
- `Try sample` → fills `SAMPLE_DRAFT` and runs humanizer.
- `Humanize` → runs `humanizeText()` with current mode/strictCopyedit, updates output textarea, stats bar, `Changes` grouped list, and `Diff` tokens.
- `Clear` → resets input, output, file state, and banners.
- Tab switching (`Humanized`, `Changes`, `Diff`) with `aria-selected`.
- `Copy` → `navigator.clipboard.writeText()` (with textarea fallback) + toast confirmation.
- `Download .docx` / `Download .pdf` → calls `exportDocx()` / `exportPdf()` with current edited output text and base filename, disabling button during export and surfacing clear error messages on failure.

- [ ] **Step 4: Syntax-check JS modules**

Run: `node --check docs/app.js && node --check docs/humanizer-engine.js && node --check docs/file-io.js`
Expected: exit 0 with no output.

- [ ] **Step 5: Commit**

```bash
git add docs/index.html docs/styles.css docs/app.js
git commit -m "feat(web): build responsive Humanizer UI and export controls"
```

---

### Task 4: GitHub Pages Workflow, Repo Checks & Browser Verification

**Files:**
- Create: `.github/workflows/pages.yml`
- Modify: `README.md` (add a short "Try it in your browser" link section pointing to the GitHub Pages URL)

- [ ] **Step 1: Create `.github/workflows/pages.yml`**

Workflow triggered on `push` to `main` (and `workflow_dispatch`):
- Permissions: `contents: read`, `pages: write`, `id-token: write`.
- Copies only `docs/index.html`, `docs/styles.css`, `docs/app.js`, `docs/humanizer-engine.js`, `docs/file-io.js`, and creates `.nojekyll` into `_site/` (never publishes `docs/superpowers/`).
- Uses `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, and `actions/deploy-pages@v4`.

- [ ] **Step 2: Run existing repo validation checks + unit tests**

Run:
```bash
node --test tests/humanizer-engine.test.mjs tests/file-io.test.mjs
cmp SKILL.md skills/humanizer/SKILL.md
npx --yes skills@1.5.20 add . --list
claude plugin validate .
```
Expected: all pass with exit 0.

- [ ] **Step 3: Verify live in browser with Chrome DevTools MCP**

1. Start a local static server serving `docs/` (`python3 -m http.server 4173 --directory docs`, `IsDaemon: true`).
2. Open `http://localhost:4173` using `chrome-devtools` MCP (`new_page`).
3. Check console messages (`list_console_messages`) — verify zero errors and all CDN libraries loaded (`evaluate_script` checking `pdfjsLib`, `mammoth`, `docx`, `jspdf`).
4. Click **Try sample**, click **Humanize**, verify stats bar updates, switch to **Changes** and **Diff** tabs, verify **Download .docx** and **Download .pdf** buttons trigger without console errors.
5. Take a screenshot (`take_screenshot`) to verify visual layout and readability.
6. Stop the temporary local server after verification.

- [ ] **Step 4: Commit and push, then enable/verify GitHub Pages**

Push the branch, open/merge or update GitHub Pages (`build_type: workflow` via `gh api`) so the shareable link works cleanly.
