import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_EXTENSIONS,
  getBaseName,
  validateFile,
  reconstructPdfPageText,
  parseTextBlocks,
  importDocument,
} from '../docs/file-io.js';

test('SUPPORTED_EXTENSIONS includes pdf, docx, txt, and md', () => {
  assert.deepEqual(SUPPORTED_EXTENSIONS, ['.pdf', '.docx', '.txt', '.md']);
});

test('getBaseName strips only the final extension', () => {
  assert.equal(getBaseName('my-report.final.docx'), 'my-report.final');
  assert.equal(getBaseName('README'), 'README');
  assert.equal(getBaseName('notes.PDF'), 'notes');
});

test('validateFile accepts supported extensions case-insensitively and rejects others', () => {
  assert.deepEqual(validateFile({ name: 'draft.PDF', size: 1200 }), { ok: true, ext: '.pdf' });
  assert.deepEqual(validateFile({ name: 'essay.docx', size: 500 }), { ok: true, ext: '.docx' });
  assert.deepEqual(validateFile({ name: 'notes.txt', size: 20 }), { ok: true, ext: '.txt' });
  assert.deepEqual(validateFile({ name: 'post.MD', size: 300 }), { ok: true, ext: '.md' });

  const bad = validateFile({ name: 'photo.png', size: 400 });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /\.pdf/);
  assert.match(bad.error, /\.docx/);
});

test('reconstructPdfPageText inserts newlines on Y-coordinate jumps and spaces on the same line', () => {
  const items = [
    { str: 'Hello', transform: [1, 0, 0, 1, 10, 700] },
    { str: 'world', transform: [1, 0, 0, 1, 50, 700] },
    { str: 'Next', transform: [1, 0, 0, 1, 10, 680] },
    { str: 'line', transform: [1, 0, 0, 1, 45, 680] },
  ];
  assert.equal(reconstructPdfPageText(items), 'Hello world\nNext line');
});

test('parseTextBlocks separates headings and paragraphs cleanly', () => {
  const input = '\n# Main Title\n\nFirst paragraph line one.\nLine two.\n\n## Subtitle\n\nSecond paragraph.\n';
  assert.deepEqual(parseTextBlocks(input), [
    { type: 'heading', level: 1, text: 'Main Title' },
    { type: 'paragraph', text: 'First paragraph line one. Line two.' },
    { type: 'heading', level: 2, text: 'Subtitle' },
    { type: 'paragraph', text: 'Second paragraph.' },
  ]);
});

test('importDocument reads plain text files and warns on empty files', async () => {
  const fakeTextFile = {
    name: 'note.txt',
    size: 11,
    async text() {
      return 'Hello world';
    },
  };
  const loaded = await importDocument(fakeTextFile);
  assert.equal(loaded.text, 'Hello world');
  assert.equal(loaded.ext, '.txt');
  assert.equal(loaded.warning, undefined);

  const emptyFile = {
    name: 'empty.txt',
    size: 0,
    async text() {
      return '   ';
    },
  };
  const loadedEmpty = await importDocument(emptyFile);
  assert.match(loadedEmpty.warning, /empty/i);
});

test('importDocument gives a clear error when PDF.js or Mammoth CDN is missing', async () => {
  const origMammoth = globalThis.mammoth;
  const origPdf = globalThis.pdfjsLib;
  delete globalThis.mammoth;
  delete globalThis.pdfjsLib;

  try {
    await assert.rejects(
      () => importDocument({ name: 'doc.docx', size: 10, async arrayBuffer() { return new ArrayBuffer(10); } }),
      /mammoth/i,
    );
    await assert.rejects(
      () => importDocument({ name: 'doc.pdf', size: 10, async arrayBuffer() { return new ArrayBuffer(10); } }),
      /pdf\.js/i,
    );
  } finally {
    if (origMammoth !== undefined) globalThis.mammoth = origMammoth;
    if (origPdf !== undefined) globalThis.pdfjsLib = origPdf;
  }
});
