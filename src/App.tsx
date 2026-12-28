/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Settings,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type {
  AppState,
  Chapter,
  CurriculumVersion,
  McqItem,
  McqStatus,
  PastPaper,
  StudyNote,
  Subject,
  TestAttempt,
  TestDefinition,
  UserProfile,
  UserRole,
} from './types';
import { loadAppState, resetAppState, saveAppState } from './utils/storage';
import { DashboardView } from './components/DashboardView';
import { PracticeView } from './components/PracticeView';
import { TestsView } from './components/TestsView';
import { TeacherStudioView } from './components/TeacherStudioView';
import { CurriculumView } from './components/CurriculumView';
import { StudyAssistantView } from './components/StudyAssistantView';
import { AnalyticsView } from './components/AnalyticsView';
import { AdminProfileView } from './components/AdminProfileView';

type ViewId =
  | 'dashboard'
  | 'practice'
  | 'tests'
  | 'curriculum'
  | 'assistant'
  | 'analytics'
  | 'studio'
  | 'admin';

const ROLE_DISPLAY: Record<UserRole, string> = {
  student: 'Student',
  teacher: 'Teacher',
  institute_admin: 'Institute Admin',
  super_admin: 'Super Admin',
};

const NAV_ITEMS: {
  id: ViewId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  staffOnly?: boolean;
}[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'practice', label: 'Chapter Practice', icon: Target },
  { id: 'tests', label: 'Tests & Mocks', icon: ClipboardCheck },
  { id: 'curriculum', label: 'Syllabus & Notes', icon: BookOpen },
  { id: 'assistant', label: 'AI Study Assistant', icon: MessageSquare },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'studio', label: 'Teacher MCQ Studio', icon: Sparkles, staffOnly: true },
  { id: 'admin', label: 'Profile & Admin', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeView, setActiveView] = useState<ViewId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Navigation context for deep-linking straight to a chapter
  const [practiceContext, setPracticeContext] = useState<{
    subjectId?: string;
    chapterId?: string;
    autoDaily?: boolean;
  }>({});

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const isStaff = state.profile.role !== 'student';
  const pendingDraftCount = state.mcqs.filter(
    (m) => m.status === 'Draft' || m.status === 'In Review'
  ).length;

  const appendAudit = (prev: AppState, action: string, target: string) => [
    {
      id: `aud-${Date.now()}`,
      at: new Date().toISOString(),
      actor: prev.profile.name,
      role: prev.profile.role,
      action,
      target,
    },
    ...prev.auditLog.slice(0, 49),
  ];

  const handleNavigate = (view: string) => {
    const target = view as ViewId;
    if (target === 'studio' && !isStaff) {
      setActiveView('dashboard');
      return;
    }
    setActiveView(target);
    setMobileMenuOpen(false);
  };

  const handleStartChapterPractice = (subjectId: string, chapterId: string) => {
    setPracticeContext({ subjectId, chapterId, autoDaily: false });
    setActiveView('practice');
    setMobileMenuOpen(false);
  };

  const handleStartDailyQuiz = () => {
    setPracticeContext({ autoDaily: true });
    setActiveView('practice');
    setMobileMenuOpen(false);
  };

  const handleSaveAttempt = (attempt: TestAttempt) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      let nextStreak = prev.practiceStreakDays;
      if (prev.lastPracticeDate === today) {
        nextStreak = prev.practiceStreakDays;
      } else if (prev.lastPracticeDate === yesterday) {
        nextStreak = prev.practiceStreakDays + 1;
      } else {
        nextStreak = 1;
      }

      const notif =
        attempt.mode === 'Online Test' || attempt.mode === 'Mock Exam'
          ? [
              {
                id: `notif-${Date.now()}`,
                title: `Result recorded: ${attempt.percentage}%`,
                message: `${attempt.title} — ${attempt.obtainedMarks}/${attempt.totalMarks} marks.`,
                type: 'Result' as const,
                createdAt: new Date().toISOString(),
                read: false,
              },
              ...prev.notifications,
            ]
          : prev.notifications;

      return {
        ...prev,
        attempts: [attempt, ...prev.attempts],
        notifications: notif,
        practiceStreakDays: nextStreak,
        lastPracticeDate: today,
      };
    });
  };

  const handleCreateTest = (test: TestDefinition) => {
    setState((prev) => ({
      ...prev,
      tests: [test, ...prev.tests],
      notifications: [
        {
          id: `notif-${Date.now()}`,
          title: `New ${test.kind} published`,
          message: `${test.title} (${test.questionIds.length} questions, ${test.durationMinutes} min).`,
          type: 'Test',
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
      auditLog: appendAudit(prev, `Created ${test.kind}`, test.title),
    }));
  };

  const handleDeleteTest = (id: string) => {
    setState((prev) => ({
      ...prev,
      tests: prev.tests.filter((t) => t.id !== id),
      auditLog: appendAudit(prev, 'Deleted test', id),
    }));
  };

  const handleToggleTestAvailability = (id: string) => {
    setState((prev) => ({
      ...prev,
      tests: prev.tests.map((t) => (t.id === id ? { ...t, available: !t.available } : t)),
    }));
  };

  const handleAddMcqs = (items: McqItem[], auditLabel: string) => {
    setState((prev) => ({
      ...prev,
      mcqs: [...items, ...prev.mcqs],
      auditLog: appendAudit(prev, 'Added MCQs', auditLabel),
    }));
  };

  const handleUpdateMcq = (updated: McqItem, auditAction: string) => {
    setState((prev) => ({
      ...prev,
      mcqs: prev.mcqs.map((m) => (m.id === updated.id ? updated : m)),
      auditLog: appendAudit(prev, auditAction, updated.id),
    }));
  };

  const handleBulkStatusChange = (ids: string[], status: McqStatus) => {
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      mcqs: prev.mcqs.map((m) =>
        idSet.has(m.id)
          ? {
              ...m,
              status,
              reviewerName: prev.profile.name,
              revisions: [
                ...m.revisions,
                { at: nowIso, by: prev.profile.name, action: `Bulk set to ${status}` },
              ],
            }
          : m
      ),
      auditLog: appendAudit(prev, `Bulk set to ${status}`, `${ids.length} questions`),
    }));
  };

  const handleDeleteMcq = (id: string) => {
    setState((prev) => ({
      ...prev,
      mcqs: prev.mcqs.filter((m) => m.id !== id),
      auditLog: appendAudit(prev, 'Deleted MCQ', id),
    }));
  };

  const handleAddSubject = (subject: Subject) => {
    setState((prev) => ({
      ...prev,
      subjects: [...prev.subjects, subject],
      auditLog: appendAudit(prev, 'Added subject', `${subject.code} ${subject.title}`),
    }));
  };

  const handleAddChapter = (chapter: Chapter) => {
    setState((prev) => ({
      ...prev,
      chapters: [...prev.chapters, chapter],
      auditLog: appendAudit(prev, 'Added chapter', chapter.title),
    }));
  };

  const handleArchiveSubject = (id: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === id ? { ...s, archived: true } : s)),
      auditLog: appendAudit(prev, 'Archived subject', id),
    }));
  };

  const handleAddNote = (note: StudyNote) => {
    setState((prev) => ({
      ...prev,
      notes: [note, ...prev.notes],
      notifications: [
        {
          id: `notif-${Date.now()}`,
          title: 'New study notes added',
          message: note.title,
          type: 'Material',
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
      auditLog: appendAudit(prev, 'Published study note', note.title),
    }));
  };

  const handleAddPastPaper = (paper: PastPaper) => {
    setState((prev) => ({
      ...prev,
      pastPapers: [paper, ...prev.pastPapers],
      auditLog: appendAudit(prev, 'Added reference paper', paper.title),
    }));
  };

  const handleUpdateProfile = (profile: UserProfile) => {
    setState((prev) => {
      const roleChanged = prev.profile.role !== profile.role;
      return {
        ...prev,
        profile,
        auditLog: roleChanged
          ? appendAudit(prev, 'Switched workspace role', ROLE_DISPLAY[profile.role])
          : prev.auditLog,
      };
    });
    if (profile.role === 'student' && activeView === 'studio') {
      setActiveView('dashboard');
    }
  };

  const handleAddCurriculumVersion = (cv: CurriculumVersion) => {
    setState((prev) => ({
      ...prev,
      curriculumVersions: [cv, ...prev.curriculumVersions],
      auditLog: appendAudit(prev, 'Added curriculum version', cv.name),
    }));
  };

  const handleMarkNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const handleMarkAllRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const handleResetDemo = () => {
    const fresh = resetAppState();
    setState(fresh);
    setActiveView('dashboard');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeView);

  const visibleNav = NAV_ITEMS.filter((item) => !item.staffOnly || isStaff);

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-slate-900 flex">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between shrink-0">
          <button
            onClick={() => handleNavigate('dashboard')}
            className="text-left cursor-pointer"
          >
            <span className="font-display text-lg font-bold tracking-tight text-[#1B3B6F] whitespace-nowrap">
              DIT SmartPrep
            </span>
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#EEF3FA] text-[#1B3B6F] font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'studio' && pendingDraftCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#1B3B6F]">
                    {pendingDraftCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2 shrink-0">
          <p className="text-xs font-semibold text-slate-900 truncate">{state.profile.name}</p>
          <p className="text-[11px] text-slate-500 truncate">
            {ROLE_DISPLAY[state.profile.role]} · {state.profile.rollNumber}
          </p>
          <button
            onClick={() => handleNavigate('admin')}
            className="w-full mt-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
          >
            Switch role / settings
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-6 sticky top-0 z-20 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span className="hidden sm:inline whitespace-nowrap">DIT SmartPrep</span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {activeNavMeta?.label ?? 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-slate-500 whitespace-nowrap">
              {ROLE_DISPLAY[state.profile.role]} view
            </span>
            {isStaff ? (
              <button
                onClick={() => handleNavigate('studio')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Generate MCQs
              </button>
            ) : (
              <button
                onClick={handleStartDailyQuiz}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Daily quiz
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 py-7 sm:py-8">
          {activeView === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={handleNavigate}
              onStartDailyQuiz={handleStartDailyQuiz}
              onStartChapterPractice={handleStartChapterPractice}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllRead}
            />
          )}

          {activeView === 'practice' && (
            <PracticeView
              state={state}
              initialSubjectId={practiceContext.subjectId}
              initialChapterId={practiceContext.chapterId}
              autoStartDaily={practiceContext.autoDaily}
              onDailyConsumed={() => setPracticeContext({})}
              onSaveAttempt={handleSaveAttempt}
            />
          )}

          {activeView === 'tests' && (
            <TestsView
              state={state}
              onSaveAttempt={handleSaveAttempt}
              onCreateTest={handleCreateTest}
              onDeleteTest={handleDeleteTest}
              onToggleTestAvailability={handleToggleTestAvailability}
            />
          )}

          {activeView === 'curriculum' && (
            <CurriculumView
              state={state}
              onStartChapterPractice={handleStartChapterPractice}
              onAddSubject={handleAddSubject}
              onAddChapter={handleAddChapter}
              onArchiveSubject={handleArchiveSubject}
              onAddNote={handleAddNote}
              onAddPastPaper={handleAddPastPaper}
            />
          )}

          {activeView === 'assistant' && <StudyAssistantView state={state} />}

          {activeView === 'analytics' && (
            <AnalyticsView
              state={state}
              onStartChapterPractice={handleStartChapterPractice}
            />
          )}

          {activeView === 'studio' && (
            <TeacherStudioView
              state={state}
              onAddMcqs={handleAddMcqs}
              onUpdateMcq={handleUpdateMcq}
              onBulkStatusChange={handleBulkStatusChange}
              onDeleteMcq={handleDeleteMcq}
            />
          )}

          {activeView === 'admin' && (
            <AdminProfileView
              state={state}
              onUpdateProfile={handleUpdateProfile}
              onAddCurriculumVersion={handleAddCurriculumVersion}
              onResetDemoData={handleResetDemo}
            />
          )}
        </main>
      </div>
    </div>
  );
}
