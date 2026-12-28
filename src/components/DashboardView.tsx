import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCheck,
  Clock,
  FileText,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { AppState } from '../types';

interface DashboardViewProps {
  state: AppState;
  onNavigate: (view: string) => void;
  onStartDailyQuiz: () => void;
  onStartChapterPractice: (subjectId: string, chapterId: string) => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  onNavigate,
  onStartDailyQuiz,
  onStartChapterPractice,
  onMarkNotificationRead,
  onMarkAllRead,
}) => {
  const publishedMcqs = useMemo(
    () => state.mcqs.filter((m) => m.status === 'Published' || m.status === 'Approved'),
    [state.mcqs]
  );
  const pendingReviewCount = useMemo(
    () => state.mcqs.filter((m) => m.status === 'Draft' || m.status === 'In Review').length,
    [state.mcqs]
  );

  const averageScore = useMemo(() => {
    if (state.attempts.length === 0) return 0;
    const sum = state.attempts.reduce((acc, a) => acc + a.percentage, 0);
    return Math.round(sum / state.attempts.length);
  }, [state.attempts]);

  const testsCompleted = useMemo(
    () => state.attempts.filter((a) => a.mode === 'Online Test' || a.mode === 'Mock Exam').length,
    [state.attempts]
  );

  const chartData = useMemo(() => {
    return [...state.attempts]
      .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime())
      .slice(-8)
      .map((a, idx) => ({
        label: `#${idx + 1}`,
        title: a.title,
        score: a.percentage,
        date: new Date(a.submittedAt).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
        }),
      }));
  }, [state.attempts]);

  const recommendedChapters = useMemo(() => {
    const scoresByChapter = new Map<string, { correct: number; total: number }>();
    for (const att of state.attempts) {
      for (const resp of att.responses) {
        const mcq = state.mcqs.find((m) => m.id === resp.mcqId);
        if (!mcq) continue;
        const curr = scoresByChapter.get(mcq.chapterId) ?? { correct: 0, total: 0 };
        curr.total += 1;
        if (resp.isCorrect) curr.correct += 1;
        scoresByChapter.set(mcq.chapterId, curr);
      }
    }

    return state.chapters
      .filter((ch) => !ch.archived)
      .map((ch) => {
        const stats = scoresByChapter.get(ch.id);
        const subject = state.subjects.find((s) => s.id === ch.subjectId);
        const available = publishedMcqs.filter((m) => m.chapterId === ch.id).length;
        const accuracy = stats && stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : null;
        return { ch, subject, available, accuracy, attempted: stats?.total ?? 0 };
      })
      .filter((item) => item.available > 0)
      .sort((a, b) => {
        if (a.accuracy === null && b.accuracy === null) return b.available - a.available;
        if (a.accuracy === null) return 1;
        if (b.accuracy === null) return -1;
        return a.accuracy - b.accuracy;
      })
      .slice(0, 4);
  }, [state.attempts, state.chapters, state.mcqs, state.subjects, publishedMcqs]);

  const activeScheme = state.curriculumVersions.find((v) => v.status === 'Active');
  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const isStaff = state.profile.role !== 'student';

  return (
    <div className="space-y-8">
      {/* Header banner */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5 pb-6 border-b border-slate-200">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500">
            Year {state.profile.year} · Semester {state.profile.semester} · {state.profile.batch}
          </p>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Welcome back, {state.profile.name.split(' ')[0]}
          </h1>
          <p className="mt-2 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
            Prepare with structured chapter-wise MCQs, timed mock exams, revision notes, and multilingual concept explanations.
            {activeScheme ? ` Active scheme: ${activeScheme.name}.` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            onClick={onStartDailyQuiz}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Target className="w-4 h-4" />
            Daily 10-Question Quiz
          </button>
          {isStaff ? (
            <button
              onClick={() => onNavigate('studio')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1B3B6F] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              MCQ Studio ({pendingReviewCount} to review)
            </button>
          ) : (
            <button
              onClick={() => onNavigate('tests')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              Timed Mock Exams
            </button>
          )}
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total attempts</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {state.attempts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {testsCompleted} graded test{testsCompleted === 1 ? '' : 's'} completed
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Average score</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {averageScore}%
          </p>
          <p className="mt-1 text-xs text-slate-500">Across recorded sessions</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Approved MCQ bank</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {publishedMcqs.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Across {state.subjects.filter((s) => !s.archived).length} subjects
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Personal streak</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {state.practiceStreakDays} {state.practiceStreakDays === 1 ? 'day' : 'days'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Private study consistency</p>
        </div>
      </section>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Progress Chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Score progress</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Recent practice sessions and timed assessments
              </p>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-[#1B3B6F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View full analytics
            </button>
          </div>

          {chartData.length > 0 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1B3B6F" stopOpacity={0.16} />
                      <stop offset="95%" stopColor="#1B3B6F" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value) => [`${value ?? 0}%`, 'Score']}
                    labelFormatter={(_label, payload) =>
                      payload?.[0]?.payload?.title ?? ''
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#1B3B6F"
                    strokeWidth={2}
                    fill="url(#scoreFill)"
                    activeDot={{ r: 5, fill: '#1B3B6F' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[220px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700">No attempts recorded yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Complete a chapter practice set or daily quiz to start tracking progress over time.
              </p>
              <button
                onClick={() => onNavigate('practice')}
                className="mt-4 px-3.5 py-2 text-xs font-medium text-white bg-[#1B3B6F] rounded-lg hover:bg-[#142D57] cursor-pointer"
              >
                Start First Practice
              </button>
            </div>
          )}
        </section>

        {/* Notifications & Updates */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Notifications</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {unreadCount} unread update{unreadCount === 1 ? '' : 's'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B6F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {state.notifications.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className={`py-3.5 flex items-start justify-between gap-3 ${
                  item.read ? 'opacity-75' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    {item.type} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                    })}
                    {!item.read ? ' · New' : ''}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{item.message}</p>
                </div>
                {!item.read && (
                  <button
                    onClick={() => onMarkNotificationRead(item.id)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0 pt-4 cursor-pointer"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recommended Further Practice */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Suggested chapters for further practice
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Based on recent quiz accuracy to guide revision — lower scores simply highlight topics worth revisiting.
            </p>
          </div>
          <button
            onClick={() => onNavigate('practice')}
            className="text-xs font-medium text-[#1B3B6F] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            Browse all chapters
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {recommendedChapters.map(({ ch, subject, available, accuracy, attempted }) => (
            <div
              key={ch.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  {subject?.code} · {subject?.title} · Chapter {ch.order}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">{ch.title}</p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {available} approved MCQs ·{' '}
                  {accuracy !== null
                    ? `${accuracy}% accuracy (${attempted} answered)`
                    : 'Not practiced yet'}
                </p>
              </div>
              <button
                onClick={() => onStartChapterPractice(ch.subjectId, ch.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1B3B6F] bg-white border border-slate-300 hover:bg-[#EEF3FA] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                Practice chapter
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Secondary Quick Access Links */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigate('curriculum')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer group"
        >
          <BookOpen className="w-5 h-5 text-[#1B3B6F]" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-[#1B3B6F]">
            Notes &amp; past papers
          </h3>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Read chapter summaries, revision checklists, key definitions, and authorized model papers.
          </p>
        </button>

        <button
          onClick={() => onNavigate('assistant')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer group"
        >
          <Sparkles className="w-5 h-5 text-[#1B3B6F]" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-[#1B3B6F]">
            AI study assistant
          </h3>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Ask for simple definitions, summaries, and comparisons in English, Urdu, or Roman Urdu.
          </p>
        </button>

        <button
          onClick={() => onNavigate('tests')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer group"
        >
          <FileText className="w-5 h-5 text-[#1B3B6F]" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-[#1B3B6F]">
            Printable PDF packs
          </h3>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Export question sheets with or without answers, separate answer keys, and mock exam papers.
          </p>
        </button>
      </section>

      <footer className="pt-4 border-t border-slate-200 text-xs text-slate-500">
        Independent DIT learning and exam preparation platform. Not an official PBTE portal; confirm the latest applicable scheme, subject list, and paper pattern against official PBTE publications.
      </footer>
    </div>
  );
};
