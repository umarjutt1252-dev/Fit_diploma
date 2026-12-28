import React, { useMemo, useState } from 'react';
import { Loader2, Send, Trash2 } from 'lucide-react';
import type { AppState, AssistantLanguage } from '../types';

interface StudyAssistantViewProps {
  state: AppState;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: AssistantLanguage;
  grounded?: boolean;
}

export const StudyAssistantView: React.FC<StudyAssistantViewProps> = ({ state }) => {
  const [subjectId, setSubjectId] = useState(state.subjects[0]?.id || '');
  const chapters = useMemo(
    () =>
      state.chapters
        .filter((c) => c.subjectId === subjectId && !c.archived)
        .sort((a, b) => a.order - b.order),
    [state.chapters, subjectId]
  );
  const [chapterId, setChapterId] = useState(chapters[0]?.id || '');
  const [language, setLanguage] = useState<AssistantLanguage>('english');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const activeSubject = state.subjects.find((s) => s.id === subjectId);
  const activeChapter = state.chapters.find((c) => c.id === chapterId) ?? chapters[0];

  const chapterNotesText = useMemo(() => {
    if (!activeChapter) return '';
    const notesForCh = state.notes.filter((n) => n.chapterId === activeChapter.id);
    const noteText = notesForCh
      .map(
        (n) =>
          `${n.title}\n${n.summary}\n${n.definitions
            .map((d) => `${d.term}: ${d.definition}`)
            .join('\n')}`
      )
      .join('\n\n');
    return [activeChapter.referenceText, noteText].filter(Boolean).join('\n\n');
  }, [activeChapter, state.notes]);

  const askAssistant = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || !activeSubject || !activeChapter || loading) return;

    const userMsg: ChatMessage = {
      id: `m-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      language,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const resp = await fetch('/api/ai/study-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectTitle: activeSubject.title,
          chapterTitle: activeChapter.title,
          chapterNotes: chapterNotesText,
          language,
          question: trimmed,
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not reach the study assistant.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `m-a-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          language,
          grounded: Boolean(data.groundedInNotes),
        },
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    'Summarize this chapter in simple bullet points.',
    'List the most important definitions with examples.',
    'Explain key differences students commonly confuse in this chapter.',
    'Suggest 5 revision topics to review before a mock exam.',
  ];

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI study assistant</h1>
          <p className="mt-1 text-sm text-slate-600">
            Get grounded explanations, chapter summaries, and definitions in simple English, Urdu, or Roman Urdu.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start lg:self-auto">
          {[
            { id: 'english', label: 'English' },
            { id: 'roman_urdu', label: 'Roman Urdu' },
            { id: 'urdu', label: 'اردو' },
          ].map((lang) => (
            <button
              key={lang.id}
              onClick={() => setLanguage(lang.id as AssistantLanguage)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === lang.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Context sidebar */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Active subject</span>
            <select
              value={subjectId}
              onChange={(e) => {
                const next = e.target.value;
                setSubjectId(next);
                const first = state.chapters.find((c) => c.subjectId === next && !c.archived);
                setChapterId(first?.id || '');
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
            <span className="text-xs font-semibold text-slate-700">Active chapter</span>
            <select
              value={activeChapter?.id || ''}
              onChange={(e) => setChapterId(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Ch {c.order}: {c.title}
                </option>
              ))}
            </select>
          </label>

          <div className="pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700 mb-2">Quick revision prompts</p>
            <div className="space-y-2">
              {quickPrompts.map((p) => (
                <button
                  key={p}
                  onClick={() => askAssistant(p)}
                  disabled={loading}
                  className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-[#EEF3FA] hover:text-[#1B3B6F] border border-slate-200 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed pt-2 border-t border-slate-100">
            Grounded using attached chapter notes ({chapterNotesText.length} chars). When a question goes beyond the notes, the assistant states that explicitly.
          </p>
        </aside>

        {/* Chat area */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[520px]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {activeSubject?.title} · {activeChapter?.title}
              </p>
              <p className="text-[11px] text-slate-500">
                Response language:{' '}
                {language === 'urdu'
                  ? 'Urdu (اردو)'
                  : language === 'roman_urdu'
                  ? 'Roman Urdu'
                  : 'Simple English'}
              </p>
            </div>
            {messages.length > 0 && (
              <button
                onClick={() => setMessages([])}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[460px]">
            {messages.length === 0 ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6">
                <p className="text-sm font-semibold text-slate-800">
                  Ask a question about {activeChapter?.title ?? 'your selected chapter'}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 max-w-md leading-relaxed">
                  Try asking for a definition, a side-by-side comparison (like RAM vs ROM or Switch vs Router), or an explanation in Urdu or Roman Urdu.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#1B3B6F] text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    } ${msg.role === 'assistant' && msg.language === 'urdu' ? 'urdu-text text-[15px]' : ''}`}
                  >
                    {msg.content}
                    {msg.role === 'assistant' && (
                      <p className="mt-2 pt-2 border-t border-slate-200/80 text-[11px] text-slate-500 not-italic text-left font-sans">
                        {msg.grounded
                          ? 'Referenced attached chapter notes'
                          : 'General DIT syllabus knowledge (no chapter notes attached)'}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#1B3B6F]" />
                Preparing explanation...
              </div>
            )}

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                {error}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askAssistant(input);
            }}
            className="p-4 border-t border-slate-200 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === 'roman_urdu'
                  ? 'Apna sawal yahan likhein (e.g., RAM aur ROM mein kya farq hai?)...'
                  : language === 'urdu'
                  ? 'اپنا سوال یہاں لکھیں...'
                  : 'Ask a concept question, definition, or example...'
              }
              className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
