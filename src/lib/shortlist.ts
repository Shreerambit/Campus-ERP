export type Row = {
  id: string;
  name: string;
  reg_no: string;
  section: string;
  cgpa: number | null;
  sgpa: number | null;
  pct: number | null;
  rank: number | null;
  total: number;
  present: number;
};
export const reportFields = [
  'Rank',
  'Student',
  'Registration',
  'Section',
  'CGPA',
  'SGPA',
  'Attendance',
] as const;
export type Field = (typeof reportFields)[number];
export async function saveList(
  rows: Row[],
  title: string,
  context: string,
  fields: readonly Field[] = reportFields,
) {
  const weights = [39, 145, 105, 52, 56, 59, 95];
  const visible = reportFields
    .map((label, index) => ({ label, index }))
    .filter((h) => fields.includes(h.label));
  if (!visible.length) throw Error('Choose a report column');
  const scale = 540 / visible.reduce((sum, h) => sum + weights[h.index], 0);
  let left = 29;
  const layout = visible.map((h) => {
    const x = left,
      width = weights[h.index] * scale;
    left += width;
    return { ...h, x, width: width - 6 };
  });
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const pages = Math.ceil(rows.length / 22);
  const canvas = document.createElement('canvas');
  canvas.width = 1190;
  canvas.height = 1684;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  for (let page = 0; page < pages; page++) {
    if (page) doc.addPage();
    c.fillStyle = 'white';
    c.fillRect(0, 0, 595, 842);
    c.fillStyle = '#102450';
    c.fillRect(0, 0, 595, 109);
    const write = (
      text: string,
      x: number,
      y: number,
      max: number,
      size = 10,
      bold = false,
      color = '#162d57',
    ) => {
      c.fillStyle = color;
      c.font = (bold ? 'bold ' : '') + size + 'px Arial, sans-serif';
      c.fillText(text, x, y, max);
    };
    write(
      'CAMPUS ERP    /    FACULTY REPORT',
      28,
      26,
      490,
      10,
      true,
      '#8adcf7',
    );
    write(title, 28, 55, 534, 19, true, 'white');
    write(context, 28, 78, 534, 10, false, 'white');
    write(
      rows.length + ' students   ·   ' + new Date().toLocaleDateString(),
      28,
      95,
      530,
      10,
      false,
      '#adc4ff',
    );
    layout.forEach((h) => write(h.label, h.x, 134, h.width, 10, true));
    rows.slice(page * 22, (page + 1) * 22).forEach((r, j) => {
      const y = 158 + j * 29;
      if (j % 2 === 0) {
        c.fillStyle = '#edf3ff';
        c.fillRect(22, y - 17, 551, 28);
      }
      const values = [
        r.rank ?? '—',
        r.name,
        r.reg_no,
        r.section,
        r.cgpa?.toFixed(2) ?? '—',
        r.sgpa?.toFixed(2) ?? '—',
        r.pct == null ? '—' : r.pct + '% (' + r.present + '/' + r.total + ')',
      ];
      layout.forEach((h) =>
        write(String(values[h.index]), h.x, y, h.width, 10, h.index === 1),
      );
    });
    write(
      fields.includes('Rank')
        ? 'Confidential   ·   Rank within the selected cohort before shortlisting'
        : 'Confidential',
      28,
      814,
      450,
      10,
    );
    write(page + 1 + ' / ' + pages, 526, 814, 45);
    doc.addImage(canvas, 'PNG', 0, 0, 595, 842, 'page' + page, 'FAST');
  }
  doc.save('Campus-shortlist.pdf');
}
