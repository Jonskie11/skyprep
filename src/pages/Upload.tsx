import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  FileText,
  Info,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../store/store';
import { generateQuestions } from '../lib/generator';
import { generateQuestionsWithAi, isAiConfigured, type AiConfig } from '../lib/ai';
import { MAX_FILE_MB, SUPPORTED_EXTENSIONS, isSupportedFile, parseFile, type ParsedQuestionInput } from '../lib/files';
import { wordCount } from '../lib/text';
import { loadSession } from '../lib/skychat';
import { saveSourceFile } from '../lib/sourceFiles';
import { uploadMaterial } from '../lib/studySync';
import { plural, randomizeChoices, tidyNotes, uid } from '../lib/utils';
import type { GeneratedQuestion, Question, SourceDoc, SourceKind } from '../types';
import { EmptyState, SectionHead, useToast } from '../components/ui';

const MAX_QUESTIONS = [10, 20, 30, 40, 50];

function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface BatchFile {
  key: string;
  file: File;
  title: string;
  text: string;
  pages?: string[];
  kind: SourceKind;
  warning?: string;
  imported: boolean;
  generated: GeneratedQuestion[];
  removed: Set<number>;
  status: 'ready' | 'error';
  error?: string;
}

function importedToGenerated(questions: ParsedQuestionInput[]): GeneratedQuestion[] {
  return questions.map((q) => {
    const randomized = randomizeChoices(q.choices, q.answer);
    return {
      type: 'imported' as const,
      stem: q.stem,
      choices: randomized.choices,
      answer: randomized.answer,
      explanation: q.explanation ?? 'Imported from your question bank.',
      excerpt: '',
      difficulty: q.difficulty ?? 'medium',
      tags: q.tags ?? [],
      author: q.author,
    };
  });
}

function isReviewerQuestion(q: GeneratedQuestion | undefined): boolean {
  return !!q?.tags.includes('reviewer');
}

function QuestionReviewList({
  generated,
  removed,
  onToggle,
}: {
  generated: GeneratedQuestion[];
  removed: Set<number>;
  onToggle: (index: number) => void;
}) {
  return (
    <div className="gen-list">
      {generated.map((q, i) => {
        const isRemoved = removed.has(i);
        return (
          <div className="gen-item" key={i} style={{ opacity: isRemoved ? 0.45 : 1 }}>
            <div className="row between gap-8" style={{ alignItems: 'flex-start' }}>
              <div className="gen-stem flex-1">
                {i + 1}. {q.stem}
              </div>
              <div className="row gap-6" style={{ flex: 'none' }}>
                <span className="badge neutral">{q.type}</span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onToggle(i)}
                  aria-label={isRemoved ? 'Keep question' : 'Remove question'}
                >
                  {isRemoved ? <Check size={15} /> : <Trash2 size={15} />}
                </button>
              </div>
            </div>
            <div className="stack" style={{ gap: 2, marginTop: 6 }}>
              {q.choices.map((choice, j) => (
                <div key={j} className={`gen-choice ${j === q.answer ? 'correct' : ''}`}>
                  {String.fromCharCode(65 + j)}. {choice}
                  {j === q.answer ? ' ✓' : ''}
                </div>
              ))}
            </div>
            <div className="gen-choice" style={{ fontStyle: 'italic', marginTop: 6 }}>
              {q.explanation}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Upload() {
  const { state, dispatch } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const existingId = params.get('source');
  const existing = state.sources.find((s) => s.id === existingId);
  const activeSubjects = state.subjects.filter((subject) => subject.active);
  const fileInput = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'file' | 'paste'>('file');
  const [batch, setBatch] = useState<BatchFile[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [pages, setPages] = useState<string[] | undefined>();
  const [kind, setKind] = useState<SourceKind>('notes');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [subjectId, setSubjectId] = useState(() => {
    const param = params.get('subject');
    return param && activeSubjects.some((s) => s.id === param) ? param : activeSubjects[0]?.id ?? '';
  });
  const [maxQuestions, setMaxQuestions] = useState(25);
  const [generated, setGenerated] = useState<GeneratedQuestion[] | null>(null);
  const [imported, setImported] = useState(false);
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setText(existing.text);
    setPages(existing.pages);
    setKind(existing.kind);
    setTitle(existing.title);
    setAuthor(existing.author ?? '');
    setSubjectId(existing.subjectId);
    setTab('paste');
  }, [existing]);

  const visible = useMemo(
    () => (generated ?? []).filter((_, i) => !removed.has(i)),
    [generated, removed]
  );
  const subject = state.subjects.find((s) => s.id === subjectId);
  const subjectChoices =
    existing && !activeSubjects.some((s) => s.id === existing.subjectId)
      ? [...activeSubjects, ...state.subjects.filter((s) => s.id === existing.subjectId)]
      : activeSubjects;
  const batchReady = batch.filter((item) => item.status === 'ready');
  const batchKeptCount = batchReady.reduce(
    (sum, item) => sum + item.generated.filter((_, i) => !item.removed.has(i)).length,
    0
  );
  const batchRemovedCount = batchReady.reduce((sum, item) => sum + item.removed.size, 0);
  const batchGeneratedCount = batchReady.filter((item) => item.generated.length > 0).length;
  const corpus = useMemo(
    () =>
      state.sources
        .filter((s) => s.subjectId === subjectId && s.id !== existing?.id)
        .map((s) => s.text)
        .join('\n\n'),
    [state.sources, subjectId, existing?.id]
  );
  const aiReady =
    state.settings.useAiForQuestions &&
    isAiConfigured({
      provider: state.settings.aiProvider,
      apiKey: state.settings.aiApiKey,
      baseUrl: state.settings.aiBaseUrl,
    });

  const resetGenerated = () => {
    setGenerated(null);
    setImported(false);
    setRemoved(new Set());
  };

  const makeQuestions = async (input: {
    text: string;
    title: string;
    pages?: string[];
    sourceId: string;
  }): Promise<{ questions: GeneratedQuestion[]; ai: boolean; warning?: string }> => {
    const aiConfig: AiConfig = {
      provider: state.settings.aiProvider,
      apiKey: state.settings.aiApiKey,
      model: state.settings.aiModel,
      baseUrl: state.settings.aiBaseUrl,
    };
    const useAi = state.settings.useAiForQuestions && isAiConfigured(aiConfig);
    if (useAi) {
      try {
        const questions = await generateQuestionsWithAi({
          config: aiConfig,
          text: input.text,
          title: input.title,
          subject: state.subjects.find((subject) => subject.id === subjectId)?.name ?? 'Board exam',
          maxQuestions,
        });
        if (!questions.length) {
          throw new Error('The AI did not return any complete questions. Try again, or add more explanatory text.');
        }
        dispatch({ type: 'settings', patch: { aiConnected: true } });
        return { questions, ai: true };
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'The AI could not write questions.';
        throw new Error(`AI question generation failed for “${input.title}”: ${detail}`);
      }
    }
    return {
      questions: generateQuestions({
        text: input.text,
        corpus,
        source: { id: input.sourceId, title: input.title, author: author.trim() || undefined, pages: input.pages },
        maxQuestions,
        seed: Date.now() % 2_147_483_647,
      }),
      ai: false,
    };
  };

  const handleFile = async (selected: File) => {
    setError('');
    if (!isSupportedFile(selected)) {
      setError('Use a PDF, Word, PowerPoint, Excel, OpenDocument, RTF, HTML, text, or JSON file.');
      return;
    }
    setBusy('Reading your file…');
    try {
      const result = await parseFile(selected);
      setFile(selected);
      setText(result.text);
      setPages(result.pages);
      setKind(result.kind);
      setTitle(result.title);
      setTab('file');
      resetGenerated();
      if (result.warning) toast({ title: 'Heads up', message: result.warning, tone: 'bad' });
      if (result.questions && !aiReady) {
        setGenerated(importedToGenerated(result.questions));
        setImported(true);
        toast({
          title: `${result.questions.length} questions imported`,
          message: 'Review them, then save to your bank.',
          tone: 'good',
        });
      } else if (result.questions) {
        toast({
          title: 'Ready for AI',
          message: 'This file already has questions. The AI will use them as clues and write a fresh set when you press Generate.',
          tone: 'good',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That file could not be read.');
    } finally {
      setBusy('');
    }
  };

  const handleFiles = async (selectedFiles: File[]) => {
    if (!selectedFiles.length) return;
    if (selectedFiles.length === 1 && batch.length === 0) {
      await handleFile(selectedFiles[0]);
      return;
    }

    setError('');
    setBusy(`Reading ${selectedFiles.length} ${selectedFiles.length === 1 ? 'file' : 'files'}…`);
    const items: BatchFile[] = [];
    for (const selected of selectedFiles) {
      const key = uid('file');
      if (!isSupportedFile(selected)) {
        items.push({
          key,
          file: selected,
          title: selected.name.replace(/\.[^.]+$/, ''),
          text: '',
          kind: 'text',
          imported: false,
          generated: [],
          removed: new Set(),
          status: 'error',
          error: 'Use a PDF, Word, PowerPoint, Excel, OpenDocument, RTF, HTML, text, or JSON file.',
        });
        continue;
      }
      try {
        const result = await parseFile(selected);
        items.push({
          key,
          file: selected,
          title: result.title,
          text: result.text,
          pages: result.pages,
          kind: result.kind,
          warning: result.warning,
          imported: !!result.questions && !aiReady,
          generated: result.questions && !aiReady ? importedToGenerated(result.questions) : [],
          removed: new Set(),
          status: 'ready',
        });
      } catch (err) {
        items.push({
          key,
          file: selected,
          title: selected.name.replace(/\.[^.]+$/, ''),
          text: '',
          kind: 'text',
          imported: false,
          generated: [],
          removed: new Set(),
          status: 'error',
          error: err instanceof Error ? err.message : 'That file could not be read.',
        });
      }
    }

    setBatch((prev) => [...prev, ...items]);
    setFile(null);
    setText('');
    setPages(undefined);
    setTitle('');
    resetGenerated();
    setBusy('');

    const failed = items.filter((item) => item.status === 'error');
    const warned = items.filter((item) => item.warning);
    const importedCount = items.reduce((sum, item) => sum + item.generated.length, 0);
    if (failed.length) {
      toast({
        title: `${failed.length} ${failed.length === 1 ? 'file was' : 'files were'} skipped`,
        message: failed.map((item) => `${item.file.name}: ${item.error}`).join(' '),
        tone: 'bad',
      });
    }
    if (warned.length) {
      toast({
        title: 'Some files need a look',
        message: warned.map((item) => `${item.file.name}: ${item.warning}`).join(' '),
        tone: 'bad',
      });
    }
    if (importedCount) {
      toast({
        title: `${importedCount} questions imported`,
        message: 'Review them, then save the sources to your bank.',
        tone: 'good',
      });
    }
  };

  const removeBatchFile = (key: string) => {
    setBatch((prev) => prev.filter((item) => item.key !== key));
  };

  const updateBatchTitle = (key: string, value: string) => {
    setBatch((prev) => prev.map((item) => (item.key === key ? { ...item, title: value } : item)));
  };

  const updateBatchText = (key: string, value: string) => {
    setBatch((prev) =>
      prev.map((item) =>
        item.key === key
          ? { ...item, text: value, generated: [], removed: new Set<number>(), status: value.trim() ? 'ready' : item.status }
          : item
      )
    );
  };

  const tidyBatchText = (key: string) => {
    setBatch((prev) =>
      prev.map((item) =>
        item.key === key
          ? { ...item, text: tidyNotes(item.text), generated: [], removed: new Set<number>() }
          : item
      )
    );
  };

  const moveBatchFile = (key: string, delta: number) => {
    setBatch((prev) => {
      const from = prev.findIndex((item) => item.key === key);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  };

  const toggleBatchRemoved = (key: string, index: number) => {
    setBatch((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        const next = new Set(item.removed);
        if (next.has(index)) next.delete(index);
        else next.add(index);
        return { ...item, removed: next };
      })
    );
  };

  const generateBatch = async () => {
    setError('');
    if (!subjectId) {
      setError('Choose a subject first.');
      return;
    }
    const ready = batch.filter((item) => item.status === 'ready' && item.text.trim().length >= 40);
    if (!ready.length) {
      setError('Add at least one readable file with a few paragraphs of text.');
      return;
    }
    setBusy(`Reading ${ready.length} ${ready.length === 1 ? 'file' : 'files'}…`);
    let total = 0;
    let copied = 0;
    let aiCount = 0;
    let aiWarning = '';
    for (const item of ready) {
      try {
        setBusy(`Reading ${item.file.name}…`);
        const made = await makeQuestions({
          text: item.text,
          title: item.title.trim() || item.file.name,
          pages: item.pages,
          sourceId: uid('preview'),
        });
        const result = made.questions;
        total += result.length;
        if (made.ai) aiCount += result.length;
        if (made.warning) aiWarning = made.warning;
        const reviewer = isReviewerQuestion(result[0]);
        if (reviewer) copied += result.length;
        setBatch((prev) =>
          prev.map((entry) =>
            entry.key === item.key ? { ...entry, generated: result, imported: reviewer, removed: new Set() } : entry
          )
        );
      } catch (err) {
        setBatch((prev) =>
          prev.map((entry) =>
            entry.key === item.key
              ? { ...entry, status: 'error', error: err instanceof Error ? err.message : 'Generation failed.' }
              : entry
          )
        );
      }
    }
    setBusy('');
    if (total) {
      const onlyCopied = copied === total;
      toast({
        title: onlyCopied ? `${copied} reviewer questions copied` : `${total} questions ready`,
        message: onlyCopied
          ? 'Kept exactly as written in your reviewer. Review them below.'
          : copied
            ? `${copied} reviewer questions copied; ${total - copied} new questions written from your reading material.`
            : aiCount
              ? `${aiCount} written after AI analyzed your ${ready.length === 1 ? 'file' : 'files'}${aiWarning ? ` · local fallback used: ${aiWarning}` : ''}. Review them below.`
              : `Across ${ready.length} ${ready.length === 1 ? 'file' : 'files'}. Review them below.`,
        tone: aiWarning ? 'bad' : 'good',
      });
    } else {
      setError('I could not find questions or enough explanatory text in those files.');
    }
  };

  const syncSourceFile = (sourceId: string, file: File | null, title: string, sourceText: string) => {
    if (!navigator.onLine || !loadSession()?.token) return;
    const upload = file ?? (sourceText.trim() ? new File([sourceText], `${title || 'source'}.txt`, { type: 'text/plain' }) : null);
    if (!upload) return;
    void uploadMaterial(upload, sourceId)
      .then((material) => dispatch({ type: 'source/update', id: sourceId, patch: { materialId: material.id } }))
      .catch(() => undefined);
  };

  const saveBatch = async (withQuestions: boolean) => {
    if (!subjectId) {
      setError('Choose a subject first.');
      return;
    }
    const ready = batch.filter((item) => item.status === 'ready');
    if (!ready.length) {
      setError('There are no readable files to save.');
      return;
    }
    if (ready.some((item) => !item.title.trim())) {
      setError('Give every file a title.');
      return;
    }
    const now = new Date().toISOString();
    let savedQuestions = 0;
    for (const item of ready) {
      const sourceId = uid('src');
      const questions: Question[] = withQuestions
        ? item.generated
            .filter((_, i) => !item.removed.has(i))
            .map((q) => ({
              id: uid('q'),
              subjectId,
              sourceId,
              author: q.author ?? (author.trim() || undefined),
              topic: q.tags[0],
              type: q.type,
              stem: q.stem,
              choices: q.choices,
              answer: q.answer,
              explanation: q.explanation,
              excerpt: q.excerpt,
              page: q.page,
              difficulty: q.difficulty,
              tags: q.tags,
              createdAt: now,
              origin: q.type === 'imported' || q.tags.includes('reviewer') ? 'imported' : 'generated',
            }))
        : [];
      const source: SourceDoc = {
        id: sourceId,
        subjectId,
        title: item.title.trim(),
        author: author.trim() || undefined,
        kind: item.kind,
        fileName: item.file.name,
        text: item.text,
        pages: item.pages,
        wordCount: wordCount(item.text),
        createdAt: now,
        generatedCount: questions.length,
      };
      dispatch({ type: 'source/add', source, questions });
      await saveSourceFile(sourceId, item.file);
      syncSourceFile(sourceId, item.file, source.title, item.text);
      savedQuestions += questions.length;
    }
    toast({
      title: `${ready.length} ${ready.length === 1 ? 'source' : 'sources'} saved`,
      message: withQuestions
        ? `${savedQuestions} questions ready to practice.`
        : 'Your files are in the library.',
      tone: 'good',
    });
    navigate('/library');
  };

  const generate = async () => {
    setError('');
    if (!subjectId) {
      setError('Choose a subject first.');
      return;
    }
    if (text.trim().length < 40) {
      setError('Add a little more text so there is something to read.');
      return;
    }
    setBusy('Reading your material and writing questions…');
    try {
      await new Promise((resolve) => setTimeout(resolve, 60));
      const made = await makeQuestions({
        text,
        title: title.trim() || 'Untitled source',
        pages,
        sourceId: existing?.id ?? uid('preview'),
      });
      const result = made.questions;
      setGenerated(result);
      const reviewer = isReviewerQuestion(result[0]);
      setImported(reviewer);
      setRemoved(new Set());
      if (!result.length) {
        setError('I could not find questions or enough explanatory text in this file.');
      } else {
        toast({
          title: reviewer
            ? `${result.length} reviewer questions copied`
            : `${result.length} questions ${made.ai ? 'written by AI' : 'generated'}`,
          message: reviewer
            ? 'Kept exactly as written in your reviewer. Review them below before saving.'
            : made.ai
              ? 'The AI extracted the key ideas from your file, analyzed them, and wrote fresh questions. Review them below.'
              : made.warning
                ? `${made.warning} Local generation was used instead. Review the questions below.`
                : 'Review them below before saving.',
          tone: made.warning ? 'bad' : 'good',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Question generation failed.');
    } finally {
      setBusy('');
    }
  };

  const save = async (withQuestions: boolean) => {
    if (!subjectId) {
      setError('Choose a subject first.');
      return;
    }
    if (!title.trim()) {
      setError('Give this source a title.');
      return;
    }
    const sourceId = existing?.id ?? uid('src');
    const now = new Date().toISOString();
    const questions: Question[] = withQuestions
      ? visible.map((q) => ({
          id: uid('q'),
          subjectId,
          sourceId,
          author: q.author ?? (author.trim() || undefined),
          topic: q.tags[0],
          type: q.type,
          stem: q.stem,
          choices: q.choices,
          answer: q.answer,
          explanation: q.explanation,
          excerpt: q.excerpt,
          page: q.page,
          difficulty: q.difficulty,
          tags: q.tags,
          createdAt: now,
          origin: q.type === 'imported' || q.tags.includes('reviewer') ? 'imported' : 'generated',
        }))
      : [];

    if (existing) {
      if (questions.length) dispatch({ type: 'questions/add', questions });
      dispatch({
        type: 'source/update',
        id: existing.id,
        patch: {
          title: title.trim(),
          author: author.trim() || undefined,
          text,
          pages,
          kind,
          wordCount: wordCount(text),
          generatedCount: existing.generatedCount + questions.length,
        },
      });
      if (file) await saveSourceFile(existing.id, file);
      if (!existing.materialId) syncSourceFile(existing.id, file, title.trim(), text);
      toast({
        title: questions.length ? `${plural(questions.length, 'question')} added` : 'Source updated',
        message: existing.title,
        tone: 'good',
      });
      navigate(`/library/${existing.id}`);
      return;
    }

    const source: SourceDoc = {
      id: sourceId,
      subjectId,
      title: title.trim(),
      author: author.trim() || undefined,
      kind,
      fileName: file?.name,
      text,
      pages,
      wordCount: wordCount(text),
      createdAt: now,
      generatedCount: questions.length,
    };
    dispatch({ type: 'source/add', source, questions });
    await saveSourceFile(
      sourceId,
      file ?? new File([text], `${source.title || 'source'}.txt`, { type: 'text/plain' })
    );
    syncSourceFile(sourceId, file, source.title, text);
    toast({
      title: 'Saved to your library',
      message: `${plural(questions.length, 'question')} ready to practice.`,
      tone: 'good',
    });
    navigate(`/library/${sourceId}`);
  };

  if (state.subjects.length === 0) {
    return (
      <div className="page">
        <div className="card card-pad">
          <EmptyState
            title="Add a subject first"
            text="Every source lives inside a subject. Create one, then come back to upload your notes."
            action={
              <Link to="/subjects" className="btn btn-primary">
                Go to subjects
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">Upload &amp; generate</div>
          <h1 className="page-title">{existing ? 'Add questions to a source' : 'Turn your notes into questions'}</h1>
          <p className="page-sub">
            {existing
              ? `Generate another set from “${existing.title}”. Nothing leaves your device — everything is processed right here in the browser.`
              : 'Drop in one or more reviewers — PDF, Word, PowerPoint, Excel, OpenDocument, RTF, HTML, or text. SkyPrep reads them locally, writes multiple-choice questions, and links every answer back to its source passage. Each file becomes its own source.'}
          </p>
        </div>
        <div className="page-actions">
          <Link to="/library" className="btn btn-ghost">
            <BookOpen /> Library
          </Link>
        </div>
      </div>

      {existing && (
        <div className="banner good">
          <Info size={17} /> You are adding to an existing source. Its text is preloaded below.
        </div>
      )}

      <div className="grid upload-grid" style={{ alignItems: 'start' }}>
        <div className="stack stack-4">
          <div className="card card-pad stack stack-4">
            <SectionHead title="1 · Add your material" />
            {!existing && (
              <div className="segmented">
                <button type="button" className={tab === 'file' ? 'active' : ''} onClick={() => setTab('file')}>
                  <UploadCloud size={13} style={{ display: 'inline', marginRight: 4 }} /> Upload file
                </button>
                <button
                  type="button"
                  className={tab === 'paste' ? 'active' : ''}
                  onClick={() => {
                    setTab('paste');
                    setBatch([]);
                  }}
                >
                  <FileText size={13} style={{ display: 'inline', marginRight: 4 }} /> Paste text
                </button>
              </div>
            )}

            {tab === 'file' && !existing ? (
              <>
                <div
                  className={`dropzone ${drag ? 'drag' : ''}`.trim()}
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInput.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') fileInput.current?.click();
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    const dropped = Array.from(e.dataTransfer.files ?? []);
                    if (dropped.length) void handleFiles(dropped);
                  }}
                >
                  <div className="dropzone-icon">
                    {busy ? <Loader2 size={26} className="spin" style={{ animation: 'spin 1s linear infinite' }} /> : <UploadCloud size={26} />}
                  </div>
                  <div className="dropzone-title">{busy || 'Drop files here, or click to browse'}</div>
                  <div className="dropzone-sub">
                    PDF, DOCX, DOC, PPTX, PPT, XLSX, XLS, ODS, ODT, ODP, RTF, HTML, EPUB, XML, TXT, MD, CSV, or JSON · up to {MAX_FILE_MB} MB each
                    <br />
                    Select as many as you need. Each file becomes its own source.
                    <br />
                    Files are read in your browser. Legacy .doc/.ppt files use a basic text extractor; scanned images may not extract text.
                  </div>
                  <input
                    ref={fileInput}
                    type="file"
                    accept={SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`).join(",")}
                    multiple
                    hidden
                    onChange={(e) => {
                      const selected = Array.from(e.target.files ?? []);
                      if (selected.length) void handleFiles(selected);
                      e.target.value = '';
                    }}
                  />
                </div>
                {batch.length > 0 ? (
                  <div className="stack stack-2">
                    <div className="row between gap-8">
                      <span className="small muted">
                        {batch.length} {batch.length === 1 ? 'file' : 'files'} selected
                      </span>
                      <button
                        type="button"
                        className="btn-link tiny"
                        onClick={() => setBatch([])}
                      >
                        Clear all
                      </button>
                    </div>
                    {batch.map((item) => (
                      <div className="file-chip" key={item.key}>
                        <FileText size={18} style={{ color: 'var(--accent)' }} />
                        <div className="flex-1">
                          <div className="name truncate">{item.file.name}</div>
                          <div className="size">
                            {sizeLabel(item.file.size)}
                            {item.status === 'ready'
                              ? ` · ${wordCount(item.text).toLocaleString()} words extracted`
                              : ' · could not be read'}
                          </div>
                          {item.error && <div className="size" style={{ color: '#b91c1c' }}>{item.error}</div>}
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => removeBatchFile(item.key)}
                          aria-label={`Remove ${item.file.name}`}
                        >
                          <X />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : file && (
                  <div className="file-chip">
                    <FileText size={18} style={{ color: 'var(--accent)' }} />
                    <div className="flex-1">
                      <div className="name truncate">{file.name}</div>
                      <div className="size">
                        {sizeLabel(file.size)} · {wordCount(text).toLocaleString()} words extracted
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => {
                        setFile(null);
                        setText('');
                        setPages(undefined);
                        setTitle('');
                        resetGenerated();
                      }}
                      aria-label="Remove file"
                    >
                      <X />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="field">
                <label className="label" htmlFor="paste-text">Paste your notes or reviewer</label>
                <textarea
                  id="paste-text"
                  className="textarea"
                  style={{ minHeight: 190 }}
                  placeholder="Paste lecture notes, a chapter summary, definitions, or reviewer content here…"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    resetGenerated();
                  }}
                />
                <span className="help">
                  {wordCount(text).toLocaleString()} words. Explanatory sentences work best — definitions,
                  “X is…”, “X refers to…”, and named theories or authors.
                </span>
              </div>
            )}
          </div>

          {batch.length > 0 && (
            <div className="card card-pad stack stack-3">
              <SectionHead
                title="2 · Arrange extracted notes"
                action={<span className="badge">{batchReady.length} readable</span>}
              />
              <div className="banner">
                <Info size={16} />
                <span className="flex-1">
                  These are the notes SkyPrep will use. Fix scrambled line breaks, remove unwanted sections, or
                  reorder files before generating questions.
                </span>
              </div>
              {batch.map((item, itemIndex) => (
                <div className="note-editor" key={item.key}>
                  <div className="row between row-wrap gap-8">
                    <div className="row gap-8" style={{ minWidth: 0 }}>
                      <FileText size={18} style={{ color: 'var(--accent)', flex: 'none' }} />
                      <div style={{ minWidth: 0 }}>
                        <div className="card-title truncate">{item.file.name}</div>
                        <div className="tiny muted">
                          {item.status === 'ready' ? `${wordCount(item.text).toLocaleString()} words` : 'Could not read this file'}
                        </div>
                      </div>
                    </div>
                    <div className="row gap-4" style={{ flex: 'none' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => moveBatchFile(item.key, -1)}
                        disabled={itemIndex === 0}
                        aria-label={`Move ${item.file.name} earlier`}
                        title="Move earlier"
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => moveBatchFile(item.key, 1)}
                        disabled={itemIndex === batch.length - 1}
                        aria-label={`Move ${item.file.name} later`}
                        title="Move later"
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => removeBatchFile(item.key)}
                        aria-label={`Delete ${item.file.name} and its questions`}
                        title="Delete this file and its generated questions"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  {item.status === 'ready' ? (
                    <>
                      <textarea
                        className="textarea"
                        rows={6}
                        value={item.text}
                        onChange={(e) => updateBatchText(item.key, e.target.value)}
                        aria-label={`Extracted notes from ${item.file.name}`}
                      />
                      <div className="row between row-wrap gap-8">
                        <span className="help">Edits here are used for question generation.</span>
                        <button type="button" className="btn-link tiny" onClick={() => tidyBatchText(item.key)}>
                          <Wand2 size={12} /> Tidy line breaks
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="size" style={{ color: '#b91c1c' }}>{item.error}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="card card-pad stack stack-4">
            <SectionHead title={batch.length > 0 ? '3 · Details' : '2 · Details'} />
            {batch.length > 0 ? (
              <>
                <div className="field">
                  <label className="label" htmlFor="up-subject">Subject</label>
                  <select id="up-subject" className="select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                    {subjectChoices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label">Source titles</label>
                  <div className="stack stack-2">
                    {batch.map((item) => (
                      <div key={item.key} className="field" style={{ gap: 4 }}>
                        <input
                          className="input"
                          value={item.title}
                          onChange={(e) => updateBatchTitle(item.key, e.target.value)}
                          aria-label={`Title for ${item.file.name}`}
                          placeholder={item.file.name}
                        />
                        <span className="help truncate">{item.file.name}</span>
                      </div>
                    ))}
                  </div>
                  <span className="help">Each file is saved as its own source.</span>
                </div>
              </>
            ) : (
              <div className="input-row">
                <div className="field">
                  <label className="label" htmlFor="up-title">Source title</label>
                  <input
                    id="up-title"
                    className="input"
                    placeholder="e.g. Chapter 4 — Personality Theories"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="up-subject">Subject</label>
                  <select id="up-subject" className="select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                    {subjectChoices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            <div className="input-row">
              <div className="field">
                <label className="label" htmlFor="up-author">Author / source <span className="muted" style={{ fontWeight: 500 }}>(optional)</span></label>
                <input
                  id="up-author"
                  className="input"
                  placeholder="e.g. Prof. Santos, review center notes"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="up-count">
                  {batch.length > 0 ? 'Questions per file?' : 'How many questions?'}
                </label>
                <select
                  id="up-count"
                  className="select"
                  value={maxQuestions}
                  onChange={(e) => setMaxQuestions(Number(e.target.value))}
                >
                  {MAX_QUESTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="help mt-2">
              {aiReady
                ? 'AI writes every question from the file, including fresh application and scenario items. Sample questions in the file are used only as clues, never copied.'
                : 'AI is off, so existing reviewer questions are copied exactly and reading material is generated locally. Turn on AI in Settings to let AI write every question.'}
            </p>
            {error && (
              <div className="banner warn" style={{ alignItems: 'flex-start' }}>
                <AlertTriangle size={17} />
                <span className="flex-1">{error}</span>
                {tab === 'file' && !existing && batch.length === 0 && (
                  <button
                    type="button"
                    className="btn-link tiny"
                    onClick={() => {
                      setTab('paste');
                      setBatch([]);
                    }}
                  >
                    Paste text instead
                  </button>
                )}
              </div>
            )}
            <div className="row row-wrap gap-8">
              <button
                type="button"
                className="btn btn-primary"
                onClick={batch.length > 0 ? generateBatch : generate}
                disabled={
                  !!busy ||
                  (batch.length > 0
                    ? !batch.some((item) => item.status === 'ready' && item.text.trim())
                    : !text.trim())
                }
              >
                {busy ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Wand2 />}
                {busy
                  ? 'Working…'
                  : batch.length > 0
                    ? batch.some((item) => item.generated.length)
                      ? 'Generate another set'
                      : 'Generate questions'
                    : generated
                      ? 'Generate another set'
                      : 'Generate questions'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => (batch.length > 0 ? saveBatch(false) : save(false))}
                disabled={
                  batch.length > 0
                    ? !batch.some((item) => item.status === 'ready' && item.title.trim())
                    : !title.trim() || !text.trim()
                }
              >
                <Save /> {batch.length > 1 ? 'Save sources only' : 'Save source only'}
              </button>
            </div>
            <div className="row gap-6 tiny muted">
              <Sparkles size={13} /> {aiReady ? 'AI extracts, analyzes, and writes questions from your file. No SkyPrep server in the middle.' : 'Generated locally from your text. No account, no uploads to a server.'}
            </div>
          </div>

          {batch.length > 0 ? (
            batchGeneratedCount > 0 && (
              <div className="card card-pad stack stack-3">
                <SectionHead
                  title={batch.length > 0 ? '4 · Review your questions' : '3 · Review your questions'}
                  action={
                    <div className="row gap-6">
                      <span className="badge">{batchKeptCount} kept</span>
                      {batchRemovedCount > 0 && <span className="badge bad">{batchRemovedCount} removed</span>}
                    </div>
                  }
                />
                <div className="banner">
                  <Info size={16} /> Generated questions are a starting point, not gospel. Remove any that feel off —
                  you can also edit every question later in the bank.
                </div>
                {batchReady
                  .filter((item) => item.generated.length > 0)
                  .map((item) => {
                    const kept = item.generated.filter((_, i) => !item.removed.has(i)).length;
                    return (
                      <div key={item.key} className="stack stack-2">
                        <div className="row between gap-8">
                          <div className="card-title truncate">{item.title.trim() || item.file.name}</div>
                          <div className="row gap-6" style={{ flex: 'none' }}>
                            <span className="badge">{kept} kept</span>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => removeBatchFile(item.key)}
                              aria-label={`Delete ${item.file.name} and its questions`}
                              title="Delete this file and its generated questions"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                        <QuestionReviewList
                          generated={item.generated}
                          removed={item.removed}
                          onToggle={(index) => toggleBatchRemoved(item.key, index)}
                        />
                      </div>
                    );
                  })}
                <div className="row between row-wrap gap-8">
                  <span className="small muted">
                    {plural(batchKeptCount, 'question')} across {plural(batchGeneratedCount, 'source')} will be saved
                    to {subject?.name ?? 'this subject'}.
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => saveBatch(true)}
                    disabled={!batchKeptCount}
                  >
                    <Save /> Save {batchKeptCount ? plural(batchKeptCount, 'question') : ''}
                  </button>
                </div>
              </div>
            )
          ) : generated ? (
            <div className="card card-pad stack stack-3">
              <SectionHead
                title={imported ? 'Imported questions' : '3 · Review your questions'}
                action={
                  <div className="row gap-6">
                    <span className="badge">{visible.length} kept</span>
                    {removed.size > 0 && <span className="badge bad">{removed.size} removed</span>}
                  </div>
                }
              />
              {imported ? (
                <div className="banner">
                  <Info size={16} /> These came from your JSON bank and were not generated. Check the answers before
                  saving.
                </div>
              ) : (
                <div className="banner">
                  <Info size={16} /> Generated questions are a starting point, not gospel. Remove any that feel off —
                  you can also edit every question later in the bank.
                </div>
              )}
              <QuestionReviewList
                generated={generated}
                removed={removed}
                onToggle={(index) =>
                  setRemoved((prev) => {
                    const next = new Set(prev);
                    if (next.has(index)) next.delete(index);
                    else next.add(index);
                    return next;
                  })
                }
              />
              <div className="row between row-wrap gap-8">
                <span className="small muted">
                  {plural(visible.length, 'question')} will be saved to {subject?.name ?? 'this subject'}.
                </span>
                <button type="button" className="btn btn-primary" onClick={() => save(true)} disabled={!visible.length}>
                  <Save /> Save {visible.length ? plural(visible.length, 'question') : ''}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <aside className="stack stack-4 upload-aside">
          <div className="card card-pad card-sky">
            <div className="eyebrow">How it works</div>
            <ul className="stack stack-3 mt-2" style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--ink-soft)' }}>
              {[
                aiReady
                  ? 'AI reads the extracted text, maps the key concepts, and analyzes what is likely to be tested.'
                  : 'SkyPrep reads your text and finds definitions, key terms, dates, acronyms, and author attributions.',
                aiReady
                  ? 'It writes fresh board-style questions from that analysis instead of copying existing questions.'
                  : 'It builds four-choice board-style items and pulls plausible distractors from the same subject.',
                'Every question stores the exact source sentence, so “View source” always works.',
                'You review and remove anything before it enters your bank.',
              ].map((step, i) => (
                <li key={step} className="row" style={{ alignItems: 'flex-start', gap: 9 }}>
                  <span className="badge" style={{ minWidth: 21, justifyContent: 'center' }}>{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card card-pad">
            <div className="card-title mb-2">Importing a JSON bank</div>
            <p className="small muted" style={{ lineHeight: 1.55 }}>
              Already have questions? Upload a JSON file shaped like this and they’ll go straight into your bank:
            </p>
            <pre
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 10,
                background: 'var(--sky-50)',
                border: '1px solid var(--line)',
                fontSize: 10.5,
                lineHeight: 1.5,
                overflowX: 'auto',
                color: 'var(--ink-soft)',
              }}
            >{`[
  {
    "question": "Who founded...",
    "choices": ["A", "B", "C", "D"],
    "answer": 0,
    "explanation": "Because...",
    "author": "Freud"
  }
]`}</pre>
            <p className="help mt-2">
              <code>answer</code> can be an index (0–3), a letter (“A”), or the exact choice text.
            </p>
          </div>

          <div className="card card-pad">
            <div className="card-title mb-2">Tips for better questions</div>
            <ul className="stack stack-2 small muted" style={{ lineHeight: 1.5 }}>
              <li>• Use full sentences, not bullet fragments.</li>
              <li>• Keep one clear definition per sentence.</li>
              <li>• Include names and dates where relevant.</li>
              <li>• 1,500–8,000 words yields a strong set.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
