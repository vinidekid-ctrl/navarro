import { jsPDF } from 'jspdf';
import type {
  InstrumentType,
  ProjectFolder,
  SavedChord,
  SavedTablature,
} from '../types/music';
import { TRANSLATIONS, type LanguageCode } from '../i18n/translations';
import { exportTabToAscii } from '../theory/tablature';
import { midiToPitchClass } from '../theory/notes';

export interface PdfPrintableChord {
  name: string;
  symbol: string;
  instrument: InstrumentType;
  tuning: string;
  notes: string[];
  midiNotes: number[];
  frets: number[];
  annotation: string;
}

export interface PdfExportBundle {
  fileName: string;
  heading: string;
  subtitle: string;
  chords: PdfPrintableChord[];
  tablatures: SavedTablature[];
}

export function sanitizePdfFileName(raw: string): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${clean || 'cifralab-export'}.pdf`;
}

export function buildFolderPdfBundle(
  folder: ProjectFolder,
  chords: SavedChord[],
  tablatures: SavedTablature[],
  lang: LanguageCode
): PdfExportBundle {
  const t = TRANSLATIONS[lang];
  return {
    fileName: sanitizePdfFileName(`cifralab-${folder.name}`),
    heading: `${t.pdf.folderTitle}: ${folder.name}`,
    subtitle: folder.description || t.pdf.generatedBy,
    chords: chords.filter((c) => c.folderId === folder.id),
    tablatures: tablatures.filter((tab) => tab.folderId === folder.id),
  };
}

export function buildWorkspacePdfBundle(
  folders: ProjectFolder[],
  chords: SavedChord[],
  tablatures: SavedTablature[],
  lang: LanguageCode
): PdfExportBundle {
  const t = TRANSLATIONS[lang];
  const folderNames = folders.map((f) => f.name).join(' · ');
  return {
    fileName: sanitizePdfFileName('cifralab-projetos-completos'),
    heading: t.pdf.workspaceTitle,
    subtitle: folderNames || t.pdf.generatedBy,
    chords,
    tablatures,
  };
}

function drawFretboardDiagramPdf(
  doc: jsPDF,
  x: number,
  y: number,
  instrument: 'guitar' | 'bass',
  frets: number[]
): void {
  const stringCount = instrument === 'bass' ? (frets.length === 5 ? 5 : 4) : 6;
  const activeFrets = frets.filter((f) => f > 0);
  const minFret = activeFrets.length > 0 ? Math.min(...activeFrets) : 1;
  const maxFret = activeFrets.length > 0 ? Math.max(...activeFrets) : 4;
  const startFret = maxFret <= 4 ? 1 : minFret;
  const visibleFrets = 4;

  const w = 34;
  const h = 28;
  const sGap = w / Math.max(1, stringCount - 1);
  const fGap = h / visibleFrets;

  doc.setDrawColor(160, 152, 140);
  doc.setLineWidth(0.3);

  // Horizontal fret lines
  for (let i = 0; i <= visibleFrets; i += 1) {
    if (i === 0 && startFret === 1) {
      doc.setDrawColor(30, 25, 22);
      doc.setLineWidth(0.9);
    } else {
      doc.setDrawColor(180, 172, 160);
      doc.setLineWidth(0.25);
    }
    doc.line(x, y + i * fGap, x + w, y + i * fGap);
  }

  if (startFret > 1) {
    doc.setFontSize(7);
    doc.setTextColor(90, 82, 74);
    doc.text(`${startFret}fr`, x - 7, y + fGap * 0.65);
  }

  // Vertical strings
  doc.setDrawColor(140, 132, 122);
  doc.setLineWidth(0.3);
  for (let s = 0; s < stringCount; s += 1) {
    doc.line(x + s * sGap, y, x + s * sGap, y + h);
  }

  // Markers
  for (let s = 0; s < stringCount; s += 1) {
    const fret = frets[s] ?? -1;
    const cx = x + s * sGap;
    if (fret < 0) {
      doc.setFontSize(7);
      doc.setTextColor(120, 113, 108);
      doc.text('x', cx - 1, y - 1.5);
    } else if (fret === 0) {
      doc.setDrawColor(15, 118, 110);
      doc.setLineWidth(0.45);
      doc.circle(cx, y - 2.3, 1.1, 'S');
    } else {
      const rel = fret - startFret + 1;
      if (rel >= 1 && rel <= visibleFrets) {
        const cy = y + (rel - 0.5) * fGap;
        doc.setFillColor(180, 83, 9);
        doc.circle(cx, cy, 1.6, 'F');
      }
    }
  }
}

function drawPianoDiagramPdf(doc: jsPDF, x: number, y: number, midiNotes: number[]): void {
  const activePcs = new Set(midiNotes.map((m) => midiToPitchClass(m)));
  const whitePcs = [0, 2, 4, 5, 7, 9, 11];
  const blackKeys = [
    { pc: 1, leftIdx: 0 },
    { pc: 3, leftIdx: 1 },
    { pc: 6, leftIdx: 3 },
    { pc: 8, leftIdx: 4 },
    { pc: 10, leftIdx: 5 },
  ];
  const keyW = 5.4;
  const h = 20;

  whitePcs.forEach((pc, idx) => {
    const active = activePcs.has(pc);
    doc.setDrawColor(170, 162, 152);
    doc.setLineWidth(0.25);
    if (active) {
      doc.setFillColor(253, 230, 138);
      doc.rect(x + idx * keyW, y, keyW, h, 'FD');
    } else {
      doc.setFillColor(255, 255, 255);
      doc.rect(x + idx * keyW, y, keyW, h, 'FD');
    }
  });

  blackKeys.forEach(({ pc, leftIdx }) => {
    const active = activePcs.has(pc);
    const bx = x + (leftIdx + 0.68) * keyW;
    if (active) {
      doc.setFillColor(180, 83, 9);
    } else {
      doc.setFillColor(41, 37, 36);
    }
    doc.rect(bx, y, keyW * 0.62, h * 0.58, 'F');
  });
}

function renderBundleToPdf(bundle: PdfExportBundle, lang: LanguageCode): void {
  const t = TRANSLATIONS[lang];
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 16;
  const maxW = pageW - margin * 2;
  let y = 20;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 278) {
      doc.addPage();
      y = 20;
    }
  };

  // Document header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(28, 25, 23);
  doc.text(bundle.heading, margin, y);
  y += 6.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(87, 83, 78);
  const subLines = doc.splitTextToSize(bundle.subtitle, maxW);
  doc.text(subLines, margin, y);
  y += subLines.length * 4.5 + 3;

  doc.setDrawColor(214, 209, 199);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  // Chords section
  if (bundle.chords.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(28, 25, 23);
    doc.text(`${t.pdf.chordsSection} (${bundle.chords.length})`, margin, y);
    y += 7;

    for (const chord of bundle.chords) {
      ensureSpace(42);
      const boxTop = y;
      doc.setDrawColor(224, 219, 209);
      doc.setFillColor(250, 249, 246);
      doc.roundedRect(margin, boxTop, maxW, 38, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(28, 25, 23);
      doc.text(chord.name, margin + 5, boxTop + 8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(180, 83, 9);
      doc.text(`${chord.symbol}`, margin + 5, boxTop + 14.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(87, 83, 78);
      const instName =
        chord.instrument === 'guitar'
          ? t.controls.guitar
          : chord.instrument === 'bass'
          ? t.controls.bass
          : t.controls.piano;
      doc.text(`${instName} · ${t.pdf.notesLabel}: ${chord.notes.join(' · ')}`, margin + 5, boxTop + 20.5);

      if (chord.annotation) {
        const annLines = doc.splitTextToSize(chord.annotation, maxW - 58).slice(0, 2);
        doc.setFontSize(8.5);
        doc.setTextColor(68, 64, 60);
        doc.text(annLines, margin + 5, boxTop + 27);
      }

      // Diagram on right side
      const diagX = pageW - margin - 46;
      const diagY = boxTop + 5.5;
      if (chord.instrument === 'piano') {
        drawPianoDiagramPdf(doc, diagX, diagY + 2, chord.midiNotes);
      } else {
        drawFretboardDiagramPdf(doc, diagX + 4, diagY, chord.instrument, chord.frets);
      }

      y += 43;
    }
  }

  // Tablatures section
  if (bundle.tablatures.length > 0) {
    ensureSpace(24);
    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(28, 25, 23);
    doc.text(`${t.pdf.tabsSection} (${bundle.tablatures.length})`, margin, y);
    y += 7;

    for (const tab of bundle.tablatures) {
      const ascii = exportTabToAscii(tab.title, tab.tuning, tab.bpm, tab.steps, tab.timeSignature, tab.subdivision);
      const asciiLines = ascii.split('\n');
      const blockHeight = asciiLines.length * 4.3 + (tab.annotation ? 16 : 10);
      ensureSpace(blockHeight);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(28, 25, 23);
      doc.text(tab.title, margin, y);
      y += 5;

      doc.setFont('courier', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(41, 37, 36);
      for (const line of asciiLines.slice(2)) {
        doc.text(line.slice(0, 96), margin, y);
        y += 4.2;
      }

      if (tab.annotation) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.5);
        doc.setTextColor(87, 83, 78);
        const noteLines = doc.splitTextToSize(`${t.pdf.annotationLabel}: ${tab.annotation}`, maxW);
        doc.text(noteLines, margin, y + 1);
        y += noteLines.length * 4 + 2;
      }
      y += 6;
    }
  }

  if (bundle.chords.length === 0 && bundle.tablatures.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(120, 113, 108);
    doc.text(t.pdf.noItems, margin, y);
  }

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(140, 132, 122);
    doc.text(`${t.pdf.generatedBy} · ${p}/${pageCount}`, margin, 289);
  }

  doc.save(bundle.fileName);
}

export function exportSingleChordPdf(chord: PdfPrintableChord, lang: LanguageCode): void {
  const t = TRANSLATIONS[lang];
  renderBundleToPdf(
    {
      fileName: sanitizePdfFileName(`cifralab-${chord.symbol}-${chord.name}`),
      heading: `${chord.symbol} — ${chord.name}`,
      subtitle: `${t.pdf.generatedBy}`,
      chords: [chord],
      tablatures: [],
    },
    lang
  );
}

export function exportSingleTablaturePdf(tab: SavedTablature, lang: LanguageCode): void {
  const t = TRANSLATIONS[lang];
  renderBundleToPdf(
    {
      fileName: sanitizePdfFileName(`cifralab-tab-${tab.title}`),
      heading: tab.title,
      subtitle: `${tab.instrument === 'guitar' ? t.controls.guitar : t.controls.bass} · ${tab.bpm} BPM`,
      chords: [],
      tablatures: [tab],
    },
    lang
  );
}

export function exportFolderPdf(
  folder: ProjectFolder,
  chords: SavedChord[],
  tablatures: SavedTablature[],
  lang: LanguageCode
): void {
  renderBundleToPdf(buildFolderPdfBundle(folder, chords, tablatures, lang), lang);
}

export function exportWorkspacePdf(
  folders: ProjectFolder[],
  chords: SavedChord[],
  tablatures: SavedTablature[],
  lang: LanguageCode
): void {
  renderBundleToPdf(buildWorkspacePdfBundle(folders, chords, tablatures, lang), lang);
}
