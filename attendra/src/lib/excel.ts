import type { Workbook, Worksheet } from 'exceljs';

async function newBook(): Promise<Workbook> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ATTENDRA';
  wb.created = new Date();
  return wb;
}

const NAVY = 'FF0B1430';
const BLUE = 'FF2563FF';

export interface SheetSpec {
  name: string;
  title: string;
  meta: Array<[string, string]>;
  columns: Array<{ header: string; key: string; width?: number }>;
  rows: Array<Record<string, string | number | null>>;
  rtl?: boolean;
  /** Per-row cell colouring for the status column. */
  statusKey?: string;
  statusColors?: Record<string, string>;
}

function writeSheet(wb: Workbook, spec: SheetSpec): Worksheet {
  const ws = wb.addWorksheet(spec.name.slice(0, 31), { views: [{ rightToLeft: !!spec.rtl, state: 'frozen', ySplit: spec.meta.length + 3 }] });
  const span = spec.columns.length;

  ws.mergeCells(1, 1, 1, span);
  const title = ws.getCell(1, 1);
  title.value = spec.title;
  title.font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  title.alignment = { vertical: 'middle', horizontal: spec.rtl ? 'right' : 'left', indent: 1 };
  ws.getRow(1).height = 30;

  spec.meta.forEach(([k, v], i) => {
    const r = ws.getRow(i + 2);
    r.getCell(1).value = k;
    r.getCell(1).font = { bold: true, color: { argb: 'FF4A5468' } };
    ws.mergeCells(i + 2, 2, i + 2, Math.max(2, span));
    r.getCell(2).value = v;
  });

  const headerRowNo = spec.meta.length + 3;
  ws.columns = spec.columns.map((c) => ({ key: c.key, width: c.width ?? 18 }));
  const header = ws.getRow(headerRowNo);
  spec.columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLUE } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { bottom: { style: 'thin', color: { argb: NAVY } } };
  });
  header.height = 22;

  spec.rows.forEach((row, idx) => {
    const r = ws.getRow(headerRowNo + 1 + idx);
    spec.columns.forEach((c, i) => {
      const cell = r.getCell(i + 1);
      cell.value = row[c.key] ?? '';
      cell.alignment = { vertical: 'middle', horizontal: typeof row[c.key] === 'number' ? 'center' : spec.rtl ? 'right' : 'left' };
      cell.border = { bottom: { style: 'hair', color: { argb: 'FFE3E6EC' } } };
      if (idx % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F6F8' } };
    });
    if (spec.statusKey && spec.statusColors) {
      const ci = spec.columns.findIndex((c) => c.key === spec.statusKey);
      const raw = String(row[`__${spec.statusKey}`] ?? '');
      const color = spec.statusColors[raw];
      if (ci >= 0 && color) {
        const cell = r.getCell(ci + 1);
        cell.font = { bold: true, color: { argb: color } };
      }
    }
  });

  ws.autoFilter = { from: { row: headerRowNo, column: 1 }, to: { row: headerRowNo + Math.max(spec.rows.length, 1), column: span } };
  return ws;
}

export async function downloadWorkbook(fileName: string, sheets: SheetSpec[]) {
  const wb = await newBook();
  sheets.forEach((s) => writeSheet(wb, s));
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Reads the first worksheet into objects keyed by normalized header. */
export async function readSheet(file: File): Promise<Array<Record<string, string> & { __row: string }>> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = String(cell.text || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  });
  const out: Array<Record<string, string> & { __row: string }> = [];
  ws.eachRow((row, rowNo) => {
    if (rowNo === 1) return;
    const obj: Record<string, string> = { __row: String(rowNo) };
    let any = false;
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      const h = headers[col];
      if (!h) return;
      const v = String(cell.text ?? '').trim();
      if (v) any = true;
      obj[h] = v;
    });
    if (any) out.push(obj as Record<string, string> & { __row: string });
  });
  return out;
}

export async function downloadImportTemplate() {
  const wb = await newBook();
  const ws = wb.addWorksheet('Students');
  ws.columns = [
    { header: 'universityId', key: 'universityId', width: 16 },
    { header: 'fullName', key: 'fullName', width: 32 },
    { header: 'departmentCode', key: 'departmentCode', width: 16 },
    { header: 'stageLevel', key: 'stageLevel', width: 12 },
    { header: 'sectionName', key: 'sectionName', width: 14 },
    { header: 'email', key: 'email', width: 28 },
    { header: 'phone', key: 'phone', width: 16 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLUE } };
  ws.addRow({ universityId: '202312345', fullName: 'علي حسن كاظم', departmentCode: 'CS', stageLevel: 1, sectionName: 'A', email: '', phone: '' });
  const info = wb.addWorksheet('Instructions');
  info.columns = [{ width: 22 }, { width: 80 }];
  [
    ['universityId', 'Required. Unique. Letters, digits, - or _ (3–32). Used to sign in.'],
    ['fullName', 'Required.'],
    ['departmentCode', 'Required. Must match a department code in ATTENDRA (e.g. CS).'],
    ['stageLevel', 'Required. Number of the academic stage (1, 2, 3 ...).'],
    ['sectionName', 'Required. Must match a section name of that stage (e.g. A).'],
    ['email', 'Optional. A real email lets the student reset their own password.'],
    ['phone', 'Optional.'],
  ].forEach((r) => info.addRow(r));
  info.getColumn(1).font = { bold: true };
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'attendra-students-template.xlsx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
