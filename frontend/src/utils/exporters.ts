import type { ResearchReport } from '@/types';
import { formatDate, formatNumber } from '@/lib/utils';

function triggerDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): void {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const bomContent = `\uFEFF${csvLines.join('\r\n')}`;
  triggerDownload(filename, new Blob([bomContent], { type: 'text/csv;charset=utf-8;' }));
}

export function downloadJson(filename: string, data: unknown): void {
  const content = JSON.stringify(data, null, 2);
  triggerDownload(filename, new Blob([content], { type: 'application/json;charset=utf-8;' }));
}

/**
 * Pure TypeScript A4 PDF 1.4 generator with strict margin alignment,
 * proper word-wrapping, highlight grid boxes, and multi-page pagination.
 */
function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B5|\u03BC/g, 'u')
    .replace(/\u00B2/g, '2')
    .replace(/\u00D7/g, 'x')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(text: string): string {
  return sanitizePdfText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const cleaned = sanitizePdfText(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        lines.push(word.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function exportReportToPdf(report: ResearchReport): void {
  const PAGE_W = 595.28; // A4 width in pt
  const PAGE_H = 841.89; // A4 height in pt
  const MARGIN_X = 48;
  const CONTENT_W = PAGE_W - MARGIN_X * 2; // 499.28 pt
  const TOP_Y = PAGE_H - 54;
  const BOTTOM_Y = 58;

  const pageStreams: string[] = [];
  let commands: string[] = [];
  let y = TOP_Y;

  const startNewPage = (continuedTitle?: string) => {
    if (commands.length > 0) {
      pageStreams.push(commands.join('\n'));
    }
    commands = [];
    // Subtle top accent rule on continuation pages
    commands.push('0.051 0.580 0.533 RG 1.2 w');
    commands.push(`${MARGIN_X} ${PAGE_H - 36} m ${PAGE_W - MARGIN_X} ${PAGE_H - 36} l S`);
    if (continuedTitle) {
      commands.push('BT /F1 8.5 Tf 0.392 0.455 0.545 rg');
      commands.push(
        `1 0 0 1 ${MARGIN_X} ${PAGE_H - 30} Tm (${escapePdfString(continuedTitle.slice(0, 78))}) Tj ET`,
      );
    }
    y = TOP_Y;
  };

  const ensureSpace = (neededPt: number) => {
    if (y - neededPt < BOTTOM_Y) {
      startNewPage(report.title);
    }
  };

  // Page 1 Header Banner (Deep Scientific Navy #0E1F2F + Teal Accent Rule)
  commands.push('0.055 0.122 0.184 rg');
  commands.push(`0 ${PAGE_H - 76} ${PAGE_W} 76 re f`);
  commands.push('0.051 0.580 0.533 rg');
  commands.push(`0 ${PAGE_H - 79} ${PAGE_W} 3 re f`);

  commands.push('BT /F2 15 Tf 1 1 1 rg');
  commands.push(`1 0 0 1 ${MARGIN_X} ${PAGE_H - 34} Tm (SpatialBioAI Research Report) Tj ET`);
  commands.push('BT /F1 9 Tf 0.58 0.72 0.82 rg');
  commands.push(
    `1 0 0 1 ${MARGIN_X} ${PAGE_H - 54} Tm (${escapePdfString(
      `Status: ${report.status}   |   ${report.sections.length} Sections   |   ${formatNumber(report.wordCount)} Words   |   ${report.citationCount} Citations`,
    )}) Tj ET`,
  );

  y = PAGE_H - 106;

  // Report Title (wrapped cleanly inside margin)
  const titleLines = wrapText(report.title, 62);
  for (const tLine of titleLines) {
    ensureSpace(22);
    commands.push('BT /F2 15 Tf 0.055 0.122 0.184 rg');
    commands.push(`1 0 0 1 ${MARGIN_X} ${y} Tm (${escapePdfString(tLine)}) Tj ET`);
    y -= 20;
  }
  y -= 6;

  // Aligned 2-Column Metadata Card Box
  const metaBoxH = 62;
  ensureSpace(metaBoxH + 14);
  commands.push('0.965 0.973 0.984 rg 0.902 0.925 0.949 RG 0.8 w');
  commands.push(`${MARGIN_X} ${y - metaBoxH} ${CONTENT_W} ${metaBoxH} re B`);

  const col1X = MARGIN_X + 12;
  const col2X = MARGIN_X + CONTENT_W / 2 + 8;
  const writeMeta = (x: number, rowY: number, label: string, val: string) => {
    commands.push('BT /F2 8.5 Tf 0.392 0.455 0.545 rg');
    commands.push(`1 0 0 1 ${x} ${rowY} Tm (${escapePdfString(label)}) Tj ET`);
    commands.push('BT /F1 9 Tf 0.055 0.122 0.184 rg');
    commands.push(`1 0 0 1 ${x + 58} ${rowY} Tm (${escapePdfString(val.slice(0, 32))}) Tj ET`);
  };
  writeMeta(col1X, y - 20, 'PROJECT:', report.projectName);
  writeMeta(col2X, y - 20, 'AUTHOR:', report.author);
  writeMeta(col1X, y - 42, 'DATASET:', report.datasetName);
  writeMeta(col2X, y - 42, 'DATE:', formatDate(report.generatedAt));
  y -= metaBoxH + 20;

  // Structured Report Sections with Clean Margin Alignment
  for (const section of report.sections) {
    const bodyLines = wrapText(section.content, 86);
    const hasHighlights = Boolean(section.highlights && section.highlights.length > 0);
    const highlightRows = hasHighlights ? Math.ceil(section.highlights!.length / 2) : 0;
    const minBlockHeight = 24 + Math.min(bodyLines.length, 3) * 14;
    ensureSpace(minBlockHeight);

    // Subtle divider line above section
    commands.push('0.902 0.925 0.949 RG 0.6 w');
    commands.push(`${MARGIN_X} ${y + 8} m ${PAGE_W - MARGIN_X} ${y + 8} l S`);

    // Number badge + Section heading
    commands.push('0.929 0.965 0.969 rg');
    commands.push(`${MARGIN_X} ${y - 13} 20 16 re f`);
    commands.push('BT /F2 9.5 Tf 0.059 0.463 0.431 rg');
    const numStr = String(section.number);
    commands.push(
      `1 0 0 1 ${MARGIN_X + (numStr.length > 1 ? 4.5 : 7)} ${y - 9} Tm (${numStr}) Tj ET`,
    );

    commands.push('BT /F2 11.5 Tf 0.055 0.122 0.184 rg');
    commands.push(
      `1 0 0 1 ${MARGIN_X + 28} ${y - 9} Tm (${escapePdfString(section.title)}) Tj ET`,
    );
    y -= 26;

    // Wrapped Body Paragraphs aligned flush at MARGIN_X + 28
    const textX = MARGIN_X + 28;
    for (const line of bodyLines) {
      ensureSpace(16);
      commands.push('BT /F1 9.5 Tf 0.278 0.333 0.412 rg');
      commands.push(`1 0 0 1 ${textX} ${y} Tm (${escapePdfString(line)}) Tj ET`);
      y -= 13.5;
    }

    // Highlight KPI Boxes aligned in 2 clean columns
    if (hasHighlights && section.highlights) {
      y -= 4;
      const colW = (CONTENT_W - 28 - 10) / 2;
      const boxH = 32;
      for (let r = 0; r < highlightRows; r++) {
        ensureSpace(boxH + 8);
        for (let c = 0; c < 2; c++) {
          const item = section.highlights[r * 2 + c];
          if (!item) continue;
          const bx = textX + c * (colW + 10);
          commands.push('0.965 0.973 0.984 rg 0.902 0.925 0.949 RG 0.7 w');
          commands.push(`${bx} ${y - boxH} ${colW} ${boxH} re B`);
          commands.push('BT /F2 7.5 Tf 0.392 0.455 0.545 rg');
          commands.push(
            `1 0 0 1 ${bx + 8} ${y - 11} Tm (${escapePdfString(item.label.toUpperCase())}) Tj ET`,
          );
          commands.push('BT /F2 10.5 Tf 0.055 0.122 0.184 rg');
          commands.push(
            `1 0 0 1 ${bx + 8} ${y - 24} Tm (${escapePdfString(item.value.slice(0, 32))}) Tj ET`,
          );
        }
        y -= boxH + 8;
      }
    }

    y -= 14;
  }

  if (commands.length > 0) {
    pageStreams.push(commands.join('\n'));
  }

  // Add aligned footer on every page
  const totalPages = pageStreams.length;
  const finalizedStreams = pageStreams.map((stream, idx) => {
    const footer = [
      '0.902 0.925 0.949 RG 0.6 w',
      `${MARGIN_X} 40 m ${PAGE_W - MARGIN_X} 40 l S`,
      'BT /F1 8 Tf 0.392 0.455 0.545 rg',
      `1 0 0 1 ${MARGIN_X} 27 Tm (Generated by SpatialBioAI Workspace) Tj ET`,
      'BT /F1 8 Tf 0.392 0.455 0.545 rg',
      `1 0 0 1 ${PAGE_W - MARGIN_X - 52} 27 Tm (Page ${idx + 1} of ${totalPages}) Tj ET`,
    ].join('\n');
    return `${stream}\n${footer}`;
  });

  // Assemble deterministic PDF 1.4 object table
  const objects: string[] = [];
  const pageObjectIds: number[] = [];

  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(''); // placeholder for Pages object 2
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  let nextObjId = 5;
  for (const contentStream of finalizedStreams) {
    const contentId = nextObjId++;
    const pageId = nextObjId++;
    pageObjectIds.push(pageId);

    objects.push(
      `${contentId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    );
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Count ${pageObjectIds.length} /Kids [${pageObjectIds
    .map((id) => `${id} 0 R`)
    .join(' ')}] >>\nendobj\n`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const slug = report.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  triggerDownload(
    `${slug || 'spatialbioai_report'}.pdf`,
    new Blob([pdf], { type: 'application/pdf' }),
  );
}

export function exportReportToMarkdown(report: ResearchReport): void {
  const lines: string[] = [
    `# ${report.title}`,
    '',
    `- **Project:** ${report.projectName}`,
    `- **Dataset:** ${report.datasetName}`,
    `- **Author:** ${report.author}`,
    `- **Status:** ${report.status}`,
    `- **Generated:** ${formatDate(report.generatedAt)}`,
    `- **Words / Citations:** ${formatNumber(report.wordCount)} / ${report.citationCount}`,
    '',
    '---',
    '',
  ];

  for (const sec of report.sections) {
    lines.push(`## ${sec.number}. ${sec.title}`);
    lines.push('');
    lines.push(sec.content);
    if (sec.highlights && sec.highlights.length > 0) {
      lines.push('');
      lines.push('| Metric | Value |');
      lines.push('| --- | --- |');
      for (const h of sec.highlights) {
        lines.push(`| ${h.label} | ${h.value} |`);
      }
    }
    lines.push('');
  }

  const slug = report.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

  triggerDownload(
    `${slug || 'spatialbioai_report'}.md`,
    new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' }),
  );
}
