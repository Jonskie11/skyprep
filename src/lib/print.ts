import { Capacitor } from '@capacitor/core';
import { Printer } from '@capgo/capacitor-printer';

const PRINT_STYLES = `
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px; color: #142f43; font: 12pt/1.55 Georgia, "Times New Roman", serif; background: #fff; }
  h1 { margin: 0 0 6px; font-size: 22pt; line-height: 1.15; }
  h2 { margin: 18px 0 6px; font-size: 15pt; }
  p { margin: 0 0 8px; }
  .meta { color: #5b7182; font-size: 10pt; }
  .source { margin: 0 0 26px; }
  .page { margin: 0 0 18px; }
  .page-label { margin: 0 0 6px; color: #0284c7; font: 700 9pt/1.2 system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
  pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
  .page-break { break-after: page; page-break-after: always; }
  .question { margin: 0 0 20px; padding: 0 0 14px; border-bottom: 1px solid #dbe7ef; break-inside: avoid; page-break-inside: avoid; }
  .question:last-child { border-bottom: 0; }
  .q-stem { font-weight: 700; margin: 0 0 8px; }
  .q-choices { margin: 0 0 8px; padding: 0; list-style: none; }
  .q-choices li { margin: 0 0 3px; padding-left: 22px; position: relative; }
  .q-choices .letter { position: absolute; left: 0; font-weight: 700; color: #5b7182; }
  .q-choices .correct { color: #0b7a5c; font-weight: 700; }
  .q-answer { margin: 0 0 4px; color: #0b7a5c; font-weight: 700; }
  .q-explanation { margin: 0; color: #334e60; }
  .q-tags { margin-top: 6px; color: #6b8393; font: 9pt/1.4 system-ui, sans-serif; }
  .print-head { margin-bottom: 20px; padding-bottom: 12px; border-bottom: 2px solid #bae6fd; }
  .print-head .brand { color: #0284c7; font: 800 10pt/1.2 system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; }
  .print-head .when { color: #6b8393; font: 9pt/1.4 system-ui, sans-serif; }
  @media print {
    body { padding: 0; }
    .page-break { break-after: page; page-break-after: always; }
  }
`;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function printDocumentHtml(title: string, body: string): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${PRINT_STYLES}</style>
</head>
<body>
<div class="print-head">
  <div class="brand">SkyPrep</div>
  <h1>${escapeHtml(title)}</h1>
  <div class="when">${escapeHtml(new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }))}</div>
</div>
${body}
</body>
</html>`;
}


export function parsePageRange(value: string, total: number): number[] {
  if (!value.trim()) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set<number>();
  for (const part of value.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const range = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const start = Math.max(1, Number(range[1]));
      const end = Math.min(total, Number(range[2]));
      for (let page = start; page <= end; page += 1) pages.add(page);
      continue;
    }
    if (/^\d+$/.test(token)) {
      const page = Number(token);
      if (page >= 1 && page <= total) pages.add(page);
    }
  }
  return [...pages].sort((a, b) => a - b);
}

export async function printHtml(name: string, html: string): Promise<void> {
  try {
    await Printer.printHtml({ name, html });
    return;
  } catch {
    // Fall back to a local print frame when the native sheet is unavailable.
  }
  if (typeof document === 'undefined') return;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) {
    frame.remove();
    window.print();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    window.setTimeout(() => frame.remove(), 1500);
  };
}

export async function printReport(name = 'SkyPrep progress report'): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Printer.printWebView({ name });
      return;
    } catch {
      // Fall back to the browser print dialog if the native print sheet is unavailable.
    }
  }
  window.print();
}
