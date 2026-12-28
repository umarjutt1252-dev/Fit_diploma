import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import type { AppState } from '../types';

interface AnalyticsViewProps {
  state: AppState;
  onStartChapterPractice: (subjectId: string, chapterId: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  state,
  onStartChapterPractice,
}) => {
  const isStaff = state.profile.role !== 'student';

  const topicStats = useMemo(() => {
    const map = new Map<
      string,
      { topic: string; subjectId: string; chapterId: string; chapterTitle: string; correct: number; total: number }
    >();
    for (const att of state.attempts) {
      for (const resp of att.responses) {
        const mcq = state.mcqs.find((m) => m.id === resp.mcqId);
        if (!mcq) continue;
        const ch = state.chapters.find((c) => c.id === mcq.chapterId);
        const key = `${mcq.chapterId}::${mcq.topic}`;
        const prev = map.get(key) ?? {
          topic: mcq.topic,
          subjectId: mcq.subjectId,
          chapterId: mcq.chapterId,
          chapterTitle: ch?.title ?? 'Chapter',
          correct: 0,
          total: 0,
        };
        prev.total += 1;
        if (resp.isCorrect) prev.correct += 1;
        map.set(key, prev);
      }
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        accuracy: Math.round((item.correct / item.total) * 100),
      }))
      .sort((a, b) => a.accuracy - b.accuracy);
  }, [state.attempts, state.mcqs, state.chapters]);

  const subjectChartData = useMemo(() => {
    return state.subjects
      .filter((s) => !s.archived)
      .map((subj) => {
        const relevantAttempts = state.attempts.filter((a) => a.subjectId === subj.id);
        const avg =
          relevantAttempts.length > 0
            ? Math.round(
                relevantAttempts.reduce((sum, a) => sum + a.percentage, 0) /
                  relevantAttempts.length
              )
            : 0;
        const bankApproved = state.mcqs.filter(
          (m) =>
            m.subjectId === subj.id &&
            (m.status === 'Approved' || m.status === 'Published')
        ).length;
        return {
          code: subj.code,
          title: subj.title,
          avgScore: avg,
          attempts: relevantAttempts.length,
          bankApproved,
        };
      });
  }, [state.subjects, state.attempts, state.mcqs]);

  const bankFunnel = useMemo(() => {
    const counts = { Draft: 0, 'In Review': 0, Approved: 0, Published: 0, Rejected: 0 };
    for (const m of state.mcqs) {
      counts[m.status] += 1;
    }
    return Object.entries(counts).map(([status, count]) => ({ status, count }));
  }, [state.mcqs]);

  const totalAnswered = state.attempts.reduce((s, a) => s + a.totalQuestions, 0);
  const totalCorrect = state.attempts.reduce((s, a) => s + a.correctCount, 0);
  const overallAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-slate-900">Results &amp; performance analytics</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review topic mastery and identify areas that may benefit from further practice — scores guide study priorities rather than judging ability.
        </p>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Questions answered</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {totalAnswered}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Overall accuracy</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#1B3B6F]">
            {overallAccuracy}%
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Completed sessions</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {state.attempts.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Topics practiced</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {topicStats.length}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            {isStaff ? 'Approved MCQ coverage by subject' : 'Average score by subject'}
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            {isStaff
              ? 'Total approved or published questions per subject'
              : 'Subjects without recorded attempts appear at 0%'}
          </p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="code"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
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
                />
                <Bar
                  dataKey={isStaff ? 'bankApproved' : 'avgScore'}
                  name={isStaff ? 'Approved MCQs' : 'Avg Score (%)'}
                  fill="#1B3B6F"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            {isStaff ? 'Question bank review funnel' : 'Areas for further practice'}
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            {isStaff
              ? 'All questions across chapters by approval status'
              : 'Lower-scoring topics appear first for quick targeted review'}
          </p>

          {isStaff ? (
            <div className="divide-y divide-slate-100">
              {bankFunnel.map((row) => (
                <div key={row.status} className="py-3 flex items-center justify-between text-sm">
                  <span className="text-slate-700 font-medium">{row.status}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {row.count}
                  </span>
                </div>
              ))}
              <p className="pt-4 text-xs text-slate-500 leading-relaxed">
                Class summaries aggregate anonymized performance metrics to protect individual student records.
              </p>
            </div>
          ) : topicStats.length === 0 ? (
            <p className="text-sm text-slate-500 py-8">Complete a practice quiz to see topic insights.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {topicStats.slice(0, 6).map((t) => (
                <div key={`${t.chapterId}-${t.topic}`} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{t.topic}</p>
                    <p className="text-xs text-slate-500 truncate">{t.chapterTitle}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-800">
                      {t.accuracy}%
                    </span>
                    <button
                      onClick={() => onStartChapterPractice(t.subjectId, t.chapterId)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B6F] hover:underline cursor-pointer"
                    >
                      Practice
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Topic Mastery Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Topic-level breakdown</h2>
        </div>
        {topicStats.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No topic data recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-6 py-3 font-semibold">Topic</th>
                  <th className="px-4 py-3 font-semibold">Chapter</th>
                  <th className="px-4 py-3 font-semibold text-right">Correct</th>
                  <th className="px-4 py-3 font-semibold text-right">Attempted</th>
                  <th className="px-6 py-3 font-semibold text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topicStats.map((item) => (
                  <tr key={`${item.chapterId}-${item.topic}`} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-medium text-slate-900">{item.topic}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.chapterTitle}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {item.correct}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {item.total}
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {item.accuracy}%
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
