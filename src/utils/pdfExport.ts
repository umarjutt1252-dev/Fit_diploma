import { jsPDF } from 'jspdf';
import type { McqItem } from '../types';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export interface PdfExportOptions {
  title: string;
  subtitle?: string;
  instituteName: string;
  subjectTitle: string;
  chapterTitle: string;
  curriculumVersion: string;
  mode: 'questions_only' | 'with_answers' | 'answer_key_only' | 'exam_paper';
  durationMinutes?: number;
  totalMarks?: number;
  mcqs: McqItem[];
}

function sanitizeFileName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 72);
}

export function exportMcqsToPdf(opts: PdfExportOptions): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 46;
  const maxWidth = pageWidth - marginX * 2;
  let y = 46;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 48;
    }
  };

  // Header band
  doc.setDrawColor(27, 59, 111);
  doc.setLineWidth(1.5);
  doc.line(marginX, y - 6, pageWidth - marginX, y - 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(27, 59, 111);
  doc.text(opts.instituteName || 'DIT SmartPrep Learning Institute', marginX, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const dateLabel = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.text(`Generated: ${dateLabel}`, pageWidth - marginX, y + 14, { align: 'right' });

  y += 32;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(opts.title, maxWidth);
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 19;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const metaText = `${opts.subjectTitle}  |  ${opts.chapterTitle}  |  Scheme: ${opts.curriculumVersion}`;
  const metaLines = doc.splitTextToSize(metaText, maxWidth);
  doc.text(metaLines, marginX, y);
  y += metaLines.length * 14 + 4;

  if (opts.mode === 'exam_paper') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const examLine = `Time Allowed: ${opts.durationMinutes ?? 30} Minutes      Total Marks: ${
      opts.totalMarks ?? opts.mcqs.length
    }      Total Questions: ${opts.mcqs.length}`;
    doc.text(examLine, marginX, y + 6);
    y += 22;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Student Name: ___________________________     Roll No: ___________________     Date: ______________',
      marginX,
      y + 4
    );
    y += 18;
    doc.text(
      'Instructions: Select the single best option (A, B, C, or D) for each question. No negative marking unless stated.',
      marginX,
      y + 2
    );
    y += 14;
  }

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 20;

  if (opts.mode === 'answer_key_only') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(27, 59, 111);
    doc.text('Official Answer Key & Explanations', marginX, y);
    y += 18;

    opts.mcqs.forEach((mcq, idx) => {
      const letter = OPTION_LETTERS[mcq.correctIndex];
      const header = `${idx + 1}. ${letter} — ${mcq.options[mcq.correctIndex]}`;
      const headerLines = doc.splitTextToSize(header, maxWidth);
      const expLines = doc.splitTextToSize(`Explanation: ${mcq.explanation}`, maxWidth - 14);
      ensureSpace(headerLines.length * 13 + expLines.length * 12 + 16);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(headerLines, marginX, y);
      y += headerLines.length * 13;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(expLines, marginX + 14, y);
      y += expLines.length * 12 + 10;
    });
  } else {
    opts.mcqs.forEach((mcq, idx) => {
      const qLines = doc.splitTextToSize(`${idx + 1}. ${mcq.question}`, maxWidth);
      let blockHeight = qLines.length * 14 + 6;
      const optionLineSets = mcq.options.map((opt, optIdx) => {
        const prefix =
          opts.mode === 'with_answers' && optIdx === mcq.correctIndex
            ? `${OPTION_LETTERS[optIdx]}) ${opt}  [Correct]`
            : `${OPTION_LETTERS[optIdx]}) ${opt}`;
        const lines = doc.splitTextToSize(prefix, maxWidth - 18);
        blockHeight += lines.length * 13;
        return lines;
      });
      const expLines =
        opts.mode === 'with_answers'
          ? doc.splitTextToSize(`Explanation: ${mcq.explanation}`, maxWidth - 18)
          : [];
      if (expLines.length > 0) blockHeight += expLines.length * 12 + 8;

      ensureSpace(blockHeight + 14);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(qLines, marginX, y);
      y += qLines.length * 14 + 3;

      optionLineSets.forEach((lines, optIdx) => {
        const isAnswer = opts.mode === 'with_answers' && optIdx === mcq.correctIndex;
        doc.setFont('helvetica', isAnswer ? 'bold' : 'normal');
        doc.setFontSize(9.8);
        doc.setTextColor(isAnswer ? 5 : 51, isAnswer ? 120 : 65, isAnswer ? 87 : 85);
        doc.text(lines, marginX + 18, y);
        y += lines.length * 13;
      });

      if (expLines.length > 0) {
        y += 3;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(expLines, marginX + 18, y);
        y += expLines.length * 12;
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`Difficulty: ${mcq.difficulty}  ·  Topic: ${mcq.topic}`, marginX + 18, y + 3);
      y += 17;
    });
  }

  // Footer page numbers and disclaimer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.7);
    doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Independent DIT learning & preparation resource. Not an official PBTE exam document.',
      marginX,
      pageHeight - 22
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 22, {
      align: 'right',
    });
  }

  const suffix =
    opts.mode === 'answer_key_only'
      ? 'answer-key'
      : opts.mode === 'with_answers'
      ? 'solved'
      : opts.mode === 'exam_paper'
      ? 'mock-paper'
      : 'practice-sheet';
  doc.save(`${sanitizeFileName(opts.title)}-${suffix}.pdf`);
}
