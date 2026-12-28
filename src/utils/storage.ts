import type { AppState } from '../types';
import { createSeedState } from '../data/seedData';

const STORAGE_KEY = 'dit_smartprep_state_v1';

export function loadAppState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeedState();
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const seed = createSeedState();
    return {
      ...seed,
      ...parsed,
      profile: { ...seed.profile, ...(parsed.profile ?? {}) },
      institutes: Array.isArray(parsed.institutes) ? parsed.institutes : seed.institutes,
      curriculumVersions: Array.isArray(parsed.curriculumVersions)
        ? parsed.curriculumVersions
        : seed.curriculumVersions,
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : seed.subjects,
      chapters: Array.isArray(parsed.chapters) ? parsed.chapters : seed.chapters,
      mcqs: Array.isArray(parsed.mcqs) ? parsed.mcqs : seed.mcqs,
      notes: Array.isArray(parsed.notes) ? parsed.notes : seed.notes,
      pastPapers: Array.isArray(parsed.pastPapers) ? parsed.pastPapers : seed.pastPapers,
      tests: Array.isArray(parsed.tests) ? parsed.tests : seed.tests,
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : seed.attempts,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : seed.notifications,
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : seed.auditLog,
      directoryUsers: Array.isArray(parsed.directoryUsers)
        ? parsed.directoryUsers
        : seed.directoryUsers,
    };
  } catch {
    return createSeedState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save state to localStorage:', err);
  }
}

export function resetAppState(): AppState {
  const seed = createSeedState();
  saveAppState(seed);
  return seed;
}

export function exportStateBackupJson(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dit-smartprep-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
