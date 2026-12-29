// Client-side import (.pdf, .docx, .txt, .md) and export (.docx, .pdf).
// Uses pinned global CDN libraries in the browser; pure helpers work in Node.js too.

export const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md'];

export function getBaseName(fileName = 'document') {
  const clean = String(fileName).trim() || 'document';
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0) return clean;
  return clean.slice(0, lastDot);
}

export function validateFile(file) {
  if (!file || !file.name) {
    return { ok: false, error: 'Please choose a valid file.' };
  }
  const lower = file.name.toLowerCase();
  const ext = SUPPORTED_EXTENSIONS.find((candidate) => lower.endsWith(candidate));
  if (!ext) {
    return {
      ok: false,
      error: `Unsupported file type. Upload one of: ${SUPPORTED_EXTENSIONS.join(', ')}.`,
    };
  }
  return { ok: true, ext };
}

export function reconstructPdfPageText(items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  const lines = [];
  let currentLine = '';
  let lastY = null;

  for (const item of items) {
    const str = (item && typeof item.str === 'string' ? item.str : '').trim();
    if (!str) continue;
    const y = Array.isArray(item.transform) ? item.transform[5] : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine) lines.push(currentLine.trim());
      currentLine = str;
    } else {
      currentLine = currentLine ? `${currentLine} ${str}` : str;
    }
    if (y !== null) lastY = y;
  }

  if (currentLine) lines.push(currentLine.trim());
  return lines.join('\n');
}

export function parseTextBlocks(text) {
  if (!text || !text.trim()) return [];
  const rawBlocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/);
  const blocks = [];

  for (const raw of rawBlocks) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch && !trimmed.includes('\n')) {
      blocks.push({
        type: 'heading',
        level: Math.min(headingMatch[1].length, 3),
        text: headingMatch[2].trim(),
      });
    } else {
      const joined = trimmed
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' ');
      blocks.push({ type: 'paragraph', text: joined });
    }
  }

  return blocks;
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importDocument(file) {
  const check = validateFile(file);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const { ext } = check;
  let text = '';
  let warning;

  if (ext === '.txt' || ext === '.md') {
    text = await file.text();
    if (!text.trim()) {
      warning = 'This file appears to be empty.';
    }
    return { text, fileName: file.name, ext, warning };
  }

  if (ext === '.docx') {
    if (!globalThis.mammoth || typeof globalThis.mammoth.extractRawText !== 'function') {
      throw new Error(
        'Mammoth.js failed to load from the CDN. Check your internet connection or paste the text directly.',
      );
    }
    const arrayBuffer = await file.arrayBuffer();
    const result = await globalThis.mammoth.extractRawText({ arrayBuffer });
    text = (result?.value || '').trim();
    if (!text) {
      warning = 'No readable text was found in this .docx file.';
    }
    return { text, fileName: file.name, ext, warning };
  }

  if (ext === '.pdf') {
    if (!globalThis.pdfjsLib || typeof globalThis.pdfjsLib.getDocument !== 'function') {
      throw new Error(
        'PDF.js failed to load from the CDN. Check your internet connection or paste the text directly.',
      );
    }
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await globalThis.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = reconstructPdfPageText(content.items || []);
      if (pageText) pages.push(pageText);
    }

    text = pages.join('\n\n').trim();
    if (!text) {
      warning =
        'No extractable text found in this PDF. It may be scanned or image-only; paste the text directly instead.';
    }
    return { text, fileName: file.name, ext, warning };
  }

  throw new Error(`Unsupported file type: ${ext}`);
}

export async function exportDocx(text, baseName = 'humanized') {
  if (!globalThis.docx || !globalThis.docx.Document || !globalThis.docx.Packer) {
    throw new Error(
      'The .docx export library failed to load from the CDN. Check your internet connection and reload the page.',
    );
  }

  const { Document, Packer, Paragraph, HeadingLevel, TextRun } = globalThis.docx;
  const blocks = parseTextBlocks(text);
  const headingMap = {
    1: HeadingLevel.HEADING_1,
    2: HeadingLevel.HEADING_2,
    3: HeadingLevel.HEADING_3,
  };

  const children = blocks.map((block) => {
    if (block.type === 'heading') {
      return new Paragraph({
        text: block.text,
        heading: headingMap[block.level] || HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 120 },
      });
    }
    return new Paragraph({
      children: [new TextRun({ text: block.text, size: 22 })],
      spacing: { after: 160, line: 276 },
    });
  });

  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun({ text: '' })] }));
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const outName = `${getBaseName(baseName)}-humanized.docx`;
  triggerDownload(blob, outName);
  return outName;
}

export async function exportPdf(text, baseName = 'humanized') {
  const jspdfGlobal = globalThis.jspdf;
  if (!jspdfGlobal || !jspdfGlobal.jsPDF) {
    throw new Error(
      'The PDF export library (jsPDF) failed to load from the CDN. Check your internet connection and reload the page.',
    );
  }

  const { jsPDF } = jspdfGlobal;
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 56;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (heightNeeded) => {
    if (y + heightNeeded > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  const blocks = parseTextBlocks(text);
  for (const block of blocks) {
    if (block.type === 'heading') {
      const fontSize = block.level === 1 ? 18 : block.level === 2 ? 15 : 13;
      const lineHeight = fontSize * 1.35;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(fontSize);
      const lines = pdf.splitTextToSize(block.text, maxWidth);
      y += 6;
      for (const line of lines) {
        ensureSpace(lineHeight);
        pdf.text(line, margin, y);
        y += lineHeight;
      }
      y += 6;
    } else {
      const fontSize = 11;
      const lineHeight = 16;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(fontSize);
      const lines = pdf.splitTextToSize(block.text, maxWidth);
      for (const line of lines) {
        ensureSpace(lineHeight);
        pdf.text(line, margin, y);
        y += lineHeight;
      }
      y += 10;
    }
  }

  const outName = `${getBaseName(baseName)}-humanized.pdf`;
  pdf.save(outName);
  return outName;
}
