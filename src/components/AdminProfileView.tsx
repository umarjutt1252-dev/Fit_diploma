import React, { useState } from 'react';
import { Download, ExternalLink, RotateCcw } from 'lucide-react';
import type { AppState, CurriculumVersion, UserProfile, UserRole } from '../types';
import { exportStateBackupJson } from '../utils/storage';

interface AdminProfileViewProps {
  state: AppState;
  onUpdateProfile: (profile: UserProfile) => void;
  onAddCurriculumVersion: (cv: CurriculumVersion) => void;
  onResetDemoData: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Student',
  teacher: 'Teacher',
  institute_admin: 'Institute Admin',
  super_admin: 'Platform Super Admin',
};

export const AdminProfileView: React.FC<AdminProfileViewProps> = ({
  state,
  onUpdateProfile,
  onAddCurriculumVersion,
  onResetDemoData,
}) => {
  const [form, setForm] = useState<UserProfile>(state.profile);
  const [savedMsg, setSavedMsg] = useState(false);

  const [cvName, setCvName] = useState('');
  const [cvNote, setCvNote] = useState('');

  const isAdmin =
    state.profile.role === 'institute_admin' || state.profile.role === 'super_admin';

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(form);
    setSavedMsg(true);
    window.setTimeout(() => setSavedMsg(false), 2500);
  };

  const handleRoleSwitch = (role: UserRole) => {
    const next = { ...state.profile, role };
    setForm(next);
    onUpdateProfile(next);
  };

  const handleAddScheme = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cvName.trim()) return;
    onAddCurriculumVersion({
      id: `cv-${Date.now()}`,
      name: cvName.trim(),
      sourceNote: cvNote.trim() || 'Added manually by administrator.',
      effectiveDate: new Date().toISOString().slice(0, 10),
      status: 'Draft',
    });
    setCvName('');
    setCvNote('');
  };

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Profile &amp; administration</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage learner profile details, institute PDF header info, role permissions, curriculum versions, and local data backup.
          </p>
        </div>
        <a
          href="/assets/aistudio/DIT_Smart_Learning_System_Project_Proposal_eb071fdc.pdf"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1B3B6F] bg-white border border-slate-300 hover:bg-[#EEF3FA] rounded-lg whitespace-nowrap shrink-0"
        >
          View Project Proposal PDF
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </section>

      {/* Role Switcher */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Active role workspace</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Preview role-based access control locally. Data is stored in your browser.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
            <button
              key={role}
              onClick={() => handleRoleSwitch(role)}
              className={`px-3.5 py-2.5 text-xs font-semibold rounded-lg border text-center transition-colors cursor-pointer ${
                state.profile.role === role
                  ? 'bg-[#1B3B6F] border-[#1B3B6F] text-white'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {ROLE_LABELS[role]}
            </button>
          ))}
        </div>
      </section>

      {/* Profile form */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Account &amp; institute profile</h2>
          {savedMsg && <span className="text-xs font-medium text-emerald-700">Saved</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Full name</span>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Roll number</span>
            <input
              value={form.rollNumber}
              onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
              className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700">
              Institute name (printed on exported PDFs)
            </span>
            <input
              value={form.instituteName}
              onChange={(e) => setForm({ ...form, instituteName: e.target.value })}
              className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Batch / class</span>
            <input
              value={form.batch}
              onChange={(e) => setForm({ ...form, batch: e.target.value })}
              className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Year</span>
            <select
              value={form.year}
              onChange={(e) => setForm({ ...form, year: Number(e.target.value) as 1 | 2 })}
              className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value={1}>Year 1</option>
              <option value={2}>Year 2</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Semester</span>
            <select
              value={form.semester}
              onChange={(e) =>
                setForm({ ...form, semester: Number(e.target.value) as 1 | 2 | 3 | 4 })
              }
              className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value={1}>Semester 1</option>
              <option value={2}>Semester 2</option>
              <option value={3}>Semester 3</option>
              <option value={4}>Semester 4</option>
            </select>
          </label>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-[#1B3B6F] hover:bg-[#142D57] rounded-lg cursor-pointer"
          >
            Save profile
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportStateBackupJson(state)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON backup
            </button>
            <button
              type="button"
              onClick={onResetDemoData}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset sample data
            </button>
          </div>
        </div>
      </form>

      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Curriculum versions</h2>
            <div className="divide-y divide-slate-100">
              {state.curriculumVersions.map((cv) => (
                <div key={cv.id} className="py-3">
                  <p className="text-sm font-semibold text-slate-900">
                    {cv.name} · <span className="font-normal text-xs text-slate-500">{cv.status}</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{cv.sourceNote}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Effective {cv.effectiveDate}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddScheme} className="pt-3 border-t border-slate-100 space-y-2.5">
              <input
                required
                value={cvName}
                onChange={(e) => setCvName(e.target.value)}
                placeholder="New scheme version name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                value={cvNote}
                onChange={(e) => setCvNote(e.target.value)}
                placeholder="Official source reference note"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1B3B6F] rounded-lg cursor-pointer"
              >
                Add curriculum version
              </button>
            </form>
          </section>

          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">User directory &amp; audit log</h2>
            </div>
            <div className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto">
              {state.directoryUsers.map((u) => (
                <div key={u.id} className="px-6 py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{u.name}</p>
                    <p className="text-slate-500">
                      {ROLE_LABELS[u.role]} · {u.rollOrDept}
                    </p>
                  </div>
                  <span className="text-slate-600">{u.status}</span>
                </div>
              ))}
            </div>
            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-700 mb-2">Recent governance activity</p>
              <div className="space-y-1.5 text-[11px] text-slate-600 max-h-[120px] overflow-y-auto">
                {state.auditLog.slice(0, 6).map((log) => (
                  <p key={log.id}>
                    <span className="font-semibold text-slate-800">{log.actor}</span> — {log.action}{' '}
                    ({log.target})
                  </p>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
