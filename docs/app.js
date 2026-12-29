import {
  humanizeText,
  computeWordDiff,
  countWords,
  buildAiPrompt,
  SAMPLE_DRAFT,
} from './humanizer-engine.js';
import {
  importDocument,
  exportDocx,
  exportPdf,
  getBaseName,
} from './file-io.js';

// Configure PDF.js worker URL when CDN script loads
function ensurePdfWorker() {
  if (globalThis.pdfjsLib && !globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc) {
    globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  }
}

const el = {
  banner: document.getElementById('banner'),
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('file-input'),
  fileChip: document.getElementById('file-chip'),
  fileChipName: document.getElementById('file-chip-name'),
  fileClearBtn: document.getElementById('file-clear-btn'),
  inputText: document.getElementById('input-text'),
  inputWordCount: document.getElementById('input-word-count'),
  strictCopyedit: document.getElementById('strict-copyedit'),
  writingSample: document.getElementById('writing-sample'),
  humanizeBtn: document.getElementById('humanize-btn'),
  copyPromptBtn: document.getElementById('copy-prompt-btn'),
  sampleBtn: document.getElementById('sample-btn'),
  clearBtn: document.getElementById('clear-btn'),
  outputText: document.getElementById('output-text'),
  statOriginal: document.getElementById('stat-original'),
  statFinal: document.getElementById('stat-final'),
  statFixed: document.getElementById('stat-fixed'),
  statReview: document.getElementById('stat-review'),
  changesList: document.getElementById('changes-list'),
  diffView: document.getElementById('diff-view'),
  copyBtn: document.getElementById('copy-btn'),
  downloadDocxBtn: document.getElementById('download-docx-btn'),
  downloadPdfBtn: document.getElementById('download-pdf-btn'),
  toast: document.getElementById('toast'),
  tabs: Array.from(document.querySelectorAll('.tab')),
  tabPanels: Array.from(document.querySelectorAll('.tab-panel')),
};

let currentBaseName = 'humanized';
let toastTimer = null;

function showBanner(message, type = 'info') {
  el.banner.textContent = message;
  el.banner.className = `banner ${type}`;
  el.banner.hidden = false;
}

function hideBanner() {
  el.banner.hidden = true;
  el.banner.textContent = '';
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2600);
}

function getSelectedMode() {
  const checked = document.querySelector('input[name="mode"]:checked');
  return checked ? checked.value : 'auto';
}

function updateInputWordCount() {
  const words = countWords(el.inputText.value);
  el.inputWordCount.textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
}

function setOutputActionsEnabled(enabled) {
  el.copyBtn.disabled = !enabled;
  el.downloadDocxBtn.disabled = !enabled;
  el.downloadPdfBtn.disabled = !enabled;
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function switchTab(targetId) {
  for (const tab of el.tabs) {
    const isActive = tab.getAttribute('aria-controls') === targetId;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  }
  for (const panel of el.tabPanels) {
    panel.hidden = panel.id !== targetId;
  }
}

function renderChanges(findings) {
  el.changesList.replaceChildren();

  if (!findings.length) {
    const p = document.createElement('p');
    p.className = 'empty-state';
    p.textContent = 'No AI writing patterns detected in this text.';
    el.changesList.appendChild(p);
    return;
  }

  const groups = new Map();
  for (const finding of findings) {
    const key = `${finding.patternNumber}:${finding.severity}`;
    if (!groups.has(key)) {
      groups.set(key, {
        patternNumber: finding.patternNumber,
        label: finding.label,
        severity: finding.severity,
        items: [],
      });
    }
    groups.get(key).items.push(finding);
  }

  for (const group of groups.values()) {
    const section = document.createElement('div');
    section.className = 'finding-group';

    const header = document.createElement('div');
    header.className = 'finding-group-header';

    const title = document.createElement('span');
    title.className = 'finding-group-title';
    title.textContent = `§${group.patternNumber} ${group.label} (${group.items.length})`;

    const badge = document.createElement('span');
    badge.className = `badge ${group.severity === 'fixed' ? 'badge-fixed' : 'badge-review'}`;
    badge.textContent = group.severity === 'fixed' ? 'Fixed' : 'Review';

    header.append(title, badge);
    section.appendChild(header);

    for (const item of group.items) {
      const card = document.createElement('div');
      card.className = `finding-item ${item.severity}`;

      const match = document.createElement('span');
      match.className = 'finding-match';
      match.textContent = item.match;

      const meta = document.createElement('div');
      meta.className = 'finding-meta';
      meta.textContent = `${item.suggestion} — ${item.reason}`;

      card.append(match, meta);
      section.appendChild(card);
    }

    el.changesList.appendChild(section);
  }
}

function renderDiff(original, rewritten) {
  el.diffView.replaceChildren();
  const tokens = computeWordDiff(original, rewritten);
  if (!tokens.length) {
    const p = document.createElement('p');
    p.className = 'empty-state';
    p.textContent = 'Nothing to compare yet.';
    el.diffView.appendChild(p);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const token of tokens) {
    if (token.type === 'same') {
      fragment.appendChild(document.createTextNode(token.value));
    } else {
      const span = document.createElement('span');
      span.className = token.type === 'removed' ? 'diff-del' : 'diff-add';
      span.textContent = token.value;
      fragment.appendChild(span);
    }
  }
  el.diffView.appendChild(fragment);
}

function runHumanizer() {
  hideBanner();
  const source = el.inputText.value;
  if (!source.trim()) {
    showBanner('Paste some text or upload a document first.', 'warning');
    return;
  }

  const mode = getSelectedMode();
  const strictCopyedit = el.strictCopyedit.checked;
  const result = humanizeText(source, { mode, strictCopyedit });

  el.outputText.value = result.text;
  el.statOriginal.textContent = String(result.stats.originalWords);
  el.statFinal.textContent = String(result.stats.finalWords);
  el.statFixed.textContent = String(result.stats.fixedCount);
  el.statReview.textContent = String(result.stats.reviewCount);

  renderChanges(result.findings);
  renderDiff(source, result.text);
  setOutputActionsEnabled(Boolean(result.text.trim()));
}

async function handleFileSelection(file) {
  if (!file) return;
  hideBanner();
  ensurePdfWorker();

  try {
    showBanner(`Reading ${file.name}...`, 'info');
    const loaded = await importDocument(file);
    el.inputText.value = loaded.text;
    currentBaseName = getBaseName(loaded.fileName);
    el.fileChipName.textContent = `${loaded.fileName}${file.size ? ` (${formatFileSize(file.size)})` : ''}`;
    el.fileChip.hidden = false;
    updateInputWordCount();

    if (loaded.warning) {
      showBanner(loaded.warning, 'warning');
    } else {
      hideBanner();
      showToast(`Loaded ${loaded.fileName}`);
    }
  } catch (err) {
    showBanner(err instanceof Error ? err.message : 'Could not read that file.', 'error');
  } finally {
    el.fileInput.value = '';
  }
}

function resetAll() {
  hideBanner();
  el.inputText.value = '';
  el.outputText.value = '';
  el.fileChip.hidden = true;
  el.fileChipName.textContent = '';
  currentBaseName = 'humanized';
  updateInputWordCount();
  el.statOriginal.textContent = '0';
  el.statFinal.textContent = '0';
  el.statFixed.textContent = '0';
  el.statReview.textContent = '0';
  el.changesList.innerHTML = '<p class="empty-state">Run <strong>Humanize</strong> to see applied fixes and flagged patterns.</p>';
  el.diffView.innerHTML = '<p class="empty-state">Run <strong>Humanize</strong> to compare the original draft and rewrite.</p>';
  setOutputActionsEnabled(false);
  switchTab('view-humanized');
}

// Event bindings
el.inputText.addEventListener('input', updateInputWordCount);
el.outputText.addEventListener('input', () => {
  const words = countWords(el.outputText.value);
  el.statFinal.textContent = String(words);
  setOutputActionsEnabled(words > 0);
});

el.humanizeBtn.addEventListener('click', runHumanizer);

el.sampleBtn.addEventListener('click', () => {
  el.inputText.value = SAMPLE_DRAFT;
  currentBaseName = 'sample-draft';
  el.fileChip.hidden = true;
  updateInputWordCount();
  runHumanizer();
});

el.clearBtn.addEventListener('click', resetAll);

el.fileClearBtn.addEventListener('click', () => {
  el.fileChip.hidden = true;
  el.fileChipName.textContent = '';
  currentBaseName = 'humanized';
});

el.dropzone.addEventListener('click', () => el.fileInput.click());
el.dropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    el.fileInput.click();
  }
});

el.dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  el.dropzone.classList.add('dragover');
});

el.dropzone.addEventListener('dragleave', () => {
  el.dropzone.classList.remove('dragover');
});

el.dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  el.dropzone.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  handleFileSelection(file);
});

el.fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  handleFileSelection(file);
});

for (const tab of el.tabs) {
  tab.addEventListener('click', () => {
    switchTab(tab.getAttribute('aria-controls'));
  });
}

let cachedSkillMarkdown = null;

async function loadSkillMarkdown() {
  if (cachedSkillMarkdown) return cachedSkillMarkdown;
  const sources = [
    './SKILL.md',
    'https://raw.githubusercontent.com/Asfailman/humanizerAspa/main/SKILL.md',
  ];
  for (const url of sources) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        cachedSkillMarkdown = await response.text();
        return cachedSkillMarkdown;
      }
    } catch {
      // Try next fallback source
    }
  }
  return '';
}

async function copyString(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const temp = document.createElement('textarea');
  temp.value = text;
  temp.style.position = 'fixed';
  temp.style.opacity = '0';
  document.body.appendChild(temp);
  temp.select();
  document.execCommand('copy');
  temp.remove();
}

el.copyPromptBtn.addEventListener('click', async () => {
  hideBanner();
  const draft = el.inputText.value;
  if (!draft.trim()) {
    showBanner('Paste some text or upload a document first.', 'warning');
    return;
  }
  el.copyPromptBtn.disabled = true;
  try {
    const skillMd = await loadSkillMarkdown();
    const prompt = buildAiPrompt(skillMd, draft, {
      strictCopyedit: el.strictCopyedit.checked,
      writingSample: el.writingSample ? el.writingSample.value : '',
    });
    await copyString(prompt);
    showToast('AI prompt copied — paste into ChatGPT, Claude, or Gemini!');
  } catch {
    showBanner('Could not copy the prompt automatically. Try again or allow clipboard access.', 'warning');
  } finally {
    el.copyPromptBtn.disabled = false;
  }
});

el.copyBtn.addEventListener('click', async () => {
  const text = el.outputText.value;
  if (!text) return;
  try {
    await copyString(text);
    showToast('Copied humanized text');
  } catch {
    showBanner('Could not copy automatically. Select the text and press Ctrl+C / Cmd+C.', 'warning');
  }
});

el.downloadDocxBtn.addEventListener('click', async () => {
  const text = el.outputText.value;
  if (!text) return;
  el.downloadDocxBtn.disabled = true;
  try {
    const fileName = await exportDocx(text, currentBaseName);
    showToast(`Downloaded ${fileName}`);
  } catch (err) {
    showBanner(err instanceof Error ? err.message : 'Failed to export .docx file.', 'error');
  } finally {
    el.downloadDocxBtn.disabled = !el.outputText.value.trim();
  }
});

el.downloadPdfBtn.addEventListener('click', async () => {
  const text = el.outputText.value;
  if (!text) return;
  el.downloadPdfBtn.disabled = true;
  try {
    const fileName = await exportPdf(text, currentBaseName);
    showToast(`Downloaded ${fileName}`);
  } catch (err) {
    showBanner(err instanceof Error ? err.message : 'Failed to export .pdf file.', 'error');
  } finally {
    el.downloadPdfBtn.disabled = !el.outputText.value.trim();
  }
});
