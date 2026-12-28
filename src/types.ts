export type UserRole = 'student' | 'teacher' | 'institute_admin' | 'super_admin';

export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export type McqStatus = 'Draft' | 'In Review' | 'Approved' | 'Rejected' | 'Published';

export type AssistantLanguage = 'english' | 'urdu' | 'roman_urdu';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  rollNumber: string;
  instituteName: string;
  batch: string;
  year: 1 | 2;
  semester: 1 | 2 | 3 | 4;
  role: UserRole;
  isSignedIn: boolean;
}

export interface InstituteRecord {
  id: string;
  name: string;
  code: string;
  city: string;
  active: boolean;
}

export interface CurriculumVersion {
  id: string;
  name: string;
  sourceNote: string;
  effectiveDate: string;
  status: 'Active' | 'Draft' | 'Archived';
}

export interface Subject {
  id: string;
  code: string;
  title: string;
  year: 1 | 2;
  semester: 1 | 2 | 3 | 4;
  curriculumVersionId: string;
  archived?: boolean;
}

export interface Chapter {
  id: string;
  subjectId: string;
  order: number;
  title: string;
  topics: string[];
  learningOutcomes: string[];
  referenceText: string;
  targetMcqs: number;
  archived?: boolean;
}

export interface RevisionLog {
  at: string;
  by: string;
  action: string;
  note?: string;
}

export interface McqItem {
  id: string;
  subjectId: string;
  chapterId: string;
  topic: string;
  curriculumVersionId: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  difficulty: Difficulty;
  sourceRef: string;
  status: McqStatus;
  qualityFlags: string[];
  origin: 'Starter' | 'Teacher' | 'AI-Generated';
  createdAt: string;
  reviewerName?: string;
  revisions: RevisionLog[];
}

export interface StudyNote {
  id: string;
  chapterId: string;
  title: string;
  summary: string;
  definitions: { term: string; definition: string }[];
  checklist: string[];
  updatedAt: string;
  authorName: string;
}

export interface PastPaper {
  id: string;
  subjectId: string;
  yearLabel: string;
  paperType: 'Model Paper' | 'Past Paper';
  title: string;
  sourceNote: string;
  durationMinutes: number;
  totalMarks: number;
  sampleQuestions: string[];
  answerNotes: string;
  verifiedPermission: boolean;
}

export interface TestDefinition {
  id: string;
  title: string;
  kind: 'Online Test' | 'Mock Exam' | 'Daily Quiz';
  subjectId: string;
  chapterIds: string[];
  difficultyFilter: Difficulty | 'All';
  questionIds: string[];
  durationMinutes: number;
  totalMarks: number;
  attemptLimit: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  instantFeedback: boolean;
  available: boolean;
  createdBy: string;
  createdAt: string;
}

export interface AttemptResponse {
  mcqId: string;
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
}

export interface TestAttempt {
  id: string;
  studentId: string;
  studentName: string;
  mode: 'Practice' | 'Online Test' | 'Mock Exam' | 'Daily Quiz';
  testId?: string;
  title: string;
  subjectId: string;
  chapterIds: string[];
  startedAt: string;
  submittedAt: string;
  durationSeconds: number;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  responses: AttemptResponse[];
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'Material' | 'Test' | 'Result' | 'Announcement';
  createdAt: string;
  read: boolean;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  role: UserRole;
  action: string;
  target: string;
}

export interface AppState {
  profile: UserProfile;
  institutes: InstituteRecord[];
  curriculumVersions: CurriculumVersion[];
  subjects: Subject[];
  chapters: Chapter[];
  mcqs: McqItem[];
  notes: StudyNote[];
  pastPapers: PastPaper[];
  tests: TestDefinition[];
  attempts: TestAttempt[];
  notifications: NotificationItem[];
  auditLog: AuditEntry[];
  practiceStreakDays: number;
  lastPracticeDate: string | null;
  directoryUsers: {
    id: string;
    name: string;
    role: UserRole;
    rollOrDept: string;
    batch: string;
    status: 'Active' | 'Pending';
  }[];
}
