import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../lib/auth';
import { useTenant } from '../lib/tenant';
import SheetGuide from './SheetGuide';
import type { ParsedRow } from '../lib/importUtils';
import { supabase } from '../lib/supabase';
import * as XLSX from 'xlsx';
const fields = {
  teachers: 'emp_id username name',
  subjects: 'code name semester credits',
  internal: 'reg_no subject_code score max_score',
  external: 'reg_no subject_code score max_score',
  attendance: 'reg_no subject_code taken_on status',
  results: 'reg_no semester sgpa cgpa',
  cgpa: 'reg_no semester cgpa',
  notices: 'title body',
  events: 'title starts_at description',
  fees: 'reg_no amount paid_on',
};
const tables = {
  internal: 'marks',
  external: 'marks',
  cgpa: 'results',
  fees: 'fee_receipts',
};
function sheet(rows: any[][], name: string) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Import');
  XLSX.writeFile(book, name + '.xlsx');
}
export default function BatchImport({ kind }: { kind: string }) {
  const { user } = useAuth(),
    cid = user?.college_id;
  const college = useTenant().findCollege(cid!);
  const client = useQueryClient();
  const [dept, choose] = useState(''),
    [rows, set] = useState<any[]>([]),
    [message, say] = useState(''),
    [busy, wait] = useState(false),
    [saved, done] = useState(false);
  const headers: string[] = fields[kind].split(' '),
    table = tables[kind] || kind;
  const department =
    college?.departments.find((d) => d.id === dept) || college?.departments[0];
  const staff = kind === 'teachers' || kind === 'subjects',
    fees = kind === 'fees';
  const allowed = !!(
    cid &&
    college &&
    supabase &&
    user?.role === 'admin' &&
    (!staff || department)
  );
  async function read(raw: ParsedRow[]) {
    if (!allowed) return;
    set([]);
    say('');
    wait(true);
    done(false);
    try {
      if (!raw.length || raw.length > 500)
        throw Error('Choose a sheet with 1 to 500 records.');
      const people = new Map<string, any>(),
        units = new Map<string, any>();
      async function look(
        table: string,
        key: string,
        values: string[],
        columns: string,
      ) {
        const data: any[] = [];
        const ids = [...new Set(values)];
        for (let i = 0; i < ids.length; i += 50) {
          const result = await supabase!
            .from(table)
            .select(columns)
            .eq('college_id', cid!)
            .in(key, ids.slice(i, i + 50));
          if (result.error) throw result.error;
          data.push(...result.data!);
        }
        return data;
      }
      if (headers.includes('reg_no'))
        for (const s of await look(
          'students',
          'reg_no',
          raw.map((r) => String(r.reg_no).toUpperCase()),
          'id,reg_no,semester,department_id',
        ))
          people.set(s.reg_no, s);
      if (headers.includes('subject_code'))
        for (const s of await look(
          'subjects',
          'code',
          raw.map((r) => String(r.subject_code).toUpperCase()),
          'id,code,semester,department_id',
        ))
          units.set(s.code, s);
      const receipts = fees
        ? await look(
            'fee_receipts',
            'student_id',
            Array.from(people.values(), (s) => s.id),
            'student_id,paid_on,amount,status',
          )
        : [];
      const seen = new Set<string>();
      set(
        raw.map((r, i) => {
          const values = headers.map((k) => String(r[k] ?? '').trim());
          const body: any = { college_id: cid };
          const row: any = { values, body, line: i + 2, error: '', match: '' };
          try {
            const get = (k: string) => String(r[k] ?? '').trim();
            const n = (k: string, min: number, max: number, int = false) => {
              const v = Number(get(k));
              if (
                !Number.isFinite(v) ||
                v < min ||
                v > max ||
                (int && !Number.isInteger(v))
              )
                throw Error('Invalid ' + k);
              return v;
            };
            for (const k of headers)
              if (!get(k) && k !== 'description') throw Error('Missing ' + k);
            let key = JSON.stringify(values);
            if (headers.includes('reg_no')) {
              const student = people.get(get('reg_no').toUpperCase());
              if (!student) throw Error('Unknown registration');
              body.student_id = student.id;
              if (headers.includes('subject_code')) {
                const unit = units.get(get('subject_code').toUpperCase());
                if (
                  !unit ||
                  (unit.department_id &&
                    unit.department_id !== student.department_id)
                )
                  throw Error('Check subject code and department');
                body.subject_id = unit.id;
                key = student.id + '/' + unit.id;
              }
            }
            if (headers.includes('semester'))
              body.semester = n('semester', 1, 12, true);
            if (staff)
              Object.assign(body, {
                department_id: department!.id,
                name: get('name'),
              });
            if (kind === 'teachers') {
              const username = get('username').toLowerCase();
              if (!/^[a-z0-9._-]+$/.test(username))
                throw Error('Invalid username');
              Object.assign(body, {
                emp_id: get('emp_id'),
                username,
                status: 'active',
                password_changed: false,
              });
              key = username;
            }
            if (kind === 'subjects') {
              body.code = get('code').toUpperCase();
              body.credits = n('credits', 0, 30, true);
              key = body.code;
            }
            if (table === 'marks') {
              body.kind = kind;
              body.max_score = n('max_score', 0.01, 9999);
              body.score = n('score', 0, body.max_score);
            }
            if (table === 'results') {
              body.cgpa = n('cgpa', 0, 10);
              if (kind === 'results') body.sgpa = n('sgpa', 0, 10);
              key = body.student_id + '/' + body.semester;
            }
            if (kind === 'attendance' || fees) {
              const field = fees ? 'paid_on' : 'taken_on';
              const d = get(field);
              if (
                !/^\d{4}-\d\d-\d\d$/.test(d) ||
                isNaN(Date.parse(d)) ||
                new Date(d).toISOString().slice(0, 10) !== d
              )
                throw Error('Use YYYY-MM-DD text');
              body[field] = d;
              if (fees) {
                body.amount = n('amount', 0.01, 99999999);
                const matches = receipts.filter(
                  (a) =>
                    a.student_id === body.student_id &&
                    a.paid_on === d &&
                    Number(a.amount) === body.amount,
                );
                row.match =
                  matches.length === 1
                    ? matches[0].status
                    : matches.length
                      ? 'Multiple matches'
                      : 'No match';
              } else {
                body.status = get('status').toLowerCase();
                if (
                  !['present', 'absent', 'leave', 'late'].includes(body.status)
                )
                  throw Error('Invalid attendance status');
                key += '/' + d;
              }
            }
            if (kind === 'events') {
              if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(get('starts_at')))
                throw Error('Use an ISO date and time');
              Object.assign(body, {
                title: get('title'),
                description: get('description'),
                starts_at: new Date(get('starts_at')).toISOString(),
              });
            }
            if (kind === 'notices')
              Object.assign(body, {
                title: get('title'),
                body: get('body'),
                target_scope: 'college',
                created_by: user!.authUid,
                created_by_name: user!.displayName,
              });
            if (seen.has(key)) throw Error('Duplicate in file');
            seen.add(key);
          } catch (e: any) {
            row.error = e.message;
          }
          return row;
        }),
      );
    } catch (e: any) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  async function commit() {
    if (
      !allowed ||
      busy ||
      saved ||
      fees ||
      !rows.length ||
      rows.some((r) => r.error)
    )
      return;
    wait(true);
    try {
      const data = rows.map((r) => r.body);
      const query = supabase!.from(table);
      const result =
        kind === 'attendance'
          ? await query.upsert(data, {
              onConflict: 'student_id,subject_id,taken_on',
            })
          : kind === 'results'
            ? await query.upsert(data, { onConflict: 'student_id,semester' })
            : await query.insert(data);
      if (result.error) throw result.error;
      done(true);
      say('Saved ' + rows.length + ' records to ' + college!.name + '.');
      void client.invalidateQueries();
    } catch (e: any) {
      say('Import failed. ' + e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="studio">
      <div className="card">
        <div className="eyeline">{college?.name}</div>
        <h2>
          {fees
            ? 'Reconcile fee receipts'
            : 'Review ' + kind + ' before import'}
        </h2>
        <p>
          {fees
            ? 'Match payment records against existing receipts by registration, date and amount. This does not create or approve payments.'
            : kind === 'teachers'
              ? 'Creates faculty profiles. Provision sign-in separately in Supabase Auth.'
              : kind === 'cgpa'
                ? 'Adds new semester results only. Use Results for updates with SGPA.'
                : kind === 'results'
                  ? 'Matches by registration and semester. Existing result values will be replaced. Student profile totals are unchanged.'
                  : kind === 'attendance'
                    ? 'Matches by student, subject and date. Existing marks for those dates will be updated. Use YYYY-MM-DD and present, absent, leave or late.'
                    : kind === 'events'
                      ? 'Use an ISO date and time, such as 2027-01-15T09:00:00+05:30.'
                      : kind === 'notices'
                        ? 'Publishes to everyone in this college.'
                        : 'Adds new records. Check existing entries before importing.'}
        </p>
        <p>Upload up to 500 records per batch.</p>
        <div className="fields">
          {staff && (
            <label>
              Department
              <select
                disabled={busy}
                value={department?.id}
                onChange={(e) => {
                  choose(e.target.value);
                  set([]);
                  say('');
                }}
              >
                {college?.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <SheetGuide
            key={dept}
            fields={headers}
            optional={['description']}
            busy={!allowed || busy}
            onReset={() => {
              set([]);
              say('');
              done(false);
            }}
            onRead={read}
          />
        </div>
        <div className="tools">
          <button onClick={() => sheet([headers], kind + '-template')}>
            Download template
          </button>
          {!!rows.length && (
            <button
              onClick={() =>
                sheet(
                  [
                    [...headers, 'review'],
                    ...rows.map((r) => [
                      ...r.values,
                      r.error || r.match || 'Ready',
                    ]),
                  ],
                  kind + '-review',
                )
              }
            >
              Export review
            </button>
          )}
        </div>
        {busy && <p role="status">Processing…</p>}
        {message && (
          <div className="notice" role="status">
            {message}
          </div>
        )}
        {!!rows.length && (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['Row', 'Review', ...headers].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td>
                      <td className={r.error ? 'warning' : ''}>
                        {r.error || r.match || (saved ? 'Saved' : 'Ready')}
                      </td>
                      {r.values.map((v, i) => (
                        <td key={i}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!fees && (
              <button
                className="primary"
                disabled={busy || saved || rows.some((r) => r.error)}
                onClick={commit}
              >
                Confirm import ({rows.length})
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
