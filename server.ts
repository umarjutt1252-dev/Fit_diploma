import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '15mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeStem(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(text: string): Set<string> {
  const stopWords = new Set([
    'the', 'is', 'a', 'an', 'of', 'in', 'to', 'for', 'which', 'what', 'following',
    'are', 'and', 'or', 'on', 'with', 'that', 'this', 'by', 'from', 'used', 'can',
  ]);
  return new Set(
    normalizeStem(text)
      .split(' ')
      .filter((w) => w.length > 2 && !stopWords.has(w))
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const generateMcqsSchema = z.object({
  subjectTitle: z.string().min(1).max(200),
  chapterTitle: z.string().min(1).max(200),
  curriculumVersion: z.string().max(100).optional().default('Draft Scheme'),
  topics: z.array(z.string().max(150)).max(50).optional().default([]),
  sourceText: z.string().max(120000).optional().default(''),
  sourceRef: z.string().max(200).optional().default('Teacher source material'),
  easyCount: z.number().int().min(0).max(25).default(3),
  mediumCount: z.number().int().min(0).max(25).default(5),
  hardCount: z.number().int().min(0).max(25).default(2),
  existingStems: z.array(z.string().max(600)).max(250).optional().default([]),
  fileBase64: z.string().max(14_000_000).optional(),
  fileMimeType: z.string().max(100).optional(),
  fileName: z.string().max(200).optional(),
});

const studyAssistantSchema = z.object({
  subjectTitle: z.string().min(1).max(200),
  chapterTitle: z.string().min(1).max(200),
  chapterNotes: z.string().max(60000).optional().default(''),
  language: z.enum(['english', 'urdu', 'roman_urdu']).default('english'),
  question: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(12)
    .optional()
    .default([]),
});

interface GeneratedMcqRaw {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  sourceRef: string;
}

function runQualityChecks(
  item: GeneratedMcqRaw,
  seenNormalized: Set<string>,
  seenTokens: Set<string>[]
): string[] {
  const flags: string[] = [];
  const norm = normalizeStem(item.question || '');
  const tokens = tokenSet(item.question || '');

  if (!norm || norm.length < 18) {
    flags.push('Short or unclear question stem');
  }
  if (!Array.isArray(item.options) || item.options.length !== 4) {
    flags.push('Must contain exactly 4 answer options');
  } else {
    const emptyOpt = item.options.some((opt) => !opt || opt.trim().length === 0);
    if (emptyOpt) flags.push('One or more answer options are blank');
    const uniqueOpts = new Set(item.options.map((o) => normalizeStem(o)));
    if (uniqueOpts.size < item.options.length) {
      flags.push('Duplicate answer options detected');
    }
    const comboOpt = item.options.some((o) =>
      /\b(all of the above|none of the above|both a and b|both b and c)\b/i.test(o)
    );
    if (comboOpt) {
      flags.push('Option references order (check before shuffling)');
    }
  }
  if (typeof item.correctIndex !== 'number' || item.correctIndex < 0 || item.correctIndex > 3) {
    flags.push('Invalid correct option index');
  }
  if (!item.explanation || item.explanation.trim().length < 12) {
    flags.push('Explanation is missing or too brief');
  }
  if (seenNormalized.has(norm)) {
    flags.push('Exact duplicate question detected');
  } else {
    for (const prevTokens of seenTokens) {
      if (jaccardSimilarity(tokens, prevTokens) >= 0.72) {
        flags.push('Near-duplicate wording detected');
        break;
      }
    }
  }

  seenNormalized.add(norm);
  seenTokens.push(tokens);
  return flags;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'dit-smartprep' });
});

app.post('/api/ai/generate-mcqs', async (req: Request, res: Response) => {
  const parsed = generateMcqsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request payload.', details: parsed.error.flatten() });
    return;
  }

  const {
    subjectTitle,
    chapterTitle,
    curriculumVersion,
    topics,
    sourceText,
    sourceRef,
    easyCount,
    mediumCount,
    hardCount,
    existingStems,
    fileBase64,
    fileMimeType,
    fileName,
  } = parsed.data;

  const totalCount = easyCount + mediumCount + hardCount;
  if (totalCount === 0 || totalCount > 30) {
    res.status(400).json({ error: 'Request between 1 and 30 MCQs per generation batch.' });
    return;
  }

  const allowedUploadTypes = new Set(['application/pdf', 'text/plain', 'text/markdown']);
  if (fileBase64 && fileMimeType && !allowedUploadTypes.has(fileMimeType)) {
    res.status(400).json({ error: 'Only PDF, TXT, and Markdown files are supported.' });
    return;
  }

  try {
    const ai = getGeminiClient();

    const avoidList =
      existingStems.length > 0
        ? `\nAvoid repeating or paraphrasing any of these existing questions:\n${existingStems
            .slice(-60)
            .map((s, i) => `${i + 1}. ${s}`)
            .join('\n')}`
        : '';

    const topicListText =
      topics.length > 0 ? topics.join(', ') : `Core concepts of ${chapterTitle}`;

    const promptText = [
      `Generate exactly ${totalCount} distinct, high-quality, syllabus-aligned Multiple Choice Questions (MCQs) for Diploma in Information Technology (DIT) students.`,
      `Subject: ${subjectTitle}`,
      `Chapter: ${chapterTitle}`,
      `Curriculum Reference: ${curriculumVersion}`,
      `Target Topics: ${topicListText}`,
      `Required Difficulty Breakdown:`,
      `- Easy (definitions, basic facts, introductory understanding): ${easyCount}`,
      `- Medium (conceptual understanding, routine application): ${mediumCount}`,
      `- Hard (deeper understanding, interpretation, troubleshooting, problem solving): ${hardCount}`,
      `Source Citation Label: ${sourceRef}${fileName ? ` (${fileName})` : ''}`,
      sourceText.trim()
        ? `\nApproved Source Material Text:\n"""\n${sourceText.slice(0, 60000)}\n"""`
        : '\nUse verified standard DIT textbook knowledge for this chapter (note in sourceRef if not directly excerpted from uploaded notes).',
      avoidList,
      `\nStrict Quality Rules:`,
      `- Each MCQ must have exactly 4 plausible, unambiguous options (no "A.", "B." prefixes inside the option text).`,
      `- Avoid "All of the above" / "None of the above" / "Both A and B" so options can be shuffled cleanly.`,
      `- Exactly one option is correct (correctIndex 0, 1, 2, or 3).`,
      `- Provide a clear, concise educational explanation (1-2 sentences) teaching the student why the answer is right.`,
      `- Stay strictly aligned to ${chapterTitle}.`,
    ].join('\n');

    const inputContent =
      fileBase64 && fileMimeType === 'application/pdf'
        ? [
            {
              type: 'document' as const,
              mime_type: 'application/pdf',
              data: fileBase64,
            },
            {
              type: 'text' as const,
              text: promptText,
            },
          ]
        : promptText;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an experienced technical education examiner preparing draft multiple-choice questions for two-year Diploma in Information Technology (DIT) students. Every generated question is marked as a draft for teacher review before publication. Return clean, accurate, well-structured JSON only.',
      input: inputContent,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string', description: 'Clear MCQ question stem.' },
                  options: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Exactly 4 distinct answer options without letter prefixes.',
                  },
                  correctIndex: {
                    type: 'integer',
                    description: 'Zero-based index (0, 1, 2, or 3) of the single correct option.',
                  },
                  explanation: {
                    type: 'string',
                    description: 'Concise 1-2 sentence explanation for learners.',
                  },
                  topic: { type: 'string', description: 'Specific topic within the chapter.' },
                  difficulty: {
                    type: 'string',
                    enum: ['Easy', 'Medium', 'Hard'],
                  },
                  sourceRef: {
                    type: 'string',
                    description: 'Brief section/page/source citation.',
                  },
                },
                required: [
                  'question',
                  'options',
                  'correctIndex',
                  'explanation',
                  'topic',
                  'difficulty',
                  'sourceRef',
                ],
              },
            },
            sourceCoverageNote: {
              type: 'string',
              description:
                'Brief note on whether the source material was sufficient for this batch.',
            },
          },
          required: ['questions', 'sourceCoverageNote'],
        },
      },
    });

    const rawText = interaction.output_text?.trim() || '{}';
    let parsedJson: { questions?: GeneratedMcqRaw[]; sourceCoverageNote?: string };
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      res.status(502).json({
        error: 'The AI response could not be parsed as valid JSON. Please retry with a smaller batch.',
      });
      return;
    }

    const generated = Array.isArray(parsedJson.questions) ? parsedJson.questions : [];
    const seenNormalized = new Set(existingStems.map((s) => normalizeStem(s)));
    const seenTokens = existingStems.map((s) => tokenSet(s));

    const checkedQuestions = generated.map((item) => {
      const cleanedOptions = Array.isArray(item.options)
        ? item.options.slice(0, 4).map((o) => String(o).replace(/^[A-Da-d][).:\-]\s+/, '').trim())
        : ['', '', '', ''];
      while (cleanedOptions.length < 4) cleanedOptions.push('');

      const normalizedItem: GeneratedMcqRaw = {
        question: String(item.question ?? '').trim(),
        options: cleanedOptions,
        correctIndex:
          typeof item.correctIndex === 'number' && item.correctIndex >= 0 && item.correctIndex <= 3
            ? item.correctIndex
            : 0,
        explanation: String(item.explanation ?? '').trim(),
        topic: String(item.topic ?? topics[0] ?? chapterTitle).trim(),
        difficulty:
          item.difficulty === 'Easy' || item.difficulty === 'Medium' || item.difficulty === 'Hard'
            ? item.difficulty
            : 'Medium',
        sourceRef: String(item.sourceRef || sourceRef).trim(),
      };

      const qualityFlags = runQualityChecks(normalizedItem, seenNormalized, seenTokens);
      return {
        ...normalizedItem,
        qualityFlags,
      };
    });

    res.json({
      questions: checkedQuestions,
      sourceCoverageNote:
        parsedJson.sourceCoverageNote ||
        `Generated ${checkedQuestions.length} draft questions for teacher review.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate MCQs.';
    console.error('MCQ generation error:', message);
    const status = message.includes('GEMINI_API_KEY') ? 500 : 502;
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/study-assistant', async (req: Request, res: Response) => {
  const parsed = studyAssistantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request payload.', details: parsed.error.flatten() });
    return;
  }

  const { subjectTitle, chapterTitle, chapterNotes, language, question, history } = parsed.data;

  const languageDirective =
    language === 'urdu'
      ? 'Respond clearly in natural Urdu script (اردو). Technical terms like CPU, RAM, SQL, HTML, IP Address may remain in English inside the Urdu sentence where helpful for DIT students.'
      : language === 'roman_urdu'
      ? 'Respond in simple, easy-to-understand Roman Urdu (Urdu written in English alphabet) suitable for Pakistani DIT students.'
      : 'Respond in clear, simple English suitable for DIT students.';

  const systemInstruction = [
    'You are the DIT SmartPrep Study Assistant helping two-year Diploma in Information Technology students revise effectively.',
    `Active Subject: ${subjectTitle}`,
    `Active Chapter: ${chapterTitle}`,
    languageDirective,
    'Use the provided approved chapter notes as your primary reference.',
    'Keep explanations concise, structured with short bullets or clear comparisons, and include practical IT examples.',
    'CRITICAL HONESTY RULE: If a question asks about something not covered in the uploaded/provided chapter notes, explicitly start with a brief note stating whether you are answering from general DIT knowledge or whether the detail is uncertain/outside the provided notes. Never claim to know guaranteed official exam questions.',
  ].join('\n');

  try {
    const ai = getGeminiClient();

    const conversationContext = history
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`)
      .join('\n\n');

    const promptInput = [
      chapterNotes.trim()
        ? `Approved Chapter Notes:\n"""\n${chapterNotes.slice(0, 35000)}\n"""\n`
        : 'No custom chapter notes were attached; rely on standard DIT syllabus fundamentals and note that no uploaded text was attached.\n',
      conversationContext ? `Recent Conversation:\n${conversationContext}\n` : '',
      `Student Question:\n${question}`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: promptInput,
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'The assistant returned an empty response. Please try again.' });
      return;
    }

    res.json({
      answer,
      groundedInNotes: chapterNotes.trim().length > 0,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to get study assistant response.';
    console.error('Study assistant error:', message);
    const status = message.includes('GEMINI_API_KEY') ? 500 : 502;
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DIT SmartPrep server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
