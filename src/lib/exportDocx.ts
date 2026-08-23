import { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, WidthType, AlignmentType, HeadingLevel } from "docx";
import { saveAs } from "file-saver";
import { MarklistRow, MarklistTotals } from "./marklist";
import { SUBJECT_GROUPS } from "../types";

/**
 * NOTE: built to the same structure as the xlsx export (title, ranked
 * rows, combined subject columns, totals row) since no .docx sample was
 * provided yet. Once you share the actual Word format the teacher side
 * expects, this should be adjusted to match it exactly rather than
 * mirroring the Excel layout.
 */
export async function exportMarklistDocx(opts: {
  title: string;
  schoolName: string;
  rows: MarklistRow[];
  totals: MarklistTotals;
  filename: string;
}) {
  const { title, schoolName, rows, totals, filename } = opts;

  const headerCells = ["#", "Name", ...SUBJECT_GROUPS.flatMap((g) => [g.label, "Lvl"]), "G.Tot"];

  function cell(text: string, bold = false) {
    return new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text, bold })] })],
    });
  }

  const headerRow = new TableRow({ children: headerCells.map((h) => cell(h, true)) });

  const dataRows = rows.map(
    (r) =>
      new TableRow({
        children: [
          cell(String(r.rank)),
          cell(r.learner.name),
          ...r.groups.flatMap((g) => [cell(g.score !== null ? String(g.score) : "—"), cell(g.level || "—")]),
          cell(String(r.grandTotal)),
        ],
      })
  );

  const totalRow = new TableRow({
    children: [
      cell(""),
      cell("TOTAL", true),
      ...SUBJECT_GROUPS.flatMap((g) => [cell(String(totals.groupTotals[g.key] || 0), true), cell("")]),
      cell(String(totals.grandTotal), true),
    ],
  });

  const avgRow = new TableRow({
    children: [
      cell(""),
      cell("AVERAGE", true),
      ...SUBJECT_GROUPS.flatMap((g) => [cell(String(totals.groupAverages[g.key] || 0), true), cell("")]),
      cell(String(totals.grandAverage), true),
    ],
  });

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ text: schoolName, alignment: AlignmentType.CENTER, heading: HeadingLevel.HEADING_2 }),
          new Paragraph({ text: title, alignment: AlignmentType.CENTER, heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ text: "" }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow, ...dataRows, totalRow, avgRow],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, filename.endsWith(".docx") ? filename : `${filename}.docx`);
}
