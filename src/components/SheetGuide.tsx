import { useState } from 'react';
import * as XLSX from 'xlsx';
import type { ParsedRow } from '../lib/importUtils';

const aliases: Record<string, string[]> = {
  reg_no: [
    'USN',
    'registration number',
    'registration no',
    'registration id',
    'student id',
    'register number',
    'reg number',
    'reg id',
    'enrollment number',
    'admission no',
  ],
  name: [
    'full name',
    'student name',
    'name of student',
    'teacher name',
    'faculty name',
    'employee name',
    'staff name',
    'subject name',
    'course title',
  ],
  dob: ['date of birth', 'birth date'],
  gender: ['sex'],
  phone: ['mobile', 'mobile no', 'phone number', 'contact no', 'mobile number'],
  email: ['personal email', 'email id'],
  roll: ['roll no', 'roll number'],
  emp_id: [
    'staff id',
    'employee id',
    'employee code',
    'faculty id',
    'teacher id',
    'emp no',
  ],
  username: ['login', 'login id', 'user id', 'teacher username'],
  code: ['subject code', 'paper code', 'course code'],
  semester: ['sem', 'semester no'],
  credits: ['credit', 'credit points'],
  subject_code: ['code', 'paper code', 'course code'],
  score: ['marks', 'obtained marks', 'marks obtained'],
  max_score: ['max marks', 'total marks', 'maximum marks'],
  taken_on: ['date', 'attendance date'],
  status: ['attendance', 'attendance status'],
  title: ['heading', 'notice title', 'event name'],
  body: ['message', 'notice', 'content'],
  starts_at: ['start date', 'event date', 'date time'],
  paid_on: ['payment date', 'date'],
  amount: ['fees', 'paid amount'],
  day: ['weekday', 'day of week'],
  start_time: ['from', 'start', 'begins'],
  end_time: ['to', 'end', 'finish'],
  section: ['sec', 'division', 'class section'],
  subject_name: ['subject', 'name'],
  teacher: [
    'faculty',
    'teacher name',
    'teacher username',
    'faculty name',
    'emp id',
    'employee id',
    'username',
  ],
  room: ['classroom', 'room number', 'room no'],
  slot_type: ['type', 'class type'],
};
const example: Record<string, string> = {
  reg_no: 'DEMO001',
  name: 'Asha Rao',
  dob: '2005-08-12',
  gender: 'F',
  phone: '9876543210',
  email: 'asha@example.invalid',
  roll: '1',
  emp_id: 'EMP01',
  username: 'mira',
  code: 'CS501',
  semester: '5',
  credits: '4',
  subject_code: 'CS501',
  score: '42',
  max_score: '50',
  taken_on: '2026-09-10',
  status: 'present',
  sgpa: '8.6',
  cgpa: '8.4',
  title: 'Workshop',
  body: 'Meet in Hall A',
  starts_at: '2027-01-15T09:00:00+05:30',
  description: 'Open session',
  paid_on: '2026-09-10',
  amount: '500',
  day: 'Monday',
  start_time: '09:00',
  end_time: '10:00',
  section: 'A',
  subject_name: 'Networks',
  teacher: 'EMP01',
  room: '204',
  slot_type: 'Lecture',
};
const norm = (v: unknown) =>
  String(v ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
type Grid = unknown[][];
function match(fields: string[], line: unknown[]) {
  const keys = line.map(norm);
  return fields.map((f) => {
    const exact = keys.indexOf(norm(f));
    return exact >= 0
      ? exact
      : keys.findIndex(
          (k) => k && (aliases[f] || []).some((a) => norm(a) === k),
        );
  });
}
function value(v: unknown, key: string) {
  if (v instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = [
      v.getFullYear(),
      pad(v.getMonth() + 1),
      pad(v.getDate()),
    ].join('-');
    const time = pad(v.getHours()) + ':' + pad(v.getMinutes());
    return key.endsWith('_time')
      ? time
      : key === 'starts_at'
        ? date + 'T' + time
        : date;
  }
  const text = String(v ?? '').trim();
  if (['dob', 'taken_on', 'paid_on'].includes(key)) {
    const m = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (m)
      return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  }
  return text;
}
export default function SheetGuide({
  fields,
  optional = [],
  busy,
  onReset,
  onRead,
}: {
  fields: string[];
  optional?: string[];
  busy: boolean;
  onReset: () => void;
  onRead: (rows: ParsedRow[], file: File) => void;
}) {
  const [doc, setDoc] = useState<{ file: File; book: XLSX.WorkBook }>();
  const [sheet, setSheet] = useState(''),
    [grid, setGrid] = useState<Grid>([]),
    [head, setHead] = useState(0),
    [map, setMap] = useState<number[]>([]),
    [err, setErr] = useState(''),
    [loading, wait] = useState(false);
  function choose(book: XLSX.WorkBook, name: string) {
    onReset();
    setSheet(name);
    setErr('');
    setGrid([]);
    const ws = book.Sheets[name];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    if (range.e.r > 50000 || range.e.c > 500) {
      setErr('Trim unused rows and columns to 50,000 rows and 500 columns.');
      return;
    }
    const data = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: true,
      range: 0,
    });
    if (!data.length) {
      setErr('Choose a sheet with rows.');
      return;
    }
    let best = 0,
      score = -1;
    data.slice(0, 50).forEach((r, i) => {
      const n = match(fields, r).filter((x) => x >= 0).length;
      if (n > score) {
        best = i;
        score = n;
      }
    });
    setGrid(data);
    setHead(best);
    setMap(match(fields, data[best]));
  }
  const missing = fields.filter(
    (f, i) => !optional.includes(f) && !(map[i] >= 0),
  );
  const used = map.filter((i) => i >= 0);
  const duplicate = used.length !== new Set(used).size;
  const rows = grid
    .slice(head + 1)
    .filter((r) => r.some((v) => String(v ?? '').trim()));
  return (
    <div className="studio wide guide">
      <p>
        Use one record per row in CSV, XLS, XLSX or ODS. Columns can be in any
        order. Keep IDs as text to preserve leading zeros. Dates use YYYY-MM-DD
        or DD/MM/YYYY.
      </p>
      <details>
        <summary className="cursor-pointer font-semibold text-sm my-2">
          Column guide & sample values
        </summary>
        <div className="fields">
          {fields.map((f) => (
            <div key={f}>
              <b className="text-sm">
                {f.replaceAll('_', ' ')}
                {optional.includes(f) ? '' : ' *'}
              </b>
              <p>
                {f === 'name' && fields.includes('credits')
                  ? 'Networks'
                  : example[f]}
              </p>
            </div>
          ))}
        </div>
      </details>
      <label>
        Choose spreadsheet
        <input
          type="file"
          disabled={busy || loading}
          accept=".csv,.xls,.xlsx,.ods"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = '';
            onReset();
            setDoc(undefined);
            setGrid([]);
            setErr('');
            wait(true);
            try {
              if (file.size > 5000000) throw Error('Choose a file under 5 MB.');
              const book = XLSX.read(await file.arrayBuffer(), {
                type: 'array',
                cellDates: true,
                raw: true,
              });
              if (!book.SheetNames.length) throw Error('No worksheets found.');
              setDoc({ book, file });
              choose(book, book.SheetNames[0]);
            } catch (e: any) {
              setErr(e.message || 'Save the table as CSV and try again.');
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {err && <p role="alert">{err}</p>}
      {doc && (
        <fieldset disabled={busy}>
          <div className="fields">
            <label>
              Worksheet
              <select
                value={sheet}
                onChange={(e) => choose(doc.book, e.target.value)}
              >
                {doc.book.SheetNames.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            {!!grid.length && (
              <label>
                Header row
                <input
                  type="number"
                  min={1}
                  max={grid.length}
                  value={head + 1}
                  onChange={(e) => {
                    const h = Number(e.target.value) - 1;
                    if (grid[h]) {
                      onReset();
                      setHead(h);
                      setMap(match(fields, grid[h]));
                    }
                  }}
                />
              </label>
            )}
          </div>
          {!!grid.length && (
            <>
              <p>
                {doc.file.name} · {rows.length} records. Check the matching
                columns and first values below. * Required. Unmapped columns are
                ignored.
              </p>
              <div className="fields">
                {fields.map((f, i) => (
                  <label key={f}>
                    {f.replaceAll('_', ' ')}
                    {optional.includes(f) ? '' : ' *'}
                    <select
                      value={map[i]}
                      onChange={(e) => {
                        onReset();
                        setMap(
                          map.map((a, j) =>
                            i === j ? Number(e.target.value) : a,
                          ),
                        );
                      }}
                    >
                      <option value={-1}>Unmapped</option>
                      {grid[head].map((v, j) => (
                        <option value={j} key={j}>
                          {XLSX.utils.encode_col(j)} · {String(v || 'Untitled')}
                        </option>
                      ))}
                    </select>
                    <p>{value(rows[0]?.[map[i]], f) || '—'}</p>
                  </label>
                ))}
              </div>
              {!!missing.length && (
                <p role="alert">
                  Match these fields first — {missing.join(', ')}
                </p>
              )}
              {duplicate && (
                <p role="alert">Choose a different column for each field.</p>
              )}
              <button
                className="primary"
                disabled={duplicate || !!missing.length || !rows.length}
                onClick={() =>
                  onRead(
                    rows.map((r) =>
                      Object.fromEntries(
                        fields.map((f, i) => [f, value(r[map[i]], f)]),
                      ),
                    ),
                    doc.file,
                  )
                }
              >
                Preview records
              </button>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
