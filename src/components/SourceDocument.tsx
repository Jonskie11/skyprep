import { useEffect, useRef, useState } from 'react';
import { FileWarning, LoaderCircle } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { SourceDoc } from '../types';
import { loadSourceFile, saveSourceFile } from '../lib/sourceFiles';
import { fetchMaterialBlob } from '../lib/studySync';

const ALLOWED_TAGS = new Set([
  'A', 'B', 'BLOCKQUOTE', 'BR', 'CAPTION', 'CODE', 'COL', 'COLGROUP', 'DD', 'DEL', 'DIV',
  'DL', 'DT', 'EM', 'FIGCAPTION', 'FIGURE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR',
  'I', 'IMG', 'LI', 'MARK', 'OL', 'P', 'PRE', 'S', 'SECTION', 'SMALL', 'SPAN', 'STRONG',
  'SUB', 'SUP', 'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR', 'U', 'UL',
]);

const ALLOWED_ATTRS = new Set(['alt', 'colspan', 'href', 'rowspan', 'src', 'start', 'title']);

export function sanitizeDocumentHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, iframe, object, embed, link, meta, form, input, button, textarea, select').forEach((node) => node.remove());
  for (const element of [...doc.body.querySelectorAll('*')]) {
    if (!ALLOWED_TAGS.has(element.tagName)) {
      element.replaceWith(...element.childNodes);
      continue;
    }
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value;
      if (!ALLOWED_ATTRS.has(name)) {
        element.removeAttribute(attribute.name);
        continue;
      }
      if (name === 'href' && !/^(https?:|mailto:|#)/i.test(value)) element.removeAttribute(attribute.name);
      if (name === 'src' && !/^data:image\//i.test(value)) element.removeAttribute(attribute.name);
    }
    if (element.tagName === 'A') {
      element.setAttribute('target', '_blank');
      element.setAttribute('rel', 'noreferrer noopener');
    }
  }
  return doc.body.innerHTML;
}

function SourceFallback({ source, note }: { source: SourceDoc; note?: string }) {
  const pages = source.pages?.length ? source.pages : null;
  return (
    <div className="source-document">
      {note && (
        <div className="source-document-note">
          <FileWarning size={15} />
          <span>{note}</span>
        </div>
      )}
      {pages ? (
        pages.map((page, index) => (
          <section className="source-page" key={index}>
            <div className="source-page-label">Page {index + 1} of {pages.length}</div>
            <pre className="source-pre">{page || ' '}</pre>
          </section>
        ))
      ) : (
        <pre className="source-pre">{source.text || 'This source has no readable text.'}</pre>
      )}
    </div>
  );
}

function SourceLoading({ label }: { label: string }) {
  return (
    <div className="source-loading">
      <LoaderCircle size={18} className="spin" />
      <span>{label}</span>
    </div>
  );
}

function TextDocument({ blob }: { blob: Blob }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void blob.text().then((value) => {
      if (!cancelled) setText(value.replace(/\r\n?/g, '\n'));
    });
    return () => {
      cancelled = true;
    };
  }, [blob]);
  if (text === null) return <SourceLoading label="Opening the original file…" />;
  return <pre className="source-pre">{text}</pre>;
}

function HtmlDocument({ blob }: { blob: Blob }) {
  const [html, setHtml] = useState<string | null>(null);
  const [height, setHeight] = useState(520);
  useEffect(() => {
    let cancelled = false;
    void blob.text().then((value) => {
      if (!cancelled) setHtml(value);
    });
    return () => {
      cancelled = true;
    };
  }, [blob]);
  if (html === null) return <SourceLoading label="Opening the original file…" />;
  return (
    <iframe
      className="source-html-frame"
      sandbox="allow-same-origin"
      srcDoc={html}
      title="Original HTML source"
      style={{ height }}
      onLoad={(event) => {
        const doc = event.currentTarget.contentDocument;
        if (doc) setHeight(Math.max(360, doc.documentElement.scrollHeight + 8));
      }}
    />
  );
}

function DocxDocument({ blob, source }: { blob: Blob; source: SourceDoc }) {
  const host = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const element = host.current;
    if (element) element.replaceChildren();
    void (async () => {
      try {
        const { renderAsync } = await import('docx-preview');
        if (!element) return;
        await renderAsync(blob, element, undefined, {
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          useBase64URL: true,
          className: 'docx',
        });
      } catch {
        try {
          const mammoth = await import('mammoth');
          const result = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
          if (!cancelled) setFallback(sanitizeDocumentHtml(result.value));
        } catch {
          if (!cancelled) setError('The original Word file could not be displayed.');
        }
      }
    })();
    return () => {
      cancelled = true;
      element?.replaceChildren();
    };
  }, [blob]);

  if (error) return <SourceFallback source={source} note={error} />;
  return (
    <div className="source-docx-wrap">
      <div ref={host} className="source-docx" />
      {fallback && <div className="source-docx-fallback" dangerouslySetInnerHTML={{ __html: fallback }} />}
    </div>
  );
}

function PptxDocument({ blob, source }: { blob: Blob; source: SourceDoc }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let previewer: { preview: (file: ArrayBuffer) => Promise<unknown>; destroy?: () => void } | null = null;
    const element = host.current;
    if (element) element.replaceChildren();
    void (async () => {
      try {
        const { init } = await import('pptx-preview');
        if (!element) return;
        const width = Math.min(element.clientWidth || 760, 960);
        previewer = init(element, { width, height: Math.round(width * 0.5625), mode: 'list' });
        await previewer.preview(await blob.arrayBuffer());
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setError('The original slide deck could not be displayed.');
      }
    })();
    return () => {
      cancelled = true;
      previewer?.destroy?.();
      element?.replaceChildren();
    };
  }, [blob]);

  if (error) return <SourceFallback source={source} note={error} />;
  return (
    <div className="source-pptx-wrap">
      <div ref={host} className="source-pptx" />
      {!ready && <SourceLoading label="Opening the original slide deck…" />}
    </div>
  );
}

function SheetDocument({ blob, source }: { blob: Blob; source: SourceDoc }) {
  const [sheets, setSheets] = useState<{ name: string; html: string }[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const XLSX = await import('xlsx');
        const workbook = XLSX.read(await blob.arrayBuffer(), { type: 'array' });
        const rendered = workbook.SheetNames.map((name) => {
          const sheet = workbook.Sheets[name];
          return {
            name,
            html: sanitizeDocumentHtml(sheet ? XLSX.utils.sheet_to_html(sheet) : ''),
          };
        });
        if (!cancelled) setSheets(rendered);
      } catch {
        if (!cancelled) setError('The original spreadsheet could not be displayed.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob]);

  if (error) return <SourceFallback source={source} note={error} />;
  if (!sheets) return <SourceLoading label="Opening the original spreadsheet…" />;
  return (
    <div className="source-sheets">
      {sheets.map((sheet) => (
        <section className="source-sheet" key={sheet.name}>
          <div className="source-sheet-label">{sheet.name}</div>
          <div className="source-sheet-table" dangerouslySetInnerHTML={{ __html: sheet.html }} />
        </section>
      ))}
    </div>
  );
}

function PdfDocument({ blob, source }: { blob: Blob; source: SourceDoc }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let doc: PDFDocumentProxy | null = null;
    const element = host.current;
    if (element) element.replaceChildren();
    void (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        doc = await pdfjs.getDocument({
          data: new Uint8Array(await blob.arrayBuffer()),
          isEvalSupported: false,
          useSystemFonts: true,
          disableFontFace: true,
        }).promise;
        if (cancelled || !element) return;
        const width = Math.min(element.clientWidth || 760, 900);
        for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
          const page = await doc.getPage(pageNumber);
          const base = page.getViewport({ scale: 1 });
          const ratio = Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = 'source-pdf-canvas';
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Canvas unavailable');
          await page.render({ canvasContext: context, viewport }).promise;
          if (cancelled) return;
          const section = document.createElement('section');
          section.className = 'source-page source-pdf-page';
          const label = document.createElement('div');
          label.className = 'source-page-label';
          label.textContent = `Page ${pageNumber} of ${doc.numPages}`;
          section.append(label, canvas);
          element.append(section);
        }
      } catch {
        if (!cancelled) setError('The original PDF could not be displayed.');
      }
    })();
    return () => {
      cancelled = true;
      void doc?.destroy().catch(() => undefined);
      element?.replaceChildren();
    };
  }, [blob]);

  if (error) return <SourceFallback source={source} note={error} />;
  return <div ref={host} className="source-pdf" />;
}

export function SourceDocument({ source }: { source: SourceDoc }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setBlob(null);
    void (async () => {
      let stored = await loadSourceFile(source.id);
      if (!stored && source.materialId) {
        stored = await fetchMaterialBlob(source.materialId).catch(() => null);
        if (stored) await saveSourceFile(source.id, stored);
      }
      if (!cancelled) {
        setBlob(stored);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source.id, source.materialId]);

  if (loading) return <SourceLoading label="Opening the original file…" />;
  if (!blob) {
    return (
      <SourceFallback
        source={source}
        note="The original file is not stored on this device, so the extracted text is shown instead. Upload the file again to see its exact layout."
      />
    );
  }

  const fileName = source.fileName?.toLowerCase() ?? '';
  if (source.kind === 'pdf') return <PdfDocument blob={blob} source={source} />;
  if (source.kind === 'docx') return <DocxDocument blob={blob} source={source} />;
  if (source.kind === 'slides') return <PptxDocument blob={blob} source={source} />;
  if (source.kind === 'sheet') return <SheetDocument blob={blob} source={source} />;
  if (source.kind === 'rich' && /\.(html?|xhtml)$/.test(fileName)) return <HtmlDocument blob={blob} />;
  if (source.kind === 'text' || source.kind === 'notes' || source.kind === 'imported') {
    return <TextDocument blob={blob} />;
  }
  return <SourceFallback source={source} />;
}
