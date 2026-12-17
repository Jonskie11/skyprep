import type { Difficulty, SourceKind } from '../types';
import { normalizeWs, tidyNotes } from './utils';

export interface ParsedQuestionInput {
  stem: string;
  choices: string[];
  answer: number;
  explanation?: string;
  author?: string;
  topic?: string;
  difficulty?: Difficulty;
  tags?: string[];
}

export interface ParsedFile {
  title: string;
  text: string;
  pages?: string[];
  kind: SourceKind;
  questions?: ParsedQuestionInput[];
  warning?: string;
}

export const MAX_FILE_MB = 500;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

function baseTitle(name: string | null | undefined): string {
  return String(name ?? '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim() || 'Untitled source';
}

function letterToIndex(value: string): number | null {
  const v = value.trim().toUpperCase();
  if (/^[A-H]$/.test(v)) return v.charCodeAt(0) - 65;
  return null;
}

export function normalizeImportedQuestions(raw: unknown): ParsedQuestionInput[] | null {
  const container = raw as { questions?: unknown } | null;
  const list = Array.isArray(raw) ? raw : container?.questions;
  if (!Array.isArray(list)) return null;
  const out: ParsedQuestionInput[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const stem = [obj.stem, obj.question, obj.prompt, obj.text].find((v) => typeof v === 'string') as
      | string
      | undefined;
    const rawChoices = [obj.choices, obj.options, obj.answers].find((v) => Array.isArray(v)) as
      | unknown[]
      | undefined;
    if (!stem || !rawChoices || rawChoices.length < 2) continue;
    const choices = rawChoices.map((c) => String(c).trim()).filter(Boolean);
    if (choices.length < 2) continue;
    let answer = -1;
    if (typeof obj.answer === 'number') answer = obj.answer;
    else if (typeof obj.answerIndex === 'number') answer = obj.answerIndex;
    else if (typeof obj.correct === 'number') answer = obj.correct;
    else if (typeof obj.answer === 'string') {
      const asLetter = letterToIndex(obj.answer);
      const match = choices.findIndex((c) => c.toLowerCase() === String(obj.answer).trim().toLowerCase());
      answer = match >= 0 ? match : asLetter ?? -1;
    } else if (typeof obj.correct === 'string') {
      const asLetter = letterToIndex(obj.correct);
      const match = choices.findIndex((c) => c.toLowerCase() === String(obj.correct).trim().toLowerCase());
      answer = match >= 0 ? match : asLetter ?? -1;
    }
    if (answer < 0 || answer >= choices.length) continue;
    const difficulty = ['easy', 'medium', 'hard'].includes(String(obj.difficulty))
      ? (obj.difficulty as Difficulty)
      : 'medium';
    out.push({
      stem: stem.trim(),
      choices,
      answer,
      explanation: typeof obj.explanation === 'string' ? obj.explanation : undefined,
      author: typeof obj.author === 'string' ? obj.author : undefined,
      topic: typeof obj.topic === 'string' ? obj.topic : undefined,
      difficulty,
      tags: Array.isArray(obj.tags) ? obj.tags.map(String).slice(0, 6) : undefined,
    });
  }
  return out.length ? out : null;
}

export function questionsToText(questions: ParsedQuestionInput[]): string {
  return questions
    .map((q, i) => {
      const letters = q.choices.map((c, j) => `${String.fromCharCode(65 + j)}. ${c}`).join('\n');
      return `${i + 1}. ${q.stem}\n${letters}\nAnswer: ${String.fromCharCode(65 + q.answer)}${
        q.explanation ? `\nExplanation: ${q.explanation}` : ''
      }`;
    })
    .join('\n\n');
}

type PdfModule = typeof import('pdfjs-dist');

interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PdfLine {
  y: number;
  height: number;
  items: PdfTextItem[];
}

function cleanLayout(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

function preserveTextLayout(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim();
}

function renderPdfLines(lines: PdfLine[]): string {
  const rendered: string[] = [];
  let previousY: number | null = null;
  let previousHeight = 10;
  for (const line of lines) {
    const ordered = [...line.items].sort((a, b) => a.x - b.x);
    let text = '';
    let endX: number | null = null;
    for (const item of ordered) {
      if (text && endX !== null) {
        const gap = item.x - endX;
        if (gap > 1.2) text += gap > 18 ? '\t' : ' ';
      }
      text += item.str;
      endX = item.x + item.width;
    }
    text = text.replace(/[ \t]+$/, '');
    if (!text) continue;
    if (previousY !== null && previousY - line.y > Math.max(previousHeight, line.height) * 1.7) {
      rendered.push('');
    }
    rendered.push(text);
    previousY = line.y;
    previousHeight = line.height;
  }
  return rendered.join('\n');
}

function detectColumnSplit(lines: PdfLine[]): number | null {
  const pageWidth = Math.max(
    ...lines.flatMap((line) => line.items.map((item) => item.x + item.width)),
    1
  );
  const candidates: { gap: number; split: number }[] = [];
  for (const line of lines) {
    const ordered = [...line.items].sort((a, b) => a.x - b.x);
    for (let i = 1; i < ordered.length; i++) {
      const previous = ordered[i - 1];
      const current = ordered[i];
      const gap = current.x - (previous.x + previous.width);
      if (gap > Math.max(36, pageWidth * 0.12)) {
        candidates.push({ gap, split: previous.x + previous.width + gap / 2 });
      }
    }
  }
  if (candidates.length < 2) return null;
  candidates.sort((a, b) => b.gap - a.gap);
  return candidates[Math.floor(candidates.length / 2)]?.split ?? null;
}

function layoutPdfPage(items: unknown[]): string {
  const positioned: PdfTextItem[] = [];
  for (const raw of items) {
    const item = raw as { str?: unknown; transform?: number[]; width?: unknown; height?: unknown };
    if (typeof item.str !== 'string' || !item.str) continue;
    const transform = Array.isArray(item.transform) ? item.transform : [];
    positioned.push({
      str: item.str,
      x: Number(transform[4] ?? 0),
      y: Number(transform[5] ?? 0),
      width: Number(item.width ?? item.str.length * 4),
      height: Number(item.height ?? 10) || 10,
    });
  }

  if (!positioned.length) return '';
  positioned.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: PdfLine[] = [];
  for (const item of positioned) {
    const last = lines[lines.length - 1];
    const tolerance = Math.max(2.5, Math.min(item.height, last?.height ?? item.height) * 0.45);
    if (!last || Math.abs(last.y - item.y) > tolerance) {
      lines.push({ y: item.y, height: item.height, items: [item] });
    } else {
      last.items.push(item);
    }
  }

  const split = detectColumnSplit(lines);
  if (split === null) return cleanLayout(renderPdfLines(lines));

  const blocks: string[] = [];
  let leftColumn: PdfLine[] = [];
  let rightColumn: PdfLine[] = [];
  let singleLines: PdfLine[] = [];
  let inColumns = false;
  let lastColumnY: number | null = null;

  const flushColumns = () => {
    if (!inColumns) return;
    const left = renderPdfLines(leftColumn);
    const right = renderPdfLines(rightColumn);
    if (left) blocks.push(left);
    if (right) blocks.push(right);
    leftColumn = [];
    rightColumn = [];
    inColumns = false;
    lastColumnY = null;
  };

  const flushSingles = () => {
    if (!singleLines.length) return;
    const text = renderPdfLines(singleLines);
    if (text) blocks.push(text);
    singleLines = [];
  };

  for (const line of lines) {
    const ordered = [...line.items].sort((a, b) => a.x - b.x);
    const left = ordered.filter((item) => item.x + item.width / 2 < split);
    const right = ordered.filter((item) => item.x + item.width / 2 >= split);
    const spans = ordered.some((item) => item.x < split && item.x + item.width > split);
    const hasBoth = left.length > 0 && right.length > 0;
    const gap = lastColumnY === null ? 0 : lastColumnY - line.y;
    const tooFar = gap > Math.max(line.height, 10) * 3.2;

    if (spans || tooFar) {
      flushColumns();
      singleLines.push(line);
      continue;
    }

    if (hasBoth || inColumns) {
      if (!inColumns) flushSingles();
      inColumns = true;
      if (left.length) leftColumn.push({ ...line, items: left });
      if (right.length) rightColumn.push({ ...line, items: right });
      lastColumnY = line.y;
    } else {
      singleLines.push(line);
    }
  }
  flushColumns();
  flushSingles();
  return cleanLayout(blocks.filter(Boolean).join('\n\n'));
}

async function readPdf(pdfjs: PdfModule, data: Uint8Array): Promise<{ pages: string[]; unreadablePages: number }> {
  const doc = await pdfjs.getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;
  const pages: string[] = [];
  let unreadablePages = 0;
  for (let i = 1; i <= doc.numPages; i++) {
    try {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(layoutPdfPage(content.items));
    } catch {
      unreadablePages += 1;
      pages.push('');
    }
  }
  if (unreadablePages === doc.numPages) {
    throw new Error('The PDF text layer could not be read.');
  }
  return { pages, unreadablePages };
}

async function parsePdf(file: File): Promise<ParsedFile> {
  const data = new Uint8Array(await file.arrayBuffer());
  let pages: string[] = [];
  let unreadablePages = 0;
  let firstError: unknown;

  try {
    const pdfjs = await import('pdfjs-dist');
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const result = await readPdf(pdfjs, data);
    pages = result.pages;
    unreadablePages = result.unreadablePages;
  } catch (err) {
    firstError = err;
    try {
      const legacy = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfModule;
      const workerUrl = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
      legacy.GlobalWorkerOptions.workerSrc = workerUrl;
      const result = await readPdf(legacy, data);
      pages = result.pages;
      unreadablePages = result.unreadablePages;
    } catch (legacyErr) {
      throw firstError ?? legacyErr;
    }
  }

  const text = pages.join('\n\n');
  const warnings: string[] = [];
  if (unreadablePages) warnings.push(`${unreadablePages} page${unreadablePages === 1 ? '' : 's'} could not be read.`);
  if (text.replace(/\s/g, '').length < 200) warnings.push('Very little text was extracted — this PDF may be scanned images.');
  return {
    title: baseTitle(file.name),
    text,
    pages,
    kind: 'pdf',
    warning: warnings.length ? warnings.join(' ') : undefined,
  };
}

async function parseDocx(file: File): Promise<ParsedFile> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return { title: baseTitle(file.name), text: cleanLayout(result.value), kind: 'docx' };
}


function decodeXmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (whole, entity: string) => {
    const key = entity.toLowerCase();
    if (key === 'amp') return '&';
    if (key === 'lt') return '<';
    if (key === 'gt') return '>';
    if (key === 'quot') return '"';
    if (key === 'apos') return "'";
    if (key.startsWith('#x')) return String.fromCodePoint(parseInt(key.slice(2), 16));
    if (key.startsWith('#')) return String.fromCodePoint(parseInt(key.slice(1), 10));
    return whole;
  });
}

function xmlText(xml: string): string {
  return tidyNotes(
    decodeXmlEntities(
      xml
        .replace(/<text:line-break[^>]*\/>/gi, '\n')
        .replace(/<text:tab[^>]*\/>/gi, '\t')
        .replace(/<\/text:(?:p|h|table-cell|table-row)>/gi, '\n\n')
        .replace(/<[^>]+>/g, ' ')
    )
  );
}

async function parsePptx(file: File): Promise<ParsedFile> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slides = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      return na - nb;
    });
  const pages: string[] = [];
  for (const name of slides) {
    const xml = (await zip.file(name)?.async('string')) ?? '';
    const paragraphs = [...xml.matchAll(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g)]
      .map((paragraph) =>
        [...paragraph[1].matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
          .map((run) => decodeXmlEntities(run[1]))
          .join('')
      )
      .filter((line) => line.trim());
    const fallback = [...xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
      .map((m) => decodeXmlEntities(m[1]))
      .join(' ');
    pages.push(cleanLayout(paragraphs.length ? paragraphs.join('\n') : fallback));
  }
  const text = pages.join('\n\n');
  return {
    title: baseTitle(file.name),
    text,
    pages,
    kind: 'slides',
    warning: text.replace(/\s/g, '').length < 100 ? 'Very little slide text was extracted — this deck may be image-only.' : undefined,
  };
}

async function parseOdf(file: File, ext: string): Promise<ParsedFile> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const content = await zip.file('content.xml')?.async('string');
  if (!content) throw new Error('This OpenDocument file has no readable content.');
  const text = xmlText(content);
  return {
    title: baseTitle(file.name),
    text,
    kind: ext === 'odp' ? 'slides' : 'rich',
    warning: text.replace(/\s/g, '').length < 100 ? 'Very little text was extracted from this document.' : undefined,
  };
}

async function parseSheet(file: File, textMode = false): Promise<ParsedFile> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(textMode ? await file.text() : await file.arrayBuffer(), {
    type: textMode ? 'string' : 'array',
  });
  const pages = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    if (!sheet) return `## ${name}`;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, defval: '' });
    const header = (rows[0] ?? []).map((cell) => String(cell ?? '').trim());
    const lines = rows.slice(1).map((row) =>
      row
        .map((cell, index) => {
          const value = String(cell ?? '').trim();
          if (!value) return '';
          return header[index] ? `${header[index]}: ${value}` : value;
        })
        .filter(Boolean)
        .join('. ')
    );
    const fallback = header.filter(Boolean).join('. ');
    return normalizeWs(`## ${name}\n${(lines.filter(Boolean).length ? lines : [fallback]).join('\n')}`);
  });
  const text = pages.join('\n\n');
  return {
    title: baseTitle(file.name),
    text,
    pages,
    kind: 'sheet',
    warning: text.replace(/\s/g, '').length < 100 ? 'Very little text was extracted from this spreadsheet.' : undefined,
  };
}

async function parseRtf(file: File): Promise<ParsedFile> {
  const raw = await file.text();
  const text = cleanLayout(
    raw
      .replace(/\\'([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\u(-?\d+)\??/g, (_, num: string) => String.fromCharCode((Number(num) + 65536) % 65536))
      .replace(/\\par[d]?/gi, '\n')
      .replace(/\\line/gi, '\n')
      .replace(/\\tab/gi, '\t')
      .replace(/\\[a-z]+-?\d* ?/gi, '')
      .replace(/[{}]/g, '')
  );
  return { title: baseTitle(file.name), text, kind: 'rich' };
}

function htmlToText(raw: string): string {
  if (typeof DOMParser === 'undefined') {
    return tidyNotes(
      raw
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<\/?(?:p|div|section|article|li|tr|h[1-6]|blockquote|pre|table|ul|ol)[^>]*>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
    );
  }
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  doc.querySelectorAll('script, style, noscript, svg').forEach((node) => node.remove());
  const blockTags = /^(P|DIV|SECTION|ARTICLE|LI|TR|H[1-6]|BLOCKQUOTE|PRE|TABLE|UL|OL|HEADER|FOOTER)$/;
  const walk = (node: Node): string => {
    if (node.nodeType === 3) return node.textContent ?? '';
    if (node.nodeType !== 1) return '';
    const element = node as HTMLElement;
    if (element.tagName === 'BR') return '\n';
    const inner = [...element.childNodes].map(walk).join('');
    return blockTags.test(element.tagName) ? `\n${inner}\n` : inner;
  };
  return tidyNotes(walk(doc.body));
}

async function parseEpub(file: File): Promise<ParsedFile> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const names = Object.keys(zip.files)
    .filter((name) => /\.(xhtml|html|htm)$/i.test(name))
    .sort();
  const pages: string[] = [];
  for (const name of names) {
    const raw = (await zip.file(name)?.async('string')) ?? '';
    const text = htmlToText(raw);
    if (text) pages.push(text);
  }
  const text = pages.join('\n\n');
  return {
    title: baseTitle(file.name),
    text,
    pages,
    kind: 'rich',
    warning: text.replace(/\s/g, '').length < 100 ? 'Very little text was extracted from this EPUB.' : undefined,
  };
}

async function parseHtml(file: File): Promise<ParsedFile> {
  return { title: baseTitle(file.name), text: htmlToText(await file.text()), kind: 'rich' };
}

function printableRuns(bytes: Uint8Array): string[] {
  const runs: string[] = [];
  let current = '';
  const flush = () => {
    const value = current.trim();
    if (value.length >= 4 && /[A-Za-z]{2}/.test(value)) runs.push(value);
    current = '';
  };
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if (code === 9 || code === 10 || code === 13 || (code >= 32 && code < 0xd800)) {
      current += String.fromCharCode(code);
    } else {
      flush();
    }
  }
  flush();
  return runs;
}

function latinRuns(bytes: Uint8Array): string[] {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  return (text.match(/[\x20-\x7e\r\n\t]{8,}/g) ?? []).filter((run) => /[A-Za-z]{3}/.test(run));
}

async function parseLegacyOle(file: File, ext: 'doc' | 'ppt'): Promise<ParsedFile> {
  const cfbModule = (await import('cfb')) as unknown as { default?: typeof import('cfb') } & typeof import('cfb');
  const CFB = cfbModule.default ?? cfbModule;
  const data = new Uint8Array(await file.arrayBuffer());
  const cfb = CFB.read(data, { type: 'array' });
  const wanted = ext === 'doc' ? /(?:^|\/)WordDocument$/ : /(?:^|\/)PowerPoint Document$/;
  const entry = cfb.FullPaths.map((path) => CFB.find(cfb, path)).find((candidate) => candidate && wanted.test(candidate.name));
  if (!entry?.content) throw new Error(`This legacy .${ext} file has no readable text stream.`);
  const bytes = entry.content instanceof Uint8Array ? entry.content : Uint8Array.from(entry.content as ArrayLike<number>);
  const utf16 = printableRuns(bytes);
  const latin = latinRuns(bytes);
  const chosen = utf16.join('\n').length >= latin.join('\n').length ? utf16 : latin;
  const text = normalizeWs(chosen.join('\n'));
  if (text.replace(/\s/g, '').length < 80) {
    throw new Error(`Very little text could be read from this legacy .${ext} file. Save it as .${ext === 'doc' ? 'docx' : 'pptx'} or PDF for a cleaner import.`);
  }
  return {
    title: baseTitle(file.name),
    text,
    kind: ext === 'doc' ? 'docx' : 'slides',
    warning: 'Legacy file read with a basic text extractor. Re-save as .docx/.pptx or PDF if the questions look incomplete.',
  };
}

export async function parseFile(file: File): Promise<ParsedFile> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`That file is larger than ${MAX_FILE_MB} MB. Try a smaller file or paste the text instead.`);
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') {
    try {
      return await parsePdf(file);
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      throw new Error(
        `This PDF could not be read${detail ? ` (${detail})` : ''}. Try re-saving it as a text-based PDF, or paste the text instead.`
      );
    }
  }
  if (['docx', 'docm', 'dotx', 'dotm'].includes(ext)) return parseDocx(file);
  if (ext === 'doc') return parseLegacyOle(file, 'doc');
  if (['pptx', 'pptm', 'ppsx', 'potx'].includes(ext)) return parsePptx(file);
  if (ext === 'ppt') return parseLegacyOle(file, 'ppt');
  if (['xlsx', 'xlsm', 'xltx', 'xls', 'ods'].includes(ext)) return parseSheet(file);
  if (['csv', 'tsv'].includes(ext)) return parseSheet(file, true);
  if (['odt', 'odp'].includes(ext)) return parseOdf(file, ext);
  if (ext === 'rtf') return parseRtf(file);
  if (['html', 'htm', 'xhtml'].includes(ext)) return parseHtml(file);
  if (ext === 'epub') return parseEpub(file);
  if (ext === 'xml') return { title: baseTitle(file.name), text: xmlText(await file.text()), kind: 'rich' };
  if (ext === 'json') {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('That JSON file could not be parsed.');
    }
    const questions = normalizeImportedQuestions(parsed);
    if (!questions) {
      return { title: baseTitle(file.name), text: normalizeWs(text), kind: 'text' };
    }
    return {
      title: baseTitle(file.name),
      text: questionsToText(questions),
      kind: 'imported',
      questions,
    };
  }
  if (['txt', 'md', 'markdown', 'text'].includes(ext)) {
    const text = preserveTextLayout(await file.text());
    return { title: baseTitle(file.name), text, kind: 'text' };
  }
  throw new Error(
    `Unsupported file type “.${ext}”. Use PDF, DOCX, DOC, PPTX, PPT, XLSX, XLS, ODS, ODT, ODP, RTF, HTML, TXT, MD, CSV, or JSON.`
  );
}

export const SUPPORTED_EXTENSIONS = [
  'pdf',
  'docx',
  'docm',
  'dotx',
  'dotm',
  'doc',
  'pptx',
  'pptm',
  'ppsx',
  'potx',
  'ppt',
  'xlsx',
  'xlsm',
  'xltx',
  'xls',
  'ods',
  'odt',
  'odp',
  'rtf',
  'html',
  'htm',
  'xhtml',
  'epub',
  'xml',
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'text',
  'json',
] as const;

export function isSupportedFile(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(ext);
}
