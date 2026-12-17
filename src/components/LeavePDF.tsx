import { useState } from 'react';
import { useAuth } from '../lib/auth';
import { useTenant } from '../lib/tenant';
export default function LeavePDF({ h }: { h: any }) {
  const { user } = useAuth(),
    s = user?.student,
    college = useTenant().findCollege(user?.college_id!);
  const [busy, set] = useState(false),
    [err, say] = useState('');
  if (
    user?.role !== 'student' ||
    !s?.db_id ||
    s.db_id !== h.student_id ||
    user.college_id !== h.college_id
  )
    return null;
  async function download() {
    set(true);
    say('');
    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
      const canvas = document.createElement('canvas');
      canvas.width = 1190;
      canvas.height = 1684;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(2, 2);
      let y = 0,
        page = 0;
      function start() {
        if (page++) pdf.addPage();
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 595, 842);
        ctx.fillStyle = '#143563';
        ctx.font = 'bold 16px Arial';
        ctx.fillText(college?.name || 'College', 48, 49, 497);
        ctx.font = '11px Arial';
        ctx.fillText(
          'LEAVE APPLICATION    /    ' +
            new Date(h.created_at).toLocaleDateString('en-GB'),
          48,
          70,
        );
        ctx.fillRect(48, 83, 499, 1);
        ctx.fillRect(48, 780, 499, 1);
        ctx.fillText(
          'Application status   ·   ' + String(h.status).toUpperCase(),
          48,
          802,
        );
        ctx.fillText('Page ' + page, 493, 802);
        y = 112;
      }
      function flush() {
        pdf.addImage(canvas, 'PNG', 0, 0, 595, 842, 'p' + page, 'FAST');
      }
      function paragraph(value: string, strong = false) {
        const font = (strong ? 'bold ' : '') + '12px Arial';
        ctx.font = font;
        const line = (t: string) => {
          if (y > 754) {
            flush();
            start();
            ctx.font = font;
          }
          ctx.fillStyle = '#152441';
          ctx.fillText(t, 48, y, 498);
          y += 18;
        };
        for (const block of value.split(/\r\n?|\n/)) {
          let row = '';
          for (const word of block.split(/(\s+)/)) {
            if (row && ctx.measureText(row + word).width > 498) {
              line(row);
              row = '';
            }
            for (const ch of typeof (Intl as any).Segmenter === 'function'
              ? Array.from(
                  new (Intl as any).Segmenter(undefined, {
                    granularity: 'grapheme',
                  }).segment(word),
                  (x: any) => String(x.segment),
                )
              : Array.from(word)) {
              if (ctx.measureText(row + ch).width > 498) {
                line(row);
                row = '';
              }
              row += ch;
            }
          }
          line(row);
        }
        y += 10;
      }
      start();
      const identity = h.letter_details || {};
      paragraph(
        'From\n' +
          (identity.name || s.name) +
          ' · ' +
          (identity.registration || s.reg_no) +
          '\n' +
          (identity.course || s.course) +
          ' · Semester ' +
          (identity.semester || s.semester) +
          ' · Section ' +
          (identity.section || s.section),
      );
      paragraph(
        'To\n' +
          (identity.recipient || 'The Class Teacher') +
          '\n' +
          (identity.college || college?.name || s.department),
      );
      paragraph('Subject — ' + h.subject, true);
      const days =
        1 + (Date.parse(h.to_date) - Date.parse(h.from_date)) / 86400000;
      paragraph(
        h.from_date +
          ' to ' +
          h.to_date +
          ' · ' +
          days +
          (days === 1 ? ' day' : ' days'),
      );
      paragraph('Respected Sir / Madam,');
      paragraph(h.reason || '');
      paragraph('Yours faithfully,\n' + (identity.name || s.name));
      flush();
      pdf.save('Leave-' + h.from_date + '.pdf');
    } catch {
      say('Unable to create PDF. Please retry.');
    } finally {
      set(false);
    }
  }
  return (
    <>
      <button className="chip mt-2" disabled={busy} onClick={download}>
        {busy ? 'Preparing…' : 'Download PDF'}
      </button>
      {err && <p role="alert">{err}</p>}
    </>
  );
}
