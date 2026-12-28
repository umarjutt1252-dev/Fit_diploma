import type { McqItem } from '../types';

export function normalizeStem(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'the', 'is', 'a', 'an', 'of', 'in', 'to', 'for', 'which', 'what', 'following',
  'are', 'and', 'or', 'on', 'with', 'that', 'this', 'by', 'from', 'used', 'can',
]);

export function tokenSet(text: string): Set<string> {
  return new Set(
    normalizeStem(text)
      .split(' ')
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
  );
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function evaluateMcqQuality(
  candidate: {
    id?: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    chapterId: string;
  },
  existingMcqs: McqItem[]
): string[] {
  const flags: string[] = [];
  const norm = normalizeStem(candidate.question);
  const tokens = tokenSet(candidate.question);

  if (!norm || norm.length < 18) {
    flags.push('Short or unclear question stem');
  }
  if (!Array.isArray(candidate.options) || candidate.options.length !== 4) {
    flags.push('Must contain exactly 4 options');
  } else {
    if (candidate.options.some((o) => !o || !o.trim())) {
      flags.push('Blank option detected');
    }
    const uniqueNorms = new Set(candidate.options.map((o) => normalizeStem(o)));
    if (uniqueNorms.size < candidate.options.length) {
      flags.push('Duplicate answer options detected');
    }
    if (
      candidate.options.some((o) =>
        /\b(all of the above|none of the above|both a and b|both b and c)\b/i.test(o)
      )
    ) {
      flags.push('Order-dependent option wording');
    }
  }
  if (candidate.correctIndex < 0 || candidate.correctIndex > 3) {
    flags.push('Invalid correct answer selection');
  }
  if (!candidate.explanation || candidate.explanation.trim().length < 12) {
    flags.push('Explanation is missing or too brief');
  }

  for (const existing of existingMcqs) {
    if (candidate.id && existing.id === candidate.id) continue;
    if (existing.chapterId !== candidate.chapterId) continue;
    const exNorm = normalizeStem(existing.question);
    if (norm && norm === exNorm) {
      flags.push('Exact duplicate in chapter bank');
      break;
    }
    if (jaccardSimilarity(tokens, tokenSet(existing.question)) >= 0.72) {
      flags.push('Near-duplicate wording in chapter bank');
      break;
    }
  }

  return flags;
}
