import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  LoaderCircle,
  Pencil,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../store/store';
import { useSession } from '../store/session';
import { selectQuestions } from '../lib/selection';
import { masteryPercent } from '../lib/srs';
import { formatDate, plural, uid } from '../lib/utils';
import { escapeHtml, parsePageRange, printDocumentHtml, printHtml } from '../lib/print';
import {
  backupMaterialsToDrive,
  downloadMaterial,
  flushStudyDeletes,
  getDriveConnectUrl,
  getDriveStatus,
  listMaterials,
  queueSourceDelete,
  studyCloudReady,
  syncMaterialToDrive,
  type CloudMaterial,
  type DriveStatus,
} from '../lib/studySync';
import type { SourceDoc } from '../types';
import { EmptyState, Modal, Progress, SubjectGlyph, useToast } from '../components/ui';
import { SourceDocument } from '../components/SourceDocument';
import { deleteSourceFile } from '../lib/sourceFiles';
import {
  addCustomCoverage,
  BOARD_GUIDE_SOURCES,
  CHRA_COVERAGE,
  loadCustomCoverage,
  removeCustomCoverage,
  type CustomCoverage,
} from '../lib/boardBlueprint';

const KIND_LABEL: Record<string, string> = {
  notes: 'NOTES',
  pdf: 'PDF',
  docx: 'DOCX',
  text: 'TEXT',
  imported: 'BANK',
  slides: 'SLIDES',
  sheet: 'SHEET',
  rich: 'DOCUMENT',
};

export function Library() {
  const { state } = useApp();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [printOpen, setPrintOpen] = useState(false);
  const [printIds, setPrintIds] = useState<string[]>([]);
  const [printPages, setPrintPages] = useState<Record<string, string>>({});
  const [printing, setPrinting] = useState(false);
  const [customCoverage, setCustomCoverage] = useState<CustomCoverage[]>(() => loadCustomCoverage());
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [coverageDraft, setCoverageDraft] = useState({ course: '', subject: '', exam: '', link: '', notes: '' });
  const activeSubjects = state.subjects.filter((subject) => subject.active);

  const sources = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.sources
      .filter((s) => (subjectFilter === 'all' ? true : s.subjectId === subjectFilter))
      .filter(
        (s) =>
          !q ||
          s.title.toLowerCase().includes(q) ||
          (s.author ?? '').toLowerCase().includes(q) ||
          s.text.toLowerCase().includes(q)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state.sources, query, subjectFilter]);

  const totalWords = state.sources.reduce((sum, s) => sum + s.wordCount, 0);

  const togglePrintSource = (id: string) => {
    setPrintIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const printResources = async () => {
    const selected = sources.filter((source) => printIds.includes(source.id));
    if (!selected.length) {
      toast({ title: 'Choose at least one source', tone: 'bad' });
      return;
    }
    setPrinting(true);
    try {
      const articles = selected.map((source) => {
        const subject = state.subjects.find((item) => item.id === source.subjectId);
        const pages = source.pages ?? [];
        const chosen = pages.length ? parsePageRange(printPages[source.id] ?? '', pages.length) : [];
        if (pages.length && !chosen.length) {
          throw new Error(`Choose at least one page for “${source.title}”.`);
        }
        const content = pages.length
          ? chosen
              .map(
                (page) =>
                  `<section class="page"><div class="page-label">Page ${page}</div><pre>${escapeHtml(pages[page - 1] ?? '')}</pre></section>`
              )
              .join('')
          : `<pre>${escapeHtml(source.text)}</pre>`;
        const meta = [subject?.name, source.author, source.kind.toUpperCase()].filter(Boolean).map((value) => escapeHtml(String(value))).join(' · ');
        return `<article class="source"><h1>${escapeHtml(source.title)}</h1><p class="meta">${meta}</p>${content}</article>`;
      });
      await printHtml('SkyPrep resources', printDocumentHtml('Study resources', articles.join('<div class="page-break"></div>')));
      setPrintOpen(false);
    } catch (error) {
      toast({ title: 'Could not print', message: error instanceof Error ? error.message : 'Try again.', tone: 'bad' });
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div className="titles">
          <div className="eyebrow">Library</div>
          <h1 className="page-title">Your study materials</h1>
          <p className="page-sub">
            Everything you upload lives here. Read a source, practice only its questions, or generate a fresh set
            from its text.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setPrintOpen(true)} disabled={sources.length === 0}>
            <Printer /> Print resources
          </button>
          <Link to="/upload" className="btn btn-primary">
            <Upload /> Upload a source
          </Link>
        </div>
      </div>

      <div className="grid grid-3 stats-grid">
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Sources</span>
            <span className="stat-value">{state.sources.length}</span>
            <span className="stat-foot">notes, PDFs, and banks</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Questions generated</span>
            <span className="stat-value">{state.questions.length}</span>
            <span className="stat-foot">from your materials</span>
          </div>
        </div>
        <div className="card card-pad">
          <div className="stat">
            <span className="stat-label">Words in library</span>
            <span className="stat-value">{totalWords.toLocaleString()}</span>
            <span className="stat-foot">ready to be turned into items</span>
          </div>
        </div>
      </div>

      <CloudLocker />

      <div className="card card-pad stack stack-2">
        <div className="row between">
          <div>
            <div className="eyebrow">Official coverage</div>
            <div className="card-title">Board guides</div>
          </div>
          <span className="badge">{CHRA_COVERAGE.set1.length + CHRA_COVERAGE.set2.length} CHRA topics</span>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          The PRC Table of Specifications and HREAP coverage now guide AI item writing and the mock exam blueprints.
          Open a guide to review the official topics.
        </p>
        <div className="row row-wrap gap-8">
          {BOARD_GUIDE_SOURCES.map((guide) => (
            <a key={guide.label} className="btn btn-ghost btn-sm" href={guide.href} target="_blank" rel="noreferrer">
              <ExternalLink size={14} /> {guide.label}
            </a>
          ))}
        </div>
      </div>

      <div className="card card-pad stack stack-3">
        <div className="row between gap-12 row-wrap">
          <div>
            <div className="eyebrow">Your coverage</div>
            <div className="card-title">Other courses &amp; TOS</div>
          </div>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => setCoverageOpen(true)}>
            <Plus size={14} /> Add TOS / coverage
          </button>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          Reviewing for another course or exam? Add its Table of Specifications, exam coverage, or topic list here.
          SkyPrep will use it when writing questions for the matching subject.
        </p>
        {customCoverage.length ? (
          <div className="stack stack-2">
            {customCoverage.map((entry) => (
              <div
                key={entry.id}
                className="row between gap-12 row-wrap"
                style={{ paddingTop: 10, borderTop: '1px solid var(--line)' }}
              >
                <div className="stack stack-1" style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 13.5 }}>{entry.course}</strong>
                  {(entry.subject || entry.exam) && (
                    <span className="tiny muted">{[entry.subject, entry.exam].filter(Boolean).join(' · ')}</span>
                  )}
                  {entry.notes && <span className="small muted clamp-2">{entry.notes}</span>}
                  {entry.link && (
                    <a className="section-link" href={entry.link} target="_blank" rel="noreferrer">
                      Open TOS / coverage <ExternalLink size={12} />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  title={`Remove ${entry.course} coverage`}
                  aria-label={`Remove ${entry.course} coverage`}
                  onClick={() => setCustomCoverage(removeCustomCoverage(entry.id))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <span className="tiny muted">No custom coverage yet. The PRC and CHRA guides above still apply.</span>
        )}
      </div>

      <div className="card card-pad stack stack-3">
        <div className="row row-wrap gap-12">
          <div className="search flex-1" style={{ minWidth: 220 }}>
            <Search />
            <input
              className="input"
              placeholder="Search titles, authors, or text…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Link to="/upload" className="btn btn-soft btn-sm">
            <Plus size={14} /> New source
          </Link>
        </div>
        <div className="row row-wrap gap-6 filter-scroll">
          <button
            type="button"
            className={`chip ${subjectFilter === 'all' ? 'active' : ''}`}
            onClick={() => setSubjectFilter('all')}
          >
            All subjects
          </button>
          {activeSubjects.map((s) => (
            <button
              type="button"
              key={s.id}
              className={`chip ${subjectFilter === s.id ? 'active' : ''}`}
              onClick={() => setSubjectFilter(s.id)}
            >
              <SubjectGlyph icon={s.icon} size={13} /> {s.name}
            </button>
          ))}
        </div>
      </div>

      {sources.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            title={query || subjectFilter !== 'all' ? 'Nothing matches that search' : 'Your library is waiting'}
            text={
              query || subjectFilter !== 'all'
                ? 'Try a different word or clear the subject filter.'
                : 'Upload a PDF, Word, PowerPoint, Excel, OpenDocument, RTF, HTML, or text reviewer. SkyPrep will read it and generate board-style questions with explanations and page references.'
            }
            action={
              <Link to="/upload" className="btn btn-primary">
                <FileUp /> Upload your first source
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid grid-auto">
          {sources.map((source) => (
            <SourceCard key={source.id} source={source} />
          ))}
        </div>
      )}

      <Modal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Print resources"
        subtitle="Choose the sources to print. If a source has pages, type a range such as 1-3, 5, or leave it blank for all pages."
        wide
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setPrintOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void printResources()} disabled={printing || printIds.length === 0}>
              {printing ? <LoaderCircle size={15} className="spin" /> : <Printer size={15} />}
              {printing ? 'Preparing…' : `Print ${printIds.length || ''} source${printIds.length === 1 ? '' : 's'}`}
            </button>
          </>
        }
      >
        <div className="row between gap-8" style={{ marginBottom: 12 }}>
          <span className="small muted">{printIds.length} of {sources.length} selected</span>
          <div className="row gap-6">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPrintIds(sources.map((source) => source.id))}>
              Select all
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPrintIds([])}>
              Clear
            </button>
          </div>
        </div>
        <div className="print-picker-list">
          {sources.map((source) => {
            const subject = state.subjects.find((item) => item.id === source.subjectId);
            const checked = printIds.includes(source.id);
            return (
              <div className={`print-picker-row ${checked ? 'checked' : ''}`} key={source.id}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => togglePrintSource(source.id)}
                  aria-label={`Include ${source.title}`}
                />
                <div className="print-picker-main">
                  <div className="print-picker-title">{source.title}</div>
                  <div className="print-picker-meta">
                    {subject?.name || 'No subject'} · {source.pages?.length ? `${source.pages.length} pages` : `${source.wordCount.toLocaleString()} words`}
                    {source.author ? ` · ${source.author}` : ''}
                  </div>
                  {checked && source.pages?.length ? (
                    <label className="field" style={{ marginTop: 7 }}>
                      <span className="label">Pages to print</span>
                      <input
                        className="input input-sm"
                        placeholder={`All ${source.pages.length} pages, or 1-3, 5`}
                        value={printPages[source.id] ?? ''}
                        onChange={(event) => setPrintPages((current) => ({ ...current, [source.id]: event.target.value }))}
                      />
                    </label>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </Modal>

      <Modal
        open={coverageOpen}
        onClose={() => setCoverageOpen(false)}
        title="Add TOS or exam coverage"
        subtitle="Use this for another course, licensure exam, or a subject that is not in the built-in PRC/CHRA guides."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setCoverageOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!coverageDraft.course.trim()}
              onClick={() => {
                const link = coverageDraft.link.trim();
                if (link && !/^https?:\/\//i.test(link)) {
                  toast({ title: 'Check the link', message: 'Use a full http:// or https:// link.', tone: 'bad' });
                  return;
                }
                setCustomCoverage(
                  addCustomCoverage({
                    course: coverageDraft.course.trim(),
                    subject: coverageDraft.subject.trim(),
                    exam: coverageDraft.exam.trim(),
                    link,
                    notes: coverageDraft.notes.trim(),
                  })
                );
                setCoverageDraft({ course: '', subject: '', exam: '', link: '', notes: '' });
                setCoverageOpen(false);
                toast({ title: 'Coverage added', message: 'SkyPrep will use it for matching subjects.', tone: 'good' });
              }}
            >
              Save coverage
            </button>
          </>
        }
      >
        <div className="stack stack-3">
          <div className="field">
            <label className="label" htmlFor="coverage-course">Course or exam name</label>
            <input
              id="coverage-course"
              className="input"
              placeholder="e.g. Criminologist Licensure Exam"
              value={coverageDraft.course}
              onChange={(event) => setCoverageDraft((current) => ({ ...current, course: event.target.value }))}
            />
          </div>
          <div className="input-row">
            <div className="field">
              <label className="label" htmlFor="coverage-subject">Subject <span className="muted">(optional)</span></label>
              <input
                id="coverage-subject"
                className="input"
                placeholder="e.g. Criminal Law"
                value={coverageDraft.subject}
                onChange={(event) => setCoverageDraft((current) => ({ ...current, subject: event.target.value }))}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="coverage-exam">Exam / TOS title <span className="muted">(optional)</span></label>
              <input
                id="coverage-exam"
                className="input"
                placeholder="e.g. 2025 TOS"
                value={coverageDraft.exam}
                onChange={(event) => setCoverageDraft((current) => ({ ...current, exam: event.target.value }))}
              />
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="coverage-link">TOS or coverage link <span className="muted">(optional)</span></label>
            <input
              id="coverage-link"
              className="input"
              placeholder="https://drive.google.com/..."
              value={coverageDraft.link}
              onChange={(event) => setCoverageDraft((current) => ({ ...current, link: event.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="coverage-notes">Topics, weights, or coverage notes</label>
            <textarea
              id="coverage-notes"
              className="input"
              style={{ minHeight: 110 }}
              placeholder="Paste the topic list or describe the exam coverage. Include percentage weights if you know them."
              value={coverageDraft.notes}
              onChange={(event) => setCoverageDraft((current) => ({ ...current, notes: event.target.value }))}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

function CloudLocker() {
  const [materials, setMaterials] = useState<CloudMaterial[]>([]);
  const [drive, setDrive] = useState<DriveStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [backingUp, setBackingUp] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    if (!studyCloudReady()) {
      setError('Sign in to see files synced from your other devices.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [items, status] = await Promise.all([
        listMaterials(),
        getDriveStatus().catch(() => null),
      ]);
      setMaterials(items);
      setDrive(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your cloud locker.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    const online = () => void refresh();
    const onDriveMessage = (event: MessageEvent) => {
      if (event.data?.type === 'skyprep:drive' && event.data.connected) void refresh();
    };
    window.addEventListener('online', online);
    window.addEventListener('message', onDriveMessage);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('message', onDriveMessage);
    };
  }, []);

  const connectDrive = async () => {
    setConnecting(true);
    setError('');
    setNotice('');
    try {
      const { url } = await getDriveConnectUrl();
      const popup = window.open(url, 'skyprep-drive', 'popup=yes,width=520,height=720');
      if (!popup) {
        window.location.href = url;
        return;
      }
      const timer = window.setInterval(async () => {
        try {
          const status = await getDriveStatus();
          if (status.connected) {
            window.clearInterval(timer);
            setDrive(status);
            setNotice('Google Drive connected. New reviewer files will back up automatically.');
            await refresh();
          }
        } catch {
          // The popup may still be on the consent screen; keep polling.
        }
      }, 2000);
      window.setTimeout(() => window.clearInterval(timer), 5 * 60 * 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start Google Drive connection.');
    } finally {
      setConnecting(false);
    }
  };

  const saveToDrive = async (material: CloudMaterial) => {
    setBusyId(material.id);
    setError('');
    setNotice('');
    try {
      await syncMaterialToDrive(material.id);
      setNotice(`Copied ${material.name} to Google Drive.`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not copy this file to Drive.');
    } finally {
      setBusyId('');
    }
  };

  const backupAll = async () => {
    setBackingUp(true);
    setError('');
    setNotice('');
    try {
      const result = await backupMaterialsToDrive();
      setNotice(
        result.failed
          ? `Backed up ${result.synced} file${result.synced === 1 ? '' : 's'}; ${result.failed} failed.`
          : `Backed up ${result.synced} file${result.synced === 1 ? '' : 's'} to Google Drive.`
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not back up to Drive.');
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div className="card card-pad stack stack-3">
      <div className="row between gap-12">
        <div>
          <div className="row gap-8">
            <CloudDownload size={18} />
            <strong>Cloud locker</strong>
          </div>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            Files you upload on your desktop are copied here. Download them for offline reading, or keep a copy in Google Drive.
          </p>
          {drive?.connected ? (
            <p className="tiny muted" style={{ margin: '4px 0 0' }}>
              Google Drive · {drive.account}
              {drive.folder?.url ? (
                <>
                  {' · '}
                  <a href={drive.folder.url} target="_blank" rel="noreferrer">
                    {drive.folder.name}
                  </a>
                </>
              ) : null}
            </p>
          ) : (
            <p className="tiny muted" style={{ margin: '4px 0 0' }}>
              Connect your own Google Drive to back up reviewer files automatically. Each person uses their own account.
            </p>
          )}
        </div>
        <div className="row gap-6">
          {drive && !drive.connected && (
            <button type="button" className="btn btn-soft btn-sm" onClick={() => void connectDrive()} disabled={connecting}>
              {connecting ? <LoaderCircle size={14} className="spin" /> : <CloudUpload size={14} />} Connect Drive
            </button>
          )}
          {drive?.connected && materials.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void backupAll()} disabled={backingUp || loading}>
              {backingUp ? <LoaderCircle size={14} className="spin" /> : <CloudUpload size={14} />} Back up all
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void refresh()} disabled={loading}>
            {loading ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />} Refresh
          </button>
        </div>
      </div>
      {error && <div className="banner warn">{error}</div>}
      {notice && <div className="banner">{notice}</div>}
      {materials.length === 0 ? (
        <p className="small muted" style={{ margin: 0 }}>
          {loading ? 'Looking for synced files…' : 'No synced files yet. Upload a source on your desktop and it will appear here.'}
        </p>
      ) : (
        <div className="stack" style={{ gap: 6 }}>
          {materials.map((material) => (
            <div key={material.id} className="row between gap-10" style={{ padding: '7px 0', borderTop: '1px solid var(--line)' }}>
              <div className="min-w-0">
                <div className="small strong ellipsis">{material.name}</div>
                <div className="tiny muted">
                  {material.size < 1024 * 1024
                    ? `${Math.max(1, Math.round(material.size / 1024))} KB`
                    : `${(material.size / (1024 * 1024)).toFixed(1)} MB`}
                  {' · '}
                  {formatDate(material.createdAt)}
                  {material.driveSyncedAt ? ' · In Drive' : ''}
                </div>
                {material.driveError && (
                  <div className="tiny" style={{ color: 'var(--danger)', marginTop: 2 }}>
                    Drive: {material.driveError}
                  </div>
                )}
              </div>
              <div className="row gap-6">
                {material.driveUrl ? (
                  <a
                    className="btn btn-ghost btn-sm"
                    href={material.driveUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={`Open ${material.name} in Google Drive`}
                  >
                    <ExternalLink size={14} /> Drive
                  </a>
                ) : drive?.connected ? (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => void saveToDrive(material)}
                    disabled={busyId === material.id}
                    title={`Copy ${material.name} to Google Drive`}
                  >
                    {busyId === material.id ? <LoaderCircle size={14} className="spin" /> : <CloudUpload size={14} />} Save
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => void downloadMaterial(material)}
                  title={`Download ${material.name}`}
                >
                  <Download size={14} /> Download
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SourceCard({ source }: { source: SourceDoc }) {
  const { state, dispatch } = useApp();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const subject = state.subjects.find((s) => s.id === source.subjectId);
  const questions = state.questions.filter((q) => q.sourceId === source.id);
  const mastery = questions.length
    ? Math.round(questions.reduce((sum, q) => sum + masteryPercent(state.progress[q.id]), 0) / questions.length)
    : 0;
  return (
    <div className="card card-pad card-hover source-card">
      <div className="row between">
        <span className="source-kind">{KIND_LABEL[source.kind] ?? 'TEXT'}</span>
        <span className="badge" style={{ background: `color-mix(in srgb, ${subject?.color ?? '#38bdf8'} 15%, var(--surface-solid))`, color: 'var(--ink-soft)' }}>
          <SubjectGlyph icon={subject?.icon} size={12} /> {subject?.name ?? 'Unassigned'}
        </span>
      </div>
      <Link to={`/library/${source.id}`} className="card-title clamp-2" style={{ fontSize: 16 }}>
        {source.title}
      </Link>
      <div className="meta-line">
        {source.author && (
          <>
            <span>{source.author}</span>
            <span className="dot-sep" />
          </>
        )}
        <span>{source.wordCount.toLocaleString()} words</span>
        <span className="dot-sep" />
        <span>{plural(questions.length, 'question')}</span>
      </div>
      <div>
        <div className="progress-row">
          <span className="name">Source mastery</span>
          <span className="val">{mastery}%</span>
        </div>
        <Progress value={mastery} size="sm" />
      </div>
      <div className="row between">
        <span className="tiny muted">Added {formatDate(source.createdAt)}</span>
        <div className="row gap-6">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setConfirmDelete(true)}
            aria-label={`Delete ${source.title} and its questions`}
            title="Delete this file and its generated questions"
          >
            <Trash2 size={14} />
          </button>
          <Link to={`/library/${source.id}`} className="section-link">
            Read <ArrowRight size={13} />
          </Link>
        </div>
      </div>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this source?"
        subtitle="This also removes its generated questions and their progress."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                queueSourceDelete(source.id, questions.map((question) => question.id));
                void flushStudyDeletes();
                void deleteSourceFile(source.id);
                dispatch({ type: 'source/delete', id: source.id });
                toast({ title: 'Source deleted', message: 'Its questions were removed too.', tone: 'bad' });
              }}
            >
              <Trash2 size={15} /> Delete source
            </button>
          </>
        }
      >
        <p className="small muted">
          “{source.title}” and {plural(questions.length, 'question')} will be permanently removed from this device.
        </p>
      </Modal>
    </div>
  );
}

export function SourceReader() {
  const { id } = useParams();
  const { state, dispatch } = useApp();
  const { startSession } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');

  const source = state.sources.find((s) => s.id === id);
  const subject = state.subjects.find((s) => s.id === source?.subjectId);
  const questions = state.questions.filter((q) => q.sourceId === source?.id);
  if (!source) {
    return (
      <div className="page">
        <div className="card card-pad">
          <EmptyState
            title="Source not found"
            text="It may have been deleted. Your library has everything else."
            action={
              <Link to="/library" className="btn btn-primary">
                Back to library
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const startPractice = () => {
    const picked = selectQuestions(state.questions, state.progress, state.bookmarks, {
      sourceId: source.id,
      count: 20,
      strategy: 'smart',
    });
    if (!picked.length) {
      toast({
        title: 'No questions from this source yet',
        message: 'Generate a set from its text first.',
        tone: 'bad',
      });
      return;
    }
    startSession({
      id: uid('sess'),
      mode: 'review',
      label: `Practice · ${source.title}`,
      questionIds: picked.map((q) => q.id),
      subjectIds: [source.subjectId],
      limitSec: null,
      startedAt: new Date().toISOString(),
    });
    navigate('/session');
  };

  const openEdit = () => {
    setTitle(source.title);
    setAuthor(source.author ?? '');
    setEditing(true);
  };

  return (
    <div className="page">
      <div className="row between row-wrap gap-12">
        <Link to="/library" className="btn btn-ghost btn-sm">
          <ArrowLeft /> Library
        </Link>
        <div className="row row-wrap gap-8">
          <button type="button" className="btn btn-ghost btn-sm" onClick={openEdit}>
            <Pencil size={14} /> Edit details
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={14} /> Delete
          </button>
          <Link to={`/upload?source=${source.id}`} className="btn btn-ghost btn-sm">
            <Plus size={14} /> Generate more
          </Link>
          <button type="button" className="btn btn-primary btn-sm" onClick={startPractice}>
            <Play size={14} /> Practice this source
          </button>
        </div>
      </div>

      <article className="card reader-card reader">
        <div className="reader-meta">
          <span className="badge" style={{ background: `color-mix(in srgb, ${subject?.color ?? '#38bdf8'} 15%, var(--surface-solid))`, color: 'var(--ink-soft)' }}>
            <SubjectGlyph icon={subject?.icon} size={12} /> {subject?.name}
          </span>
          <span className="badge neutral">{KIND_LABEL[source.kind] ?? 'TEXT'}</span>
          {source.starter && <span className="badge violet">Starter content</span>}
        </div>
        <h1 className="reader-title mt-2">{source.title}</h1>
        <div className="meta-line mt-2">
          {source.author && (
            <>
              <span>{source.author}</span>
              <span className="dot-sep" />
            </>
          )}
          <span>{source.wordCount.toLocaleString()} words</span>
          <span className="dot-sep" />
          <span>{plural(questions.length, 'question')}</span>
          <span className="dot-sep" />
          <span>Added {formatDate(source.createdAt)}</span>
          {source.fileName && (
            <>
              <span className="dot-sep" />
              <span className="truncate" style={{ maxWidth: 240 }}>
                <FileText size={12} style={{ display: 'inline', marginRight: 4 }} />
                {source.fileName}
              </span>
            </>
          )}
        </div>

        <div className="banner mt-3">
          <BookOpen size={17} style={{ color: 'var(--accent)', flex: 'none' }} />
          <div className="flex-1">
            Questions generated from this source carry an excerpt and a “View source” link, so you can always
            check the context.
          </div>
          <button type="button" className="btn btn-soft btn-sm" onClick={startPractice}>
            Practice
          </button>
        </div>

        <div className="reader-body">
          <SourceDocument source={source} />
        </div>
      </article>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this source?"
        subtitle="This also removes its generated questions and their progress."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                queueSourceDelete(source.id, questions.map((question) => question.id));
                void flushStudyDeletes();
                void deleteSourceFile(source.id);
                dispatch({ type: 'source/delete', id: source.id });
                toast({ title: 'Source deleted', message: 'Its questions were removed too.', tone: 'bad' });
                navigate('/library');
              }}
            >
              <Trash2 size={15} /> Delete source
            </button>
          </>
        }
      >
        <p className="small muted">
          “{source.title}” and {plural(questions.length, 'question')} will be permanently removed from this device.
        </p>
      </Modal>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Edit source details"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                dispatch({
                  type: 'source/update',
                  id: source.id,
                  patch: { title: title.trim() || source.title, author: author.trim() || undefined },
                });
                setEditing(false);
                toast({ title: 'Source updated', tone: 'good' });
              }}
            >
              Save changes
            </button>
          </>
        }
      >
        <div className="stack stack-3">
          <div className="field">
            <label className="label" htmlFor="src-title">Title</label>
            <input id="src-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="src-author">Author / source</label>
            <input
              id="src-author"
              className="input"
              placeholder="e.g. Reviewer notes, Prof. Cruz"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
