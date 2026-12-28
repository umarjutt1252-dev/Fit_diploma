import React, { useMemo, useState, useRef } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AppState, Difficulty, McqItem, McqStatus } from '../types';
import { evaluateMcqQuality } from '../utils/quality';
import { exportMcqsToPdf } from '../utils/pdfExport';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface TeacherStudioViewProps {
  state: AppState;
  onAddMcqs: (mcqs: McqItem[], auditLabel: string) => void;
  onUpdateMcq: (mcq: McqItem, auditAction: string) => void;
  onBulkStatusChange: (ids: string[], status: McqStatus) => void;
  onDeleteMcq: (id: string) => void;
}

export const TeacherStudioView: React.FC<TeacherStudioViewProps> = ({
  state,
  onAddMcqs,
  onUpdateMcq,
  onBulkStatusChange,
  onDeleteMcq,
}) => {
  const [activeTab, setActiveTab] = useState<'generate' | 'review'>('generate');

  // Shared subject / chapter selection
  const [subjectId, setSubjectId] = useState(state.subjects[0]?.id || '');
  const subjectChapters = useMemo(
    () =>
      state.chapters
        .filter((c) => c.subjectId === subjectId && !c.archived)
        .sort((a, b) => a.order - b.order),
    [state.chapters, subjectId]
  );
  const [chapterId, setChapterId] = useState(subjectChapters[0]?.id || '');

  const currentSubject = state.subjects.find((s) => s.id === subjectId);
  const currentChapter = state.chapters.find((c) => c.id === chapterId) ?? subjectChapters[0];

  // Generator inputs
  const [sourceText, setSourceText] = useState('');
  const [sourceRef, setSourceRef] = useState('Approved Chapter Notes');
  const [easyCount, setEasyCount] = useState(3);
  const [mediumCount, setMediumCount] = useState(5);
  const [hardCount, setHardCount] = useState(2);
  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    sizeLabel: string;
  } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genSuccessNote, setGenSuccessNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Review filters
  const [statusFilter, setStatusFilter] = useState<McqStatus | 'All'>('All');
  const [diffFilter, setDiffFilter] = useState<Difficulty | 'All'>('All');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Edit / Create modal
  const [editingMcq, setEditingMcq] = useState<McqItem | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const chapterMcqs = useMemo(() => {
    if (!currentChapter) return [];
    return state.mcqs.filter((m) => m.chapterId === currentChapter.id);
  }, [state.mcqs, currentChapter]);

  const bankStats = useMemo(() => {
    const approvedOrPub = chapterMcqs.filter(
      (m) => m.status === 'Approved' || m.status === 'Published'
    );
    return {
      total: chapterMcqs.length,
      approved: approvedOrPub.length,
      easy: approvedOrPub.filter((m) => m.difficulty === 'Easy').length,
      medium: approvedOrPub.filter((m) => m.difficulty === 'Medium').length,
      hard: approvedOrPub.filter((m) => m.difficulty === 'Hard').length,
      drafts: chapterMcqs.filter((m) => m.status === 'Draft' || m.status === 'In Review').length,
      flagged: chapterMcqs.filter((m) => m.qualityFlags.length > 0).length,
    };
  }, [chapterMcqs]);

  const filteredReviewMcqs = useMemo(() => {
    return chapterMcqs.filter((m) => {
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (diffFilter !== 'All' && m.difficulty !== diffFilter) return false;
      if (flaggedOnly && m.qualityFlags.length === 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const inStem = m.question.toLowerCase().includes(q);
        const inTopic = m.topic.toLowerCase().includes(q);
        if (!inStem && !inTopic) return false;
      }
      return true;
    });
  }, [chapterMcqs, statusFilter, diffFilter, flaggedOnly, searchQuery]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGenError(null);

    if (file.size > 10 * 1024 * 1024) {
      setGenError('File is larger than 10 MB. Please upload a smaller PDF, TXT, or Markdown file.');
      return;
    }

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isText =
      file.type.startsWith('text/') ||
      /\.(txt|md)$/i.test(file.name);

    if (!isPdf && !isText) {
      setGenError('Unsupported file format. Upload a .pdf, .txt, or .md file.');
      return;
    }

    if (isText) {
      const reader = new FileReader();
      reader.onload = () => {
        const txt = String(reader.result ?? '');
        setSourceText((prev) => (prev.trim() ? `${prev}\n\n${txt}` : txt));
        setSourceRef(file.name);
        setUploadedFile(null);
      };
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? '');
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        setUploadedFile({
          name: file.name,
          mimeType: 'application/pdf',
          base64,
          sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        });
        setSourceRef(file.name);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleGenerate = async () => {
    if (!currentSubject || !currentChapter) return;
    const total = easyCount + mediumCount + hardCount;
    if (total < 1 || total > 30) {
      setGenError('Choose between 1 and 30 questions per batch.');
      return;
    }

    setIsGenerating(true);
    setGenError(null);
    setGenSuccessNote(null);

    try {
      const activeScheme = state.curriculumVersions.find((v) => v.status === 'Active');
      const combinedSource =
        sourceText.trim() || currentChapter.referenceText || '';

      const resp = await fetch('/api/ai/generate-mcqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectTitle: currentSubject.title,
          chapterTitle: currentChapter.title,
          curriculumVersion: activeScheme?.name ?? 'Draft Scheme',
          topics: currentChapter.topics,
          sourceText: combinedSource,
          sourceRef: sourceRef.trim() || `Chapter ${currentChapter.order} Notes`,
          easyCount,
          mediumCount,
          hardCount,
          existingStems: chapterMcqs.map((m) => m.question),
          fileBase64: uploadedFile?.base64,
          fileMimeType: uploadedFile?.mimeType,
          fileName: uploadedFile?.name,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate MCQs.');
      }

      const nowIso = new Date().toISOString();
      const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
      const newItems: McqItem[] = rawQuestions.map((q: {
        question: string;
        options: [string, string, string, string];
        correctIndex: number;
        explanation: string;
        topic: string;
        difficulty: Difficulty;
        sourceRef: string;
        qualityFlags: string[];
      }, idx: number) => {
        const flags = Array.from(
          new Set([
            ...(q.qualityFlags ?? []),
            ...evaluateMcqQuality(
              {
                question: q.question,
                options: q.options,
                correctIndex: q.correctIndex,
                explanation: q.explanation,
                chapterId: currentChapter.id,
              },
              state.mcqs
            ),
          ])
        );
        return {
          id: `mcq-ai-${Date.now()}-${idx}`,
          subjectId: currentSubject.id,
          chapterId: currentChapter.id,
          topic: q.topic || currentChapter.topics[0] || currentChapter.title,
          curriculumVersionId: currentSubject.curriculumVersionId,
          question: q.question,
          options: q.options,
          correctIndex: q.correctIndex as 0 | 1 | 2 | 3,
          explanation: q.explanation,
          difficulty: q.difficulty,
          sourceRef: q.sourceRef || sourceRef,
          status: flags.length > 0 ? 'Draft' : 'In Review',
          qualityFlags: flags,
          origin: 'AI-Generated',
          createdAt: nowIso,
          revisions: [
            {
              at: nowIso,
              by: 'AI MCQ Generator',
              action:
                flags.length > 0
                  ? `Draft created with ${flags.length} quality warning(s)`
                  : 'Draft generated for teacher review',
            },
          ],
        };
      });

      onAddMcqs(
        newItems,
        `Generated ${newItems.length} draft MCQs for ${currentChapter.title}`
      );
      setGenSuccessNote(
        `${data.sourceCoverageNote || `Added ${newItems.length} draft MCQs.`} Open Review & Question Bank to inspect and approve.`
      );
    } catch (err: unknown) {
      setGenError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const openManualCreate = () => {
    if (!currentSubject || !currentChapter) return;
    setIsCreatingNew(true);
    setEditingMcq({
      id: `mcq-man-${Date.now()}`,
      subjectId: currentSubject.id,
      chapterId: currentChapter.id,
      topic: currentChapter.topics[0] || currentChapter.title,
      curriculumVersionId: currentSubject.curriculumVersionId,
      question: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
      difficulty: 'Medium',
      sourceRef: `Teacher entry · Ch ${currentChapter.order}`,
      status: 'Approved',
      qualityFlags: [],
      origin: 'Teacher',
      createdAt: new Date().toISOString(),
      reviewerName: state.profile.name,
      revisions: [
        {
          at: new Date().toISOString(),
          by: state.profile.name,
          action: 'Created manually',
        },
      ],
    });
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMcq) return;
    const flags = evaluateMcqQuality(editingMcq, state.mcqs);
    const updated: McqItem = {
      ...editingMcq,
      qualityFlags: flags,
      reviewerName: state.profile.name,
      revisions: [
        ...editingMcq.revisions,
        {
          at: new Date().toISOString(),
          by: state.profile.name,
          action: isCreatingNew ? 'Created manually' : 'Edited question details',
        },
      ],
    };
    if (isCreatingNew) {
      onAddMcqs([updated], `Manually added MCQ to ${currentChapter?.title ?? 'chapter'}`);
    } else {
      onUpdateMcq(updated, `Edited MCQ ${updated.id}`);
    }
    setEditingMcq(null);
    setIsCreatingNew(false);
  };

  const handleSingleStatus = (mcq: McqItem, status: McqStatus) => {
    const updated: McqItem = {
      ...mcq,
      status,
      reviewerName: state.profile.name,
      revisions: [
        ...mcq.revisions,
        {
          at: new Date().toISOString(),
          by: state.profile.name,
          action: `Changed status to ${status}`,
        },
      ],
    };
    onUpdateMcq(updated, `Set MCQ status to ${status}`);
  };

  const handleExportChapter = (mode: 'questions_only' | 'with_answers' | 'answer_key_only') => {
    if (!currentSubject || !currentChapter) return;
    const approvedList = chapterMcqs.filter(
      (m) => m.status === 'Approved' || m.status === 'Published'
    );
    if (approvedList.length === 0) return;
    const activeScheme = state.curriculumVersions.find((v) => v.status === 'Active');
    exportMcqsToPdf({
      title: `${currentSubject.title} — Chapter ${currentChapter.order}`,
      instituteName: state.profile.instituteName,
      subjectTitle: `${currentSubject.code} ${currentSubject.title}`,
      chapterTitle: currentChapter.title,
      curriculumVersion: activeScheme?.name ?? 'Draft Scheme',
      mode,
      mcqs: approvedList,
    });
  };

  const cleanPendingIds = chapterMcqs
    .filter((m) => (m.status === 'Draft' || m.status === 'In Review') && m.qualityFlags.length === 0)
    .map((m) => m.id);
  const approvedUnpublishedIds = chapterMcqs
    .filter((m) => m.status === 'Approved')
    .map((m) => m.id);

  if (state.profile.role === 'student') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl">
        <h1 className="text-xl font-bold text-slate-900">Teacher access required</h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          AI draft generation, question review, editing, and publishing are restricted to Teacher, Institute Admin, and Super Admin roles. Switch roles in Profile &amp; Admin to explore the teacher workflow.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Teacher MCQ studio</h1>
          <p className="mt-1 text-sm text-slate-600">
            Generate draft MCQs from approved material, verify duplicates and wording, and publish reviewed banks toward the 200-MCQ chapter target.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start lg:self-auto">
          <button
            onClick={() => setActiveTab('generate')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'generate'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            AI MCQ Generator
          </button>
          <button
            onClick={() => setActiveTab('review')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'review'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Review &amp; Bank ({bankStats.drafts} pending)
          </button>
        </div>
      </section>

      {/* Shared chapter selector & 200-MCQ Target Tracker */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Subject</span>
            <select
              value={subjectId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSubjectId(nextId);
                const firstCh = state.chapters.find((c) => c.subjectId === nextId && !c.archived);
                setChapterId(firstCh?.id || '');
                setGenSuccessNote(null);
              }}
              className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {state.subjects
                .filter((s) => !s.archived)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.title}
                  </option>
                ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Chapter</span>
            <select
              value={currentChapter?.id || ''}
              onChange={(e) => {
                setChapterId(e.target.value);
                setGenSuccessNote(null);
              }}
              className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {subjectChapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Ch {ch.order}: {ch.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
          {[
            { label: 'Total Approved Bank', count: bankStats.approved, target: 200 },
            { label: 'Easy Target', count: bankStats.easy, target: 50 },
            { label: 'Medium Target', count: bankStats.medium, target: 100 },
            { label: 'Hard Target', count: bankStats.hard, target: 50 },
          ].map((metric) => {
            const pct = Math.min(100, Math.round((metric.count / metric.target) * 100));
            return (
              <div key={metric.label}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="text-slate-600 font-medium">{metric.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {metric.count}/{metric.target}
                  </span>
                </div>
                <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1B3B6F] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {activeTab === 'generate' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Source material</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload a PDF/TXT/MD handout or paste chapter notes. Leaving blank uses the chapter reference outline.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1B3B6F] bg-white border border-slate-300 hover:bg-[#EEF3FA] rounded-lg cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload PDF / Notes
              </button>
            </div>

            {uploadedFile && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#EEF3FA] border border-[#1B3B6F]/20 rounded-lg text-xs">
                <span className="font-medium text-slate-800 truncate">
                  Attached PDF: {uploadedFile.name} ({uploadedFile.sizeLabel}) — will be sent directly for text analysis
                </span>
                <button
                  type="button"
                  onClick={() => setUploadedFile(null)}
                  className="text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <textarea
              rows={7}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder={
                currentChapter?.referenceText ||
                'Paste authorized textbook excerpts, lecture notes, or key definitions here...'
              }
              className="w-full px-3.5 py-3 text-sm leading-relaxed border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Source citation label</span>
                <input
                  type="text"
                  value={sourceRef}
                  onChange={(e) => setSourceRef(e.target.value)}
                  placeholder="e.g., DIT Book Ch 1, pp. 12–18"
                  className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Easy (0–25)</span>
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={easyCount}
                  onChange={(e) => setEasyCount(Number(e.target.value))}
                  className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Medium / Hard</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={25}
                    aria-label="Medium count"
                    value={mediumCount}
                    onChange={(e) => setMediumCount(Number(e.target.value))}
                    className="w-1/2 px-2.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                  <input
                    type="number"
                    min={0}
                    max={25}
                    aria-label="Hard count"
                    value={hardCount}
                    onChange={(e) => setHardCount(Number(e.target.value))}
                    className="w-1/2 px-2.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </label>
            </div>

            {genError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                {genError}
              </div>
            )}

            {genSuccessNote && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center justify-between gap-3">
                <span>{genSuccessNote}</span>
                <button
                  onClick={() => setActiveTab('review')}
                  className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open queue
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-500 tabular-nums">
                Batch size: {easyCount + mediumCount + hardCount} MCQs (max 30/batch) · Generated as Draft/In Review
              </p>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || easyCount + mediumCount + hardCount < 1}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating drafts...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Generate draft MCQs
                  </>
                )}
              </button>
            </div>
          </section>

          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Quality &amp; workflow guardrails</h2>
            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <li>1. Every batch checks against existing chapter MCQs for exact and near-duplicate wording.</li>
              <li>2. Flags missing options, blank explanations, or order-dependent phrasing such as "All of the above".</li>
              <li>3. AI-generated questions are never published automatically to students until a teacher approves them.</li>
              <li>4. Use authorized, copyright-permitted textbooks or teacher-prepared notes only.</li>
            </ul>
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-700">Export approved chapter bank</p>
              <button
                onClick={() => handleExportChapter('questions_only')}
                disabled={bankStats.approved === 0}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Practice PDF (no answers)
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleExportChapter('with_answers')}
                disabled={bankStats.approved === 0}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Solved PDF (with explanations)
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleExportChapter('answer_key_only')}
                disabled={bankStats.approved === 0}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Answer key PDF
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </aside>
        </div>
      ) : (
        <section className="space-y-4">
          {/* Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search questions or topic..."
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-52"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as McqStatus | 'All')}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="All">All statuses ({chapterMcqs.length})</option>
                <option value="Draft">Draft</option>
                <option value="In Review">In Review</option>
                <option value="Approved">Approved</option>
                <option value="Published">Published</option>
                <option value="Rejected">Rejected</option>
              </select>
              <select
                value={diffFilter}
                onChange={(e) => setDiffFilter(e.target.value as Difficulty | 'All')}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="All">All levels</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={flaggedOnly}
                  onChange={(e) => setFlaggedOnly(e.target.checked)}
                />
                Flagged only ({bankStats.flagged})
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {cleanPendingIds.length > 0 && (
                <button
                  onClick={() => onBulkStatusChange(cleanPendingIds, 'Approved')}
                  className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer"
                >
                  Approve clean ({cleanPendingIds.length})
                </button>
              )}
              {approvedUnpublishedIds.length > 0 && (
                <button
                  onClick={() => onBulkStatusChange(approvedUnpublishedIds, 'Published')}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
                >
                  Publish approved ({approvedUnpublishedIds.length})
                </button>
              )}
              <button
                onClick={openManualCreate}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add manually
              </button>
            </div>
          </div>

          {/* Question List */}
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            {filteredReviewMcqs.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-700">No matching questions in this chapter</p>
                <p className="text-xs text-slate-500 mt-1">
                  Adjust your filters or generate a new batch from the AI MCQ Generator tab.
                </p>
              </div>
            ) : (
              filteredReviewMcqs.map((mcq, idx) => (
                <article key={mcq.id} className="p-5 sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        #{idx + 1} · {mcq.status} · {mcq.difficulty} · {mcq.topic} · {mcq.origin} ·{' '}
                        {mcq.sourceRef}
                      </p>
                      <h3 className="mt-1 text-[15px] font-semibold text-slate-900">
                        {mcq.question}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          setIsCreatingNew(false);
                          setEditingMcq(mcq);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      {(mcq.status === 'Draft' || mcq.status === 'In Review' || mcq.status === 'Rejected') && (
                        <button
                          onClick={() => handleSingleStatus(mcq, 'Approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve
                        </button>
                      )}
                      {mcq.status === 'Approved' && (
                        <button
                          onClick={() => handleSingleStatus(mcq, 'Published')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-md cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Publish
                        </button>
                      )}
                      {mcq.status !== 'Rejected' && (
                        <button
                          onClick={() => handleSingleStatus(mcq, 'Rejected')}
                          className="px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                        >
                          Reject
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteMcq(mcq.id)}
                        aria-label="Delete MCQ"
                        className="p-1.5 text-slate-400 hover:text-rose-700 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {mcq.qualityFlags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Quality check: {mcq.qualityFlags.join(' · ')}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {mcq.options.map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className={`px-3 py-2 text-xs rounded-md border ${
                          oIdx === mcq.correctIndex
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950 font-medium'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700'
                        }`}
                      >
                        <span className="font-mono font-semibold mr-1.5">
                          {OPTION_LETTERS[oIdx]}.
                        </span>
                        {opt}
                        {oIdx === mcq.correctIndex && (
                          <CheckCircle2 className="inline w-3.5 h-3.5 text-emerald-700 ml-1.5 -mt-0.5" />
                        )}
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">Explanation:</span>{' '}
                    {mcq.explanation}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Created {new Date(mcq.createdAt).toLocaleDateString('en-GB')}
                    {mcq.reviewerName ? ` · Reviewer: ${mcq.reviewerName}` : ''} ·{' '}
                    {mcq.revisions.length} revision log{mcq.revisions.length === 1 ? '' : 's'}
                  </p>
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {/* Edit / Create MCQ Modal */}
      {editingMcq && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditor}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-900">
                {isCreatingNew ? 'Add new MCQ' : 'Edit & verify MCQ'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingMcq(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Question stem</span>
              <textarea
                rows={3}
                required
                value={editingMcq.question}
                onChange={(e) => setEditingMcq({ ...editingMcq, question: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {OPTION_LETTERS.map((letter, idx) => (
                <label key={letter} className="block">
                  <span className="text-xs font-semibold text-slate-700">Option {letter}</span>
                  <input
                    type="text"
                    required
                    value={editingMcq.options[idx]}
                    onChange={(e) => {
                      const nextOpts = [...editingMcq.options] as [string, string, string, string];
                      nextOpts[idx] = e.target.value;
                      setEditingMcq({ ...editingMcq, options: nextOpts });
                    }}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Correct option</span>
                <select
                  value={editingMcq.correctIndex}
                  onChange={(e) =>
                    setEditingMcq({
                      ...editingMcq,
                      correctIndex: Number(e.target.value) as 0 | 1 | 2 | 3,
                    })
                  }
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {OPTION_LETTERS.map((l, i) => (
                    <option key={l} value={i}>
                      Option {l}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Difficulty</span>
                <select
                  value={editingMcq.difficulty}
                  onChange={(e) =>
                    setEditingMcq({
                      ...editingMcq,
                      difficulty: e.target.value as Difficulty,
                    })
                  }
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Status</span>
                <select
                  value={editingMcq.status}
                  onChange={(e) =>
                    setEditingMcq({
                      ...editingMcq,
                      status: e.target.value as McqStatus,
                    })
                  }
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Draft">Draft</option>
                  <option value="In Review">In Review</option>
                  <option value="Approved">Approved</option>
                  <option value="Published">Published</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Topic</span>
                <input
                  type="text"
                  value={editingMcq.topic}
                  onChange={(e) => setEditingMcq({ ...editingMcq, topic: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Source reference</span>
                <input
                  type="text"
                  value={editingMcq.sourceRef}
                  onChange={(e) => setEditingMcq({ ...editingMcq, sourceRef: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Explanation</span>
              <textarea
                rows={2}
                required
                value={editingMcq.explanation}
                onChange={(e) => setEditingMcq({ ...editingMcq, explanation: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMcq(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
              >
                Save question
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
