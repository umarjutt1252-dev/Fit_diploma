import React, { useMemo, useState } from 'react';
import { Archive, ArrowRight, BookOpen, FileText, Plus } from 'lucide-react';
import type { AppState, Chapter, PastPaper, StudyNote, Subject } from '../types';

interface CurriculumViewProps {
  state: AppState;
  onStartChapterPractice: (subjectId: string, chapterId: string) => void;
  onAddSubject: (subject: Subject) => void;
  onAddChapter: (chapter: Chapter) => void;
  onArchiveSubject: (id: string) => void;
  onAddNote: (note: StudyNote) => void;
  onAddPastPaper: (paper: PastPaper) => void;
}

export const CurriculumView: React.FC<CurriculumViewProps> = ({
  state,
  onStartChapterPractice,
  onAddSubject,
  onAddChapter,
  onArchiveSubject,
  onAddNote,
  onAddPastPaper,
}) => {
  const [subTab, setSubTab] = useState<'syllabus' | 'notes' | 'papers'>('syllabus');
  const [selectedSemester, setSelectedSemester] = useState<number>(0);
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [showAddChapterFor, setShowAddChapterFor] = useState<string | null>(null);
  const [showAddNote, setShowAddNote] = useState(false);
  const [showAddPaper, setShowAddPaper] = useState(false);

  // Add Subject form
  const [subjCode, setSubjCode] = useState('');
  const [subjTitle, setSubjTitle] = useState('');
  const [subjYear, setSubjYear] = useState<1 | 2>(1);
  const [subjSem, setSubjSem] = useState<1 | 2 | 3 | 4>(1);

  // Add Chapter form
  const [chTitle, setChTitle] = useState('');
  const [chTopics, setChTopics] = useState('');
  const [chRef, setChRef] = useState('');

  // Add Note form
  const [noteChapterId, setNoteChapterId] = useState(state.chapters[0]?.id || '');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSummary, setNoteSummary] = useState('');
  const [noteChecklist, setNoteChecklist] = useState('');

  // Add Past Paper form
  const [ppSubjectId, setPpSubjectId] = useState(state.subjects[0]?.id || '');
  const [ppTitle, setPpTitle] = useState('');
  const [ppYear, setPpYear] = useState('2025 Specimen');
  const [ppType, setPpType] = useState<'Model Paper' | 'Past Paper'>('Model Paper');
  const [ppQuestions, setPpQuestions] = useState('');
  const [ppAnswerNotes, setPpAnswerNotes] = useState('');

  const isAdmin =
    state.profile.role === 'institute_admin' || state.profile.role === 'super_admin';
  const isStaff = state.profile.role !== 'student';
  const activeScheme = state.curriculumVersions.find((v) => v.status === 'Active');

  const visibleSubjects = useMemo(() => {
    return state.subjects.filter((s) => {
      if (s.archived) return false;
      if (selectedSemester !== 0 && s.semester !== selectedSemester) return false;
      return true;
    });
  }, [state.subjects, selectedSemester]);

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjCode.trim() || !subjTitle.trim()) return;
    onAddSubject({
      id: `sub-${Date.now()}`,
      code: subjCode.trim().toUpperCase(),
      title: subjTitle.trim(),
      year: subjYear,
      semester: subjSem,
      curriculumVersionId: activeScheme?.id ?? 'cv-2026-draft',
    });
    setSubjCode('');
    setSubjTitle('');
    setShowAddSubject(false);
  };

  const handleCreateChapter = (e: React.FormEvent, subjectId: string) => {
    e.preventDefault();
    if (!chTitle.trim()) return;
    const count = state.chapters.filter((c) => c.subjectId === subjectId).length;
    onAddChapter({
      id: `ch-${Date.now()}`,
      subjectId,
      order: count + 1,
      title: chTitle.trim(),
      topics: chTopics
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      learningOutcomes: [],
      referenceText: chRef.trim(),
      targetMcqs: 200,
    });
    setChTitle('');
    setChTopics('');
    setChRef('');
    setShowAddChapterFor(null);
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteSummary.trim()) return;
    onAddNote({
      id: `note-${Date.now()}`,
      chapterId: noteChapterId,
      title: noteTitle.trim(),
      summary: noteSummary.trim(),
      definitions: [],
      checklist: noteChecklist
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
      authorName: state.profile.name,
    });
    setNoteTitle('');
    setNoteSummary('');
    setNoteChecklist('');
    setShowAddNote(false);
  };

  const handleCreatePaper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ppTitle.trim()) return;
    onAddPastPaper({
      id: `pp-${Date.now()}`,
      subjectId: ppSubjectId,
      yearLabel: ppYear.trim() || 'Reference',
      paperType: ppType,
      title: ppTitle.trim(),
      sourceNote: 'Added by faculty — verify distribution permission before wide sharing.',
      durationMinutes: 45,
      totalMarks: 25,
      sampleQuestions: ppQuestions
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      answerNotes: ppAnswerNotes.trim(),
      verifiedPermission: true,
    });
    setPpTitle('');
    setPpQuestions('');
    setPpAnswerNotes('');
    setShowAddPaper(false);
  };

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {activeScheme?.name ?? 'Configurable Scheme'} · Effective{' '}
            {activeScheme?.effectiveDate ?? 'TBD'}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Curriculum, notes &amp; past papers
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Structured DIT → Year → Semester → Subject → Chapter → Topic outline. Replace or edit entries to match the latest verified official PBTE scheme.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start lg:self-auto">
          {[
            { id: 'syllabus', label: 'Syllabus' },
            { id: 'notes', label: 'Study Notes' },
            { id: 'papers', label: 'Past & Model Papers' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id as 'syllabus' | 'notes' | 'papers')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {subTab === 'syllabus' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[0, 1, 2, 3, 4].map((sem) => (
                <button
                  key={sem}
                  onClick={() => setSelectedSemester(sem)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    selectedSemester === sem
                      ? 'bg-[#1B3B6F] border-[#1B3B6F] text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {sem === 0 ? 'All semesters' : `Semester ${sem}`}
                </button>
              ))}
            </div>

            {isAdmin && (
              <button
                onClick={() => setShowAddSubject((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add subject
              </button>
            )}
          </div>

          {isAdmin && showAddSubject && (
            <form
              onSubmit={handleCreateSubject}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
            >
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Code</span>
                <input
                  required
                  value={subjCode}
                  onChange={(e) => setSubjCode(e.target.value)}
                  placeholder="DIT-204"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Subject title</span>
                <input
                  required
                  value={subjTitle}
                  onChange={(e) => setSubjTitle(e.target.value)}
                  placeholder="e.g., E-Commerce & Digital Skills"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Year / Sem</span>
                <div className="mt-1 flex gap-2">
                  <select
                    value={subjYear}
                    onChange={(e) => setSubjYear(Number(e.target.value) as 1 | 2)}
                    className="w-1/2 px-2 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value={1}>Y1</option>
                    <option value={2}>Y2</option>
                  </select>
                  <select
                    value={subjSem}
                    onChange={(e) => setSubjSem(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="w-1/2 px-2 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value={1}>S1</option>
                    <option value={2}>S2</option>
                    <option value={3}>S3</option>
                    <option value={4}>S4</option>
                  </select>
                </div>
              </label>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] rounded-lg hover:bg-[#142D57] cursor-pointer"
              >
                Save
              </button>
            </form>
          )}

          <div className="space-y-4">
            {visibleSubjects.map((subject) => {
              const chapters = state.chapters
                .filter((c) => c.subjectId === subject.id && !c.archived)
                .sort((a, b) => a.order - b.order);

              return (
                <article
                  key={subject.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        Year {subject.year} · Semester {subject.semester} · {subject.code}
                      </p>
                      <h2 className="text-base font-semibold text-slate-900">{subject.title}</h2>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            setShowAddChapterFor(
                              showAddChapterFor === subject.id ? null : subject.id
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add chapter
                        </button>
                        <button
                          onClick={() => onArchiveSubject(subject.id)}
                          title="Archive subject"
                          className="p-1.5 text-slate-400 hover:text-slate-800 cursor-pointer"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {showAddChapterFor === subject.id && (
                    <form
                      onSubmit={(e) => handleCreateChapter(e, subject.id)}
                      className="p-5 bg-slate-50 border-b border-slate-200 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          required
                          value={chTitle}
                          onChange={(e) => setChTitle(e.target.value)}
                          placeholder="Chapter title"
                          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                        <input
                          value={chTopics}
                          onChange={(e) => setChTopics(e.target.value)}
                          placeholder="Topics (comma separated)"
                          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={chRef}
                        onChange={(e) => setChRef(e.target.value)}
                        placeholder="Approved reference excerpt or summary for AI generation & study assistant"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B3B6F] rounded-lg cursor-pointer"
                      >
                        Save chapter
                      </button>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100">
                    {chapters.map((ch) => {
                      const pubCount = state.mcqs.filter(
                        (m) =>
                          m.chapterId === ch.id &&
                          (m.status === 'Approved' || m.status === 'Published')
                      ).length;
                      return (
                        <div
                          key={ch.id}
                          className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              Chapter {ch.order}: {ch.title}
                            </p>
                            {ch.topics.length > 0 && (
                              <p className="mt-1 text-xs text-slate-600">
                                Topics: {ch.topics.join(' · ')}
                              </p>
                            )}
                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                              {pubCount} / {ch.targetMcqs} approved MCQs
                            </p>
                          </div>
                          <button
                            onClick={() => onStartChapterPractice(subject.id, ch.id)}
                            disabled={pubCount === 0}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1B3B6F] bg-white border border-slate-300 hover:bg-[#EEF3FA] rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                          >
                            Practice
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'notes' && (
        <div className="space-y-4">
          {isStaff && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowAddNote((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add study note
              </button>
            </div>
          )}

          {isStaff && showAddNote && (
            <form
              onSubmit={handleCreateNote}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={noteChapterId}
                  onChange={(e) => setNoteChapterId(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {state.chapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      Ch {c.order}: {c.title}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <textarea
                rows={3}
                required
                value={noteSummary}
                onChange={(e) => setNoteSummary(e.target.value)}
                placeholder="Chapter summary and key points"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                value={noteChecklist}
                onChange={(e) => setNoteChecklist(e.target.value)}
                placeholder="Revision checklist items (one per line)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] rounded-lg cursor-pointer"
              >
                Publish note
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {state.notes.map((note) => {
              const ch = state.chapters.find((c) => c.id === note.chapterId);
              const subj = state.subjects.find((s) => s.id === ch?.subjectId);
              return (
                <article
                  key={note.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {subj?.code ?? 'DIT'} · {ch?.title ?? 'Chapter'} · By {note.authorName}
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-slate-900 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#1B3B6F] shrink-0" />
                      {note.title}
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">{note.summary}</p>
                  </div>

                  {note.definitions.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <p className="text-xs font-semibold text-slate-800">Key definitions</p>
                      <dl className="space-y-1.5 text-xs">
                        {note.definitions.map((d) => (
                          <div key={d.term}>
                            <dt className="inline font-semibold text-slate-900">{d.term}: </dt>
                            <dd className="inline text-slate-600">{d.definition}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  {note.checklist.length > 0 && (
                    <div className="pt-3 border-t border-slate-100">
                      <p className="text-xs font-semibold text-slate-800 mb-1.5">Revision checklist</p>
                      <ul className="space-y-1 text-xs text-slate-600 list-disc list-inside">
                        {note.checklist.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'papers' && (
        <div className="space-y-4">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 leading-relaxed">
            Original and reference model papers listed below are kept strictly separated from AI-generated practice questions. Upload or share past papers only where copyright and institute permissions allow.
          </div>

          {isStaff && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowAddPaper((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add model / past paper
              </button>
            </div>
          )}

          {isStaff && showAddPaper && (
            <form
              onSubmit={handleCreatePaper}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={ppSubjectId}
                  onChange={(e) => setPpSubjectId(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {state.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.title}
                    </option>
                  ))}
                </select>
                <select
                  value={ppType}
                  onChange={(e) => setPpType(e.target.value as 'Model Paper' | 'Past Paper')}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Model Paper">Model Paper</option>
                  <option value="Past Paper">Past Paper</option>
                </select>
                <input
                  value={ppYear}
                  onChange={(e) => setPpYear(e.target.value)}
                  placeholder="Year / label (e.g., 2025)"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <input
                required
                value={ppTitle}
                onChange={(e) => setPpTitle(e.target.value)}
                placeholder="Paper title"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={3}
                value={ppQuestions}
                onChange={(e) => setPpQuestions(e.target.value)}
                placeholder="Key paper questions (one per line)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                value={ppAnswerNotes}
                onChange={(e) => setPpAnswerNotes(e.target.value)}
                placeholder="Teacher-prepared solution notes / marking hint"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] rounded-lg cursor-pointer"
              >
                Save reference paper
              </button>
            </form>
          )}

          <div className="space-y-4">
            {state.pastPapers.map((paper) => {
              const subj = state.subjects.find((s) => s.id === paper.subjectId);
              return (
                <article
                  key={paper.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {paper.paperType} · {paper.yearLabel} · {subj?.code ?? 'DIT'} ·{' '}
                      {paper.durationMinutes} min · {paper.totalMarks} marks
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-slate-900 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#1B3B6F]" />
                      {paper.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">{paper.sourceNote}</p>
                  </div>
                  {paper.sampleQuestions.length > 0 && (
                    <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-800 pt-2">
                      {paper.sampleQuestions.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ol>
                  )}
                  {paper.answerNotes && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Teacher key: </span>
                      {paper.answerNotes}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
