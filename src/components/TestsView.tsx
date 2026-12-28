import React, { useMemo, useState, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  AppState,
  Difficulty,
  McqItem,
  TestAttempt,
  TestDefinition,
} from '../types';
import { exportMcqsToPdf } from '../utils/pdfExport';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface TestsViewProps {
  state: AppState;
  onSaveAttempt: (attempt: TestAttempt) => void;
  onCreateTest: (test: TestDefinition) => void;
  onDeleteTest: (id: string) => void;
  onToggleTestAvailability: (id: string) => void;
}

interface ShuffledQuestion {
  mcq: McqItem;
  optionOrder: number[]; // original option indices in displayed order
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const TestsView: React.FC<TestsViewProps> = ({
  state,
  onSaveAttempt,
  onCreateTest,
  onDeleteTest,
  onToggleTestAvailability,
}) => {
  const isStaff = state.profile.role !== 'student';
  const [showBuilder, setShowBuilder] = useState(false);

  // Active exam state
  const [activeTest, setActiveTest] = useState<TestDefinition | null>(null);
  const [shuffledSet, setShuffledSet] = useState<ShuffledQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({}); // maps mcqId -> originalOptionIndex
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [examStartedAt, setExamStartedAt] = useState(0);
  const [finishedAttempt, setFinishedAttempt] = useState<TestAttempt | null>(null);

  // Builder state
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'Online Test' | 'Mock Exam'>('Online Test');
  const [subjectId, setSubjectId] = useState(state.subjects[0]?.id || '');
  const [chapterId, setChapterId] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState<Difficulty | 'All'>('All');
  const [questionCount, setQuestionCount] = useState(10);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [attemptLimit, setAttemptLimit] = useState(3);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);

  const approvedMcqs = useMemo(
    () => state.mcqs.filter((m) => m.status === 'Published' || m.status === 'Approved'),
    [state.mcqs]
  );

  const builderMatchingMcqs = useMemo(() => {
    return approvedMcqs.filter((m) => {
      if (m.subjectId !== subjectId) return false;
      if (chapterId !== 'all' && m.chapterId !== chapterId) return false;
      if (difficultyFilter !== 'All' && m.difficulty !== difficultyFilter) return false;
      return true;
    });
  }, [approvedMcqs, subjectId, chapterId, difficultyFilter]);

  const submitExam = () => {
    if (!activeTest || shuffledSet.length === 0) return;
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    const responses = shuffledSet.map(({ mcq }) => {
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

    const elapsedSeconds = Math.max(1, Math.round((Date.now() - examStartedAt) / 1000));
    const marksPerQuestion = activeTest.totalMarks / Math.max(1, shuffledSet.length);
    const obtainedMarks = Number((correctCount * marksPerQuestion).toFixed(1));
    const percentage = Math.round((correctCount / shuffledSet.length) * 100);

    const attempt: TestAttempt = {
      id: `att-test-${Date.now()}`,
      studentId: state.profile.id,
      studentName: state.profile.name,
      mode: activeTest.kind === 'Mock Exam' ? 'Mock Exam' : 'Online Test',
      testId: activeTest.id,
      title: activeTest.title,
      subjectId: activeTest.subjectId,
      chapterIds: activeTest.chapterIds,
      startedAt: new Date(examStartedAt).toISOString(),
      submittedAt: new Date().toISOString(),
      durationSeconds: elapsedSeconds,
      totalQuestions: shuffledSet.length,
      correctCount,
      incorrectCount,
      unansweredCount,
      obtainedMarks,
      totalMarks: activeTest.totalMarks,
      percentage,
      responses,
    };

    onSaveAttempt(attempt);
    setFinishedAttempt(attempt);
    setActiveTest(null);
  };

  useEffect(() => {
    if (!activeTest) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeTest]);

  useEffect(() => {
    if (activeTest && secondsLeft === 0 && examStartedAt > 0) {
      submitExam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  const startTest = (test: TestDefinition) => {
    const mcqs = test.questionIds
      .map((id) => state.mcqs.find((m) => m.id === id))
      .filter((m): m is McqItem => Boolean(m));
    if (mcqs.length === 0) return;

    const ordered = test.shuffleQuestions ? shuffleArray(mcqs) : mcqs;
    const prepared: ShuffledQuestion[] = ordered.map((mcq) => ({
      mcq,
      optionOrder: test.shuffleOptions ? shuffleArray([0, 1, 2, 3]) : [0, 1, 2, 3],
    }));

    setFinishedAttempt(null);
    setShuffledSet(prepared);
    setAnswers({});
    setCurrentIdx(0);
    setExamStartedAt(Date.now());
    setSecondsLeft(test.durationMinutes * 60);
    setActiveTest(test);
  };

  const handleExportTestPaper = (test: TestDefinition, includeAnswers: boolean) => {
    const mcqs = test.questionIds
      .map((id) => state.mcqs.find((m) => m.id === id))
      .filter((m): m is McqItem => Boolean(m));
    const subj = state.subjects.find((s) => s.id === test.subjectId);
    const scheme = state.curriculumVersions.find((v) => v.status === 'Active');

    exportMcqsToPdf({
      title: test.title,
      instituteName: state.profile.instituteName,
      subjectTitle: subj ? `${subj.code} ${subj.title}` : 'DIT Assessment',
      chapterTitle: `${test.kind} · ${mcqs.length} questions`,
      curriculumVersion: scheme?.name ?? 'Draft Scheme',
      mode: includeAnswers ? 'answer_key_only' : 'exam_paper',
      durationMinutes: test.durationMinutes,
      totalMarks: test.totalMarks,
      mcqs,
    });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || builderMatchingMcqs.length === 0) return;
    const chosen = builderMatchingMcqs.slice(0, questionCount);
    const newTest: TestDefinition = {
      id: `test-${Date.now()}`,
      title: title.trim(),
      kind,
      subjectId,
      chapterIds: Array.from(new Set(chosen.map((m) => m.chapterId))),
      difficultyFilter,
      questionIds: chosen.map((m) => m.id),
      durationMinutes,
      totalMarks: chosen.length,
      attemptLimit,
      shuffleQuestions,
      shuffleOptions,
      instantFeedback: false,
      available: true,
      createdBy: state.profile.name,
      createdAt: new Date().toISOString(),
    };
    onCreateTest(newTest);
    setTitle('');
    setShowBuilder(false);
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (activeTest && shuffledSet[currentIdx]) {
    const item = shuffledSet[currentIdx];
    const pickedOrig = answers[item.mcq.id];
    const answeredCount = Object.keys(answers).length;
    const lowTime = secondsLeft <= 60;

    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">
              {activeTest.kind} · Question {currentIdx + 1} of {shuffledSet.length}
            </p>
            <h1 className="text-base font-bold text-slate-900 truncate">{activeTest.title}</h1>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 font-mono text-base font-semibold tabular-nums ${
                lowTime ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatTimer(secondsLeft)}
            </div>
            <button
              onClick={submitExam}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
            >
              Submit test
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-9 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <p className="text-xs text-slate-500">
              {item.mcq.difficulty} · {item.mcq.topic}
            </p>
            <h2 className="mt-2 text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
              {currentIdx + 1}. {item.mcq.question}
            </h2>

            <div className="mt-6 space-y-3">
              {item.optionOrder.map((origIdx, displayIdx) => {
                const isSelected = pickedOrig === origIdx;
                return (
                  <button
                    key={origIdx}
                    onClick={() =>
                      setAnswers((prev) => ({ ...prev, [item.mcq.id]: origIdx }))
                    }
                    className={`w-full text-left flex items-start gap-3 px-4 py-3.5 rounded-lg border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EEF3FA] border-[#1B3B6F] text-slate-900 font-medium'
                        : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-mono text-sm font-semibold mt-0.5">
                      {OPTION_LETTERS[displayIdx]}.
                    </span>
                    <span className="text-sm sm:text-[15px] leading-relaxed">
                      {item.mcq.options[origIdx]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-between gap-4">
              <button
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                disabled={currentIdx === 0}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              {currentIdx < shuffledSet.length - 1 ? (
                <button
                  onClick={() => setCurrentIdx((i) => i + 1)}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
                >
                  Next question
                </button>
              ) : (
                <button
                  onClick={submitExam}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Finish &amp; grade
                </button>
              )}
            </div>
          </section>

          <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-sm font-semibold text-slate-900">Progress</p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {answeredCount} of {shuffledSet.length} answered
            </p>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {shuffledSet.map(({ mcq }, idx) => {
                const answered = answers[mcq.id] !== undefined;
                return (
                  <button
                    key={mcq.id}
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-md border text-xs font-mono font-semibold cursor-pointer ${
                      answered
                        ? 'bg-[#EEF3FA] border-[#1B3B6F]/50 text-[#1B3B6F]'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    } ${idx === currentIdx ? 'ring-2 ring-[#1B3B6F] ring-offset-1' : ''}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  if (finishedAttempt) {
    return (
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <p className="text-xs text-slate-500">
            {finishedAttempt.mode} result · Automatically graded
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{finishedAttempt.title}</h1>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-4 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Obtained marks</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {finishedAttempt.obtainedMarks} / {finishedAttempt.totalMarks}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Percentage</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1B3B6F]">
                {finishedAttempt.percentage}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Correct</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {finishedAttempt.correctCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Incorrect</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-700">
                {finishedAttempt.incorrectCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Time taken</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-800">
                {formatTimer(finishedAttempt.durationSeconds)}
              </p>
            </div>
          </div>

          <button
            onClick={() => setFinishedAttempt(null)}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
          >
            Back to tests &amp; mock exams
          </button>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {finishedAttempt.responses.map((resp, idx) => {
            const mcq = state.mcqs.find((m) => m.id === resp.mcqId);
            if (!mcq) return null;
            return (
              <div key={mcq.id} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <p className="text-sm font-semibold text-slate-900">
                    {idx + 1}. {mcq.question}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      resp.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {resp.isCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4" />{' '}
                        {resp.selectedIndex === null ? 'Unanswered' : 'Incorrect'}
                      </>
                    )}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  Correct option:{' '}
                  <span className="font-semibold text-emerald-800">
                    {OPTION_LETTERS[mcq.correctIndex]}. {mcq.options[mcq.correctIndex]}
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-500">{mcq.explanation}</p>
              </div>
            );
          })}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Online tests &amp; mock exams</h1>
          <p className="mt-1 text-sm text-slate-600">
            Attempt timed exams built strictly from teacher-approved questions or export printable exam papers.
          </p>
        </div>
        {isStaff && (
          <button
            onClick={() => setShowBuilder((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {showBuilder ? 'Close builder' : 'Create test / mock exam'}
          </button>
        )}
      </section>

      {isStaff && showBuilder && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Create new assessment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Assessment title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Operating Systems — Midterm Mock"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Type</span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as 'Online Test' | 'Mock Exam')}
                className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="Online Test">Online Test</option>
                <option value="Mock Exam">Mock Exam</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Subject</span>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setChapterId('all');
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
              <span className="text-xs font-semibold text-slate-700">Chapter scope</span>
              <select
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">All chapters</option>
                {state.chapters
                  .filter((c) => c.subjectId === subjectId && !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      Ch {c.order}: {c.title}
                    </option>
                  ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Difficulty</span>
              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value as Difficulty | 'All')}
                className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="All">All levels</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                Questions (max {builderMatchingMcqs.length})
              </span>
              <input
                type="number"
                min={1}
                max={Math.max(1, builderMatchingMcqs.length)}
                value={Math.min(questionCount, Math.max(1, builderMatchingMcqs.length))}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Duration (minutes)</span>
              <input
                type="number"
                min={2}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Attempt limit</span>
              <input
                type="number"
                min={1}
                max={20}
                value={attemptLimit}
                onChange={(e) => setAttemptLimit(Number(e.target.value))}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
              />
              Shuffle questions
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
              />
              Shuffle options
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
            <p className="text-xs text-slate-500 tabular-nums">
              {builderMatchingMcqs.length} approved question{builderMatchingMcqs.length === 1 ? '' : 's'} available
            </p>
            <button
              type="submit"
              disabled={builderMatchingMcqs.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Publish test
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {state.tests
          .filter((t) => isStaff || t.available)
          .map((test) => {
            const subj = state.subjects.find((s) => s.id === test.subjectId);
            const usedAttempts = state.attempts.filter((a) => a.testId === test.id).length;
            const limitReached = !isStaff && usedAttempts >= test.attemptLimit;

            return (
              <article
                key={test.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <p className="text-xs text-slate-500">
                    {test.kind} · {subj?.code ?? 'DIT'} · {test.available ? 'Open' : 'Hidden'}
                  </p>
                  <h2 className="mt-1.5 text-lg font-semibold text-slate-900">{test.title}</h2>
                  <p className="mt-2 text-xs text-slate-600 tabular-nums">
                    {test.questionIds.length} questions · {test.durationMinutes} min ·{' '}
                    {test.totalMarks} marks · Attempts used: {usedAttempts}/{test.attemptLimit}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {test.shuffleQuestions ? 'Questions shuffled' : 'Fixed order'} ·{' '}
                    {test.shuffleOptions ? 'Options shuffled' : 'Fixed options'} · By {test.createdBy}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    onClick={() => startTest(test)}
                    disabled={limitReached || test.questionIds.length === 0}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    {limitReached ? 'Attempt limit reached' : 'Start timed test'}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleExportTestPaper(test, false)}
                      title="Export exam paper PDF"
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Paper
                    </button>
                    <button
                      onClick={() => handleExportTestPaper(test, true)}
                      title="Export answer key PDF"
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Key
                    </button>
                    {isStaff && (
                      <>
                        <button
                          onClick={() => onToggleTestAvailability(test.id)}
                          className="px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          {test.available ? 'Hide' : 'Open'}
                        </button>
                        <button
                          onClick={() => onDeleteTest(test.id)}
                          aria-label="Delete test"
                          className="p-2 text-slate-500 hover:text-rose-700 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
      </div>

      {/* Attempt history */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Recent test &amp; practice history</h2>
        </div>
        {state.attempts.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No attempts recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-6 py-3 font-semibold">Session</th>
                  <th className="px-4 py-3 font-semibold">Mode</th>
                  <th className="px-4 py-3 font-semibold text-right">Marks</th>
                  <th className="px-4 py-3 font-semibold text-right">Score</th>
                  <th className="px-6 py-3 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.attempts.slice(0, 10).map((att) => (
                  <tr key={att.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-medium text-slate-900">{att.title}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{att.mode}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {att.obtainedMarks} / {att.totalMarks}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {att.percentage}%
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs text-slate-500 tabular-nums">
                      {new Date(att.submittedAt).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
