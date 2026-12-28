import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Flag,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { AppState, Difficulty, McqItem, TestAttempt } from '../types';
import { exportMcqsToPdf } from '../utils/pdfExport';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface PracticeViewProps {
  state: AppState;
  initialSubjectId?: string;
  initialChapterId?: string;
  autoStartDaily?: boolean;
  onDailyConsumed?: () => void;
  onSaveAttempt: (attempt: TestAttempt) => void;
}

type SubsetMode = 'all' | 'unanswered' | 'incorrect' | 'random';

export const PracticeView: React.FC<PracticeViewProps> = ({
  state,
  initialSubjectId,
  initialChapterId,
  autoStartDaily,
  onDailyConsumed,
  onSaveAttempt,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialSubjectId || state.subjects[0]?.id || ''
  );
  const [selectedChapterId, setSelectedChapterId] = useState<string>(initialChapterId || 'all');
  const [difficultyFilter, setDifficultyFilter] = useState<Difficulty | 'All'>('All');
  const [subsetMode, setSubsetMode] = useState<SubsetMode>('all');
  const [questionLimit, setQuestionLimit] = useState<number>(10);
  const [instantFeedback, setInstantFeedback] = useState<boolean>(true);
  const [showExplanations, setShowExplanations] = useState<boolean>(true);

  const [sessionActive, setSessionActive] = useState(false);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [sessionMode, setSessionMode] = useState<'Practice' | 'Daily Quiz'>('Practice');
  const [sessionQuestions, setSessionQuestions] = useState<McqItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [startedAt, setStartedAt] = useState<number>(0);

  useEffect(() => {
    if (initialSubjectId) {
      setSelectedSubjectId(initialSubjectId);
      setSelectedChapterId(initialChapterId || 'all');
      setSessionActive(false);
      setSessionFinished(false);
    }
  }, [initialSubjectId, initialChapterId]);

  const activeSubjects = useMemo(
    () => state.subjects.filter((s) => !s.archived),
    [state.subjects]
  );

  const availableChapters = useMemo(
    () =>
      state.chapters
        .filter((c) => c.subjectId === selectedSubjectId && !c.archived)
        .sort((a, b) => a.order - b.order),
    [state.chapters, selectedSubjectId]
  );

  const publishedMcqs = useMemo(
    () => state.mcqs.filter((m) => m.status === 'Published' || m.status === 'Approved'),
    [state.mcqs]
  );

  const answeredIds = useMemo(() => {
    const s = new Set<string>();
    for (const a of state.attempts) {
      for (const r of a.responses) {
        if (r.selectedIndex !== null) s.add(r.mcqId);
      }
    }
    return s;
  }, [state.attempts]);

  const incorrectIds = useMemo(() => {
    const lastResult = new Map<string, boolean>();
    const sorted = [...state.attempts].sort(
      (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
    );
    for (const a of sorted) {
      for (const r of a.responses) {
        lastResult.set(r.mcqId, r.isCorrect);
      }
    }
    const wrong = new Set<string>();
    lastResult.forEach((ok, id) => {
      if (!ok) wrong.add(id);
    });
    return wrong;
  }, [state.attempts]);

  const matchingPool = useMemo(() => {
    let list = publishedMcqs.filter((m) => m.subjectId === selectedSubjectId);
    if (selectedChapterId !== 'all') {
      list = list.filter((m) => m.chapterId === selectedChapterId);
    }
    if (difficultyFilter !== 'All') {
      list = list.filter((m) => m.difficulty === difficultyFilter);
    }
    if (subsetMode === 'unanswered') {
      list = list.filter((m) => !answeredIds.has(m.id));
    } else if (subsetMode === 'incorrect') {
      list = list.filter((m) => incorrectIds.has(m.id));
    }
    return list;
  }, [publishedMcqs, selectedSubjectId, selectedChapterId, difficultyFilter, subsetMode, answeredIds, incorrectIds]);

  const startSessionWithPool = (pool: McqItem[], mode: 'Practice' | 'Daily Quiz', limit: number) => {
    const copy = [...pool];
    if (subsetMode === 'random' || mode === 'Daily Quiz') {
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
    }
    const finalSet = limit === 0 ? copy : copy.slice(0, limit);
    if (finalSet.length === 0) return;

    setSessionQuestions(finalSet);
    setSessionMode(mode);
    setCurrentIndex(0);
    setAnswers({});
    setFlagged({});
    setStartedAt(Date.now());
    setSessionFinished(false);
    setSessionActive(true);
  };

  useEffect(() => {
    if (autoStartDaily && publishedMcqs.length > 0) {
      startSessionWithPool(publishedMcqs, 'Daily Quiz', 10);
      onDailyConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartDaily]);

  const currentQuestion = sessionQuestions[currentIndex];

  const handleSelectOption = (optionIndex: number) => {
    if (!currentQuestion || sessionFinished) return;
    if (instantFeedback && answers[currentQuestion.id] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIndex }));
  };

  const finishSession = () => {
    if (sessionQuestions.length === 0) return;
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    const responses = sessionQuestions.map((mcq) => {
      const picked = answers[mcq.id] ?? null;
      const isCorrect = picked === mcq.correctIndex;
      if (picked === null) unansweredCount += 1;
      else if (isCorrect) correctCount += 1;
      else incorrectCount += 1;
      return {
        mcqId: mcq.id,
        selectedIndex: picked,
        correctIndex: mcq.correctIndex,
        isCorrect,
      };
    });

    const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const percentage = Math.round((correctCount / sessionQuestions.length) * 100);
    const subjectTitle =
      state.subjects.find((s) => s.id === selectedSubjectId)?.title || 'Mixed DIT Subjects';
    const chapterTitle =
      selectedChapterId !== 'all'
        ? state.chapters.find((c) => c.id === selectedChapterId)?.title || 'Chapter'
        : 'All Chapters';

    const attempt: TestAttempt = {
      id: `att-${Date.now()}`,
      studentId: state.profile.id,
      studentName: state.profile.name,
      mode: sessionMode,
      title:
        sessionMode === 'Daily Quiz'
          ? 'Daily 10-Question Quiz'
          : `${subjectTitle} — ${chapterTitle}`,
      subjectId: sessionMode === 'Daily Quiz' ? sessionQuestions[0].subjectId : selectedSubjectId,
      chapterIds: Array.from(new Set(sessionQuestions.map((q) => q.chapterId))),
      startedAt: new Date(startedAt).toISOString(),
      submittedAt: new Date().toISOString(),
      durationSeconds: elapsedSeconds,
      totalQuestions: sessionQuestions.length,
      correctCount,
      incorrectCount,
      unansweredCount,
      obtainedMarks: correctCount,
      totalMarks: sessionQuestions.length,
      percentage,
      responses,
    };

    onSaveAttempt(attempt);
    setSessionFinished(true);
  };

  const handleExportPdf = (mode: 'questions_only' | 'with_answers' | 'answer_key_only') => {
    const subj = state.subjects.find((s) => s.id === selectedSubjectId);
    const ch = state.chapters.find((c) => c.id === selectedChapterId);
    const scheme = state.curriculumVersions.find((v) => v.status === 'Active');
    const items = sessionActive ? sessionQuestions : matchingPool;
    if (items.length === 0) return;

    exportMcqsToPdf({
      title: `${subj?.title ?? 'DIT Practice'} — Practice Set`,
      instituteName: state.profile.instituteName,
      subjectTitle: subj ? `${subj.code} ${subj.title}` : 'Mixed Subjects',
      chapterTitle: ch ? `Chapter ${ch.order}: ${ch.title}` : 'Selected Chapters',
      curriculumVersion: scheme?.name ?? 'Draft Scheme',
      mode,
      mcqs: items,
    });
  };

  useEffect(() => {
    if (!sessionActive || sessionFinished || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === '1' || key === 'a') handleSelectOption(0);
      else if (key === '2' || key === 'b') handleSelectOption(1);
      else if (key === '3' || key === 'c') handleSelectOption(2);
      else if (key === '4' || key === 'd') handleSelectOption(3);
      else if (key === 'arrowright' && currentIndex < sessionQuestions.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (key === 'arrowleft' && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (sessionActive && sessionFinished) {
    const correctCount = sessionQuestions.filter((q) => answers[q.id] === q.correctIndex).length;
    const unansweredCount = sessionQuestions.filter((q) => answers[q.id] === undefined).length;
    const incorrectCount = sessionQuestions.length - correctCount - unansweredCount;
    const pct = Math.round((correctCount / sessionQuestions.length) * 100);
    const wrongList = sessionQuestions.filter((q) => answers[q.id] !== q.correctIndex);

    return (
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <p className="text-xs font-medium text-slate-500">
            {sessionMode} completed · Saved to your history
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Session summary</h1>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Accuracy</p>
              <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-[#1B3B6F]">{pct}%</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Correct</p>
              <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-emerald-700">
                {correctCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Incorrect</p>
              <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-rose-700">
                {incorrectCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Unanswered</p>
              <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-slate-600">
                {unansweredCount}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {wrongList.length > 0 && (
              <button
                onClick={() => startSessionWithPool(wrongList, 'Practice', 0)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Retry {wrongList.length} missed question{wrongList.length === 1 ? '' : 's'}
              </button>
            )}
            <button
              onClick={() => handleExportPdf('with_answers')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export solved PDF
            </button>
            <button
              onClick={() => {
                setSessionActive(false);
                setSessionFinished(false);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              New practice setup
            </button>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {sessionQuestions.map((q, idx) => {
            const picked = answers[q.id];
            const isCorrect = picked === q.correctIndex;
            return (
              <div key={q.id} className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      Question {idx + 1} · {q.difficulty} · {q.topic}
                    </p>
                    <p className="mt-1.5 text-[15px] font-semibold text-slate-900">{q.question}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      isCorrect
                        ? 'text-emerald-700'
                        : picked === undefined
                        ? 'text-slate-500'
                        : 'text-rose-700'
                    }`}
                  >
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Correct
                      </>
                    ) : picked === undefined ? (
                      'Skipped'
                    ) : (
                      <>
                        <XCircle className="w-4 h-4" /> Incorrect
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const isAnswer = optIdx === q.correctIndex;
                    const isPickedWrong = picked === optIdx && !isAnswer;
                    return (
                      <div
                        key={optIdx}
                        className={`px-3.5 py-2.5 text-sm rounded-lg border ${
                          isAnswer
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                            : isPickedWrong
                            ? 'bg-rose-50 border-rose-300 text-rose-950'
                            : 'bg-slate-50/50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <span className="font-mono font-semibold mr-2">
                          {OPTION_LETTERS[optIdx]}.
                        </span>
                        {opt}
                        {isAnswer ? ' — Correct answer' : isPickedWrong ? ' — Your choice' : ''}
                      </div>
                    );
                  })}
                </div>

                <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                  <span className="font-semibold text-slate-800">Explanation:</span> {q.explanation}
                </p>
              </div>
            );
          })}
        </section>
      </div>
    );
  }

  if (sessionActive && currentQuestion) {
    const picked = answers[currentQuestion.id];
    const hasAnswered = picked !== undefined;
    const revealNow = instantFeedback && hasAnswered;
    const answeredCount = Object.keys(answers).length;
    const progressPct = Math.round(((currentIndex + 1) / sessionQuestions.length) * 100);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              {sessionMode} · Question {currentIndex + 1} of {sessionQuestions.length} ·{' '}
              {currentQuestion.difficulty} · {currentQuestion.topic}
            </p>
            <div className="mt-2 h-1.5 w-64 max-w-full bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1B3B6F] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() =>
                setFlagged((prev) => ({
                  ...prev,
                  [currentQuestion.id]: !prev[currentQuestion.id],
                }))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                flagged[currentQuestion.id]
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              {flagged[currentQuestion.id] ? 'Flagged' : 'Flag'}
            </button>
            <button
              onClick={finishSession}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
            >
              Finish &amp; view score
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-9 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
              {currentIndex + 1}. {currentQuestion.question}
            </h2>

            <div className="mt-6 space-y-3">
              {currentQuestion.options.map((option, optIdx) => {
                const isSelected = picked === optIdx;
                const isRight = optIdx === currentQuestion.correctIndex;
                let style =
                  'bg-white border-slate-200 text-slate-800 hover:border-[#1B3B6F] hover:bg-[#F7FAFE]';

                if (revealNow) {
                  if (isRight) {
                    style = 'bg-emerald-50 border-emerald-400 text-emerald-950 font-medium';
                  } else if (isSelected && !isRight) {
                    style = 'bg-rose-50 border-rose-400 text-rose-950';
                  } else {
                    style = 'bg-slate-50 border-slate-200 text-slate-500';
                  }
                } else if (isSelected) {
                  style = 'bg-[#EEF3FA] border-[#1B3B6F] text-[#0F172A] font-medium';
                }

                return (
                  <button
                    key={optIdx}
                    onClick={() => handleSelectOption(optIdx)}
                    className={`w-full text-left flex items-center justify-between gap-4 px-4 py-3.5 rounded-lg border transition-colors cursor-pointer ${style}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="font-mono text-sm font-semibold shrink-0 mt-0.5">
                        {OPTION_LETTERS[optIdx]}.
                      </span>
                      <span className="text-sm sm:text-[15px] leading-relaxed">{option}</span>
                    </div>
                    {revealNow && isRight && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                        <CheckCircle2 className="w-4 h-4" /> Correct
                      </span>
                    )}
                    {revealNow && isSelected && !isRight && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 shrink-0">
                        <XCircle className="w-4 h-4" /> Incorrect
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {revealNow && showExplanations && (
              <div className="mt-6 p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs font-semibold text-slate-700">Explanation</p>
                <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                  {currentQuestion.explanation}
                </p>
                <p className="mt-2 text-xs text-slate-500">Source: {currentQuestion.sourceRef}</p>
              </div>
            )}

            <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-between gap-4">
              <button
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Previous
              </button>

              <p className="hidden sm:block text-xs text-slate-500">
                Keyboard: 1–4 or A–D to answer, arrows to navigate
              </p>

              {currentIndex < sessionQuestions.length - 1 ? (
                <button
                  onClick={() => setCurrentIndex((i) => i + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
                >
                  Next
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={finishSession}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Submit session
                </button>
              )}
            </div>
          </section>

          <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-sm font-semibold text-slate-900">Question palette</p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {answeredCount} of {sessionQuestions.length} answered
            </p>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {sessionQuestions.map((q, idx) => {
                const ans = answers[q.id];
                const isCurrent = idx === currentIndex;
                const isFlag = flagged[q.id];
                let btnStyle = 'bg-slate-50 border-slate-200 text-slate-700';
                if (ans !== undefined) {
                  btnStyle = instantFeedback
                    ? ans === q.correctIndex
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-rose-50 border-rose-300 text-rose-800'
                    : 'bg-[#EEF3FA] border-[#1B3B6F]/40 text-[#1B3B6F]';
                }
                if (isFlag) btnStyle = 'bg-amber-50 border-amber-400 text-amber-900';
                if (isCurrent) btnStyle += ' ring-2 ring-[#1B3B6F] ring-offset-1';

                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-9 rounded-md border text-xs font-mono font-semibold tabular-nums cursor-pointer ${btnStyle}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 space-y-1.5 text-xs text-slate-500">
              <p>Amber outline: flagged for review</p>
              <button
                onClick={() => {
                  setSessionActive(false);
                  setSessionFinished(false);
                }}
                className="mt-3 text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Exit without saving
              </button>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chapter-wise practice</h1>
          <p className="mt-1 text-sm text-slate-600">
            Practice teacher-approved MCQs by chapter, difficulty, unanswered items, or previously missed questions.
          </p>
        </div>
        <button
          onClick={() => startSessionWithPool(publishedMcqs, 'Daily Quiz', 10)}
          className="px-4 py-2 text-sm font-medium text-[#1B3B6F] bg-white border border-slate-300 hover:bg-[#EEF3FA] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          Launch daily 10-MCQ mix
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Subject</span>
              <select
                value={selectedSubjectId}
                onChange={(e) => {
                  setSelectedSubjectId(e.target.value);
                  setSelectedChapterId('all');
                }}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]"
              >
                {activeSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    Year {sub.year} · Sem {sub.semester} — {sub.code} {sub.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Chapter</span>
              <select
                value={selectedChapterId}
                onChange={(e) => setSelectedChapterId(e.target.value)}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]"
              >
                <option value="all">All chapters in subject</option>
                {availableChapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    Ch {ch.order}: {ch.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Difficulty</span>
              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value as Difficulty | 'All')}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]"
              >
                <option value="All">All levels</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Question subset</span>
              <select
                value={subsetMode}
                onChange={(e) => setSubsetMode(e.target.value as SubsetMode)}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]"
              >
                <option value="all">All available</option>
                <option value="random">Randomized order</option>
                <option value="unanswered">Unanswered only</option>
                <option value="incorrect">Previously incorrect</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Session length</span>
              <select
                value={questionLimit}
                onChange={(e) => setQuestionLimit(Number(e.target.value))}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]"
              >
                <option value={10}>10 questions</option>
                <option value={20}>20 questions</option>
                <option value={50}>50 questions</option>
                <option value={0}>All matching ({matchingPool.length})</option>
              </select>
            </label>
          </div>

          <div className="pt-2 flex flex-wrap gap-6">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={instantFeedback}
                onChange={(e) => setInstantFeedback(e.target.checked)}
                className="rounded border-slate-300 text-[#1B3B6F] focus:ring-[#1B3B6F]"
              />
              Instant feedback after each answer
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showExplanations}
                onChange={(e) => setShowExplanations(e.target.checked)}
                className="rounded border-slate-300 text-[#1B3B6F] focus:ring-[#1B3B6F]"
              />
              Show explanations
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-slate-600 tabular-nums">
              <span className="font-semibold text-slate-900">{matchingPool.length}</span> approved
              MCQ{matchingPool.length === 1 ? '' : 's'} match your selection
            </p>
            <button
              onClick={() => startSessionWithPool(matchingPool, 'Practice', questionLimit)}
              disabled={matchingPool.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Start practice session
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Export selected set as PDF</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Download clean A4 PDF sheets including institute name, subject, chapter, date, and curriculum version.
          </p>
          <div className="space-y-2.5">
            <button
              onClick={() => handleExportPdf('questions_only')}
              disabled={matchingPool.length === 0}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Practice sheet (without answers)
              <Download className="w-3.5 h-3.5 text-slate-500" />
            </button>
            <button
              onClick={() => handleExportPdf('with_answers')}
              disabled={matchingPool.length === 0}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Solved guide (with explanations)
              <Download className="w-3.5 h-3.5 text-slate-500" />
            </button>
            <button
              onClick={() => handleExportPdf('answer_key_only')}
              disabled={matchingPool.length === 0}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Separate answer key PDF
              <Download className="w-3.5 h-3.5 text-slate-500" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
