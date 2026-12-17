import { curriculumAnswer } from '../lib/learning';
import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Download, Users, RotateCcw } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useTenant } from '../lib/tenant';
import { useMyTeacher } from '../lib/liveData';
import { supabase } from '../lib/supabase';
import { saveList, reportFields, type Field, type Row } from '../lib/shortlist';

const initial = {
  search: '',
  min: '',
  max: '',
  cgpa: '',
  sgpa: '',
  top: '',
  order: 'rank',
  missing: 'all',
};
const mean = (a: number[]) =>
  a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '—';
const num = (n: any) => (n == null ? null : Number(n));
export default function Faculty() {
  const { user } = useAuth(),
    id = user?.college_id;
  const college = useTenant().findCollege(id!);
  const teacher = useMyTeacher(id, user?.id);
  const t = teacher.data;
  const courses =
    college?.departments
      .filter((d) => !t?.department_id || d.id === t.department_id)
      .flatMap((d) => d.courses)
      .filter(
        (c) =>
          !t?.assigned_courses?.length ||
          t.assigned_courses.some((a: string) =>
            [c.code, c.name, c.id].some(
              (v) => v.toLowerCase() === a.toLowerCase(),
            ),
          ),
      ) || [];
  const [courseId, choose] = useState(''),
    [sem, setSem] = useState(0),
    [sec, section] = useState('');
  const course = courses.find((c) => c.id === courseId) || courses[0];
  const semesters =
    course?.semesters.filter(
      (s) =>
        !t?.assigned_semesters?.length ||
        t.assigned_semesters.map(Number).includes(s.number),
    ) || [];
  const term = semesters.find((s) => s.number === sem) || semesters.at(-1);
  const sections =
    term?.sections.filter(
      (s) => !t?.assigned_sections?.length || t.assigned_sections.includes(s),
    ) || [];
  const active = sections.includes(sec) ? sec : '';
  const enabled = !!(
    id &&
    course &&
    term &&
    sections.length &&
    t &&
    t.status === 'active' &&
    t.college_id === id
  );
  const query = useQuery({
    queryKey: [
      'faculty',
      id,
      t?.id,
      course?.id,
      term?.number,
      sections,
      active,
    ],
    enabled,
    queryFn: async () => {
      async function read(table: string, fields: string) {
        let result: any[] = [];
        for (let offset = 0; ; offset += 500) {
          const q = supabase!
            .from(table)
            .select(fields, { count: 'exact' })
            .eq('college_id', id!)
            .eq('course_id', course.id)
            .eq('semester', term!.number)
            .in('section', active ? [active] : sections)
            .order('reg_no')
            .range(offset, offset + 499);
          const { data, error, count } = await q;
          if (error) throw error;
          result.push(...data!);
          if (result.length >= (count ?? 0) || !data?.length) break;
        }
        return result;
      }
      const [people, stats] = await Promise.all([
        read('v_students_public', 'id,name,reg_no,section,cgpa,sgpa'),
        read(
          'v_student_attendance',
          'student_id,reg_no,section,pct,present,total',
        ),
      ]);
      const map = new Map(stats.map((a) => [a.student_id, a]));
      return people
        .map((s) => {
          const a = map.get(s.id);
          return {
            ...s,
            cgpa: num(s.cgpa),
            sgpa: num(s.sgpa),
            pct: +a?.total ? num(a.pct) : null,
            total: +a?.total || 0,
            present: +a?.present || 0,
          };
        })
        .sort(
          (a, b) =>
            (b.cgpa ?? -1) - (a.cgpa ?? -1) || a.reg_no.localeCompare(b.reg_no),
        )
        .map((s, i) => ({
          ...s,
          rank: s.cgpa == null ? null : i + 1,
        })) as Row[];
    },
  });
  const [f, set] = useState(initial),
    [picks, pick] = useState<string[]>([]),
    [prompt, ask] = useState(''),
    [reply, say] = useState(''),
    [busy, wait] = useState(false);
  const all = enabled ? query.data || [] : [];
  function change(next: typeof initial) {
    set(next);
    pick([]);
    say('');
  }
  const rows = useMemo(() => {
    const result = all.filter(
      (r) =>
        (r.name + ' ' + r.reg_no)
          .toLowerCase()
          .includes(f.search.toLowerCase().trim()) &&
        (!f.cgpa || (r.cgpa != null && r.cgpa >= +f.cgpa)) &&
        (!f.sgpa || (r.sgpa != null && r.sgpa >= +f.sgpa)) &&
        (!f.min || (r.pct != null && r.pct >= +f.min)) &&
        (!f.max || (r.pct != null && r.pct < +f.max)) &&
        (f.missing === 'all' || (f.missing === 'missing') === (r.pct == null)),
    );
    if (f.order === 'name') result.sort((a, b) => a.name.localeCompare(b.name));
    if (f.order === 'low' || f.order === 'high' || f.order === 'sgpa') {
      const key = f.order === 'sgpa' ? 'sgpa' : 'pct';
      result.sort((a, b) =>
        a[key] == null
          ? 1
          : b[key] == null
            ? -1
            : (a[key]! - b[key]!) * (f.order === 'low' ? 1 : -1),
      );
    }
    return f.top ? result.slice(0, Math.max(0, +f.top)) : result;
  }, [query.data, enabled, f]);
  const selected = picks.length
    ? rows.filter((r) => picks.includes(r.id))
    : rows;
  const att = selected.flatMap((r) => (r.pct == null ? [] : [r.pct])),
    avg = mean(att);
  const below = att.filter((a) => a < 75).length;
  const context = [
    course?.code,
    'Semester ' + term?.number,
    'Section ' + (active || sections.join(', ')),
  ].join(' · ');
  function interpret(text: string) {
    const q = text.toLowerCase();
    if (course?.code?.toUpperCase()==='BCA'&&!/rank|attendance|cgpa|sgpa|shortlist/.test(q)){
      const answer=curriculumAnswer(q,term?.number)
      if(answer){say(answer);return}
    }
    const top = q.match(/top\s*(\d+)/),
      low = q.match(/(?:below|under|<)\s*(\d+(?:\.\d+)?)/),
      high = q.match(/(?:above|over|at least|>=)\s*(\d+(?:\.\d+)?)/);
    if (/summar|analy|average|overview/.test(q)) {
      say('Summary for the current shortlist');
      return;
    }
    if (!top && !low && !high && !/rank|attendance|cgpa|sgpa/.test(q)) {
      say('Try “Top 5 by rank”, “Attendance below 75” or “CGPA at least 8”.');
      return;
    }
    const next = { ...initial };
    if (top) next.top = top[1];
    if (/attendance/.test(q) || low) {
      next.order = low ? 'low' : 'high';
      next.missing = 'known';
    }
    if (/sgpa/.test(q)) next.order = 'sgpa';
    if (low && /gpa/.test(q)) {
      say('For GPA, use “at least” or set a minimum below.');
      return;
    }
    if (low) next.max = low[1];
    if (high)
      next[q.includes('sgpa') ? 'sgpa' : q.includes('cgpa') ? 'cgpa' : 'min'] =
        high[1];
    if (/missing|no attendance/.test(q)) next.missing = 'missing';
    change(next);
    say('Applied to ' + context);
  }
  const [columns, setColumns] = useState<readonly Field[]>(reportFields);
  async function download() {
    wait(true);
    try {
      await saveList(
        selected,
        college!.name,
        context +
          ' · ' +
          (picks.length ? 'Selected students' : 'Filtered list'),
        columns,
      );
    } catch {
      say('PDF could not be generated. Retry when the app has loaded.');
    } finally {
      wait(false);
    }
  }
  if (teacher.isLoading)
    return <p role="status">Loading your teaching assignments…</p>;
  if (!enabled)
    return (
      <section className="card">
        No active class is linked to this teacher. Ask your college
        administrator to check your assignments.
      </section>
    );
  return (
    <div className="studio">
      <section className="card insight">
        <div className="eyeline">
          <Sparkles size={17} />
          ERP AI · Local analysis
        </div>
        <h2>Who needs your attention?</h2>
        <p>
          Explore your class using local filters. No student details leave this
          page for AI analysis.
        </p>
        <div className="fields">
          <label>
            Course
            <select
              value={course.id}
              onChange={(e) => {
                choose(e.target.value);
                setSem(0);
                section('');
                change(initial);
              }}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
          </label>
          <label>
            Semester
            <select
              value={term!.number}
              onChange={(e) => {
                setSem(+e.target.value);
                section('');
                change(initial);
              }}
            >
              {semesters.map((s) => (
                <option key={s.number}>{s.number}</option>
              ))}
            </select>
          </label>
          <label>
            Section
            <select
              value={active}
              onChange={(e) => {
                section(e.target.value);
                change(initial);
              }}
            >
              <option value="">All assigned</option>
              {sections.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <form
          className="tools"
          onSubmit={(e) => {
            e.preventDefault();
            interpret(prompt);
          }}
        >
          <input
            aria-label="Ask ERP AI"
            style={{ flex: '1 1 230px', margin: 0 }}
            placeholder="Try “Top 10 by attendance” or “Power BI lab credits”"
            value={prompt}
            onChange={(e) => ask(e.target.value)}
          />
          <button className="primary">Analyze</button>
        </form>
        <div className="tools">
          {[
            'Top 5 by rank',
            'Attendance below 75',
            'CGPA at least 8',
            'Missing attendance',
          ].map((x) => (
            <button
              key={x}
              onClick={() => {
                ask(x);
                interpret(x);
              }}
            >
              {x}
            </button>
          ))}
        </div>
        <div className="notice" role="status">
          {query.isLoading ? (
            'Reading class records…'
          ) : query.isError ? (
            'Class data could not be loaded.'
          ) : (
            <>
              {reply && <p className="whitespace-pre-line">{reply}</p>}
              {selected.length ? (
                <>
                  Below 75% attendance — {below} of {selected.length}. Missing
                  attendance — {selected.length - att.length}.{' '}
                  {below > 0
                    ? 'Review the lowest attendance first and confirm any missing entries.'
                    : ''}
                </>
              ) : (
                'No matching students. Adjust the filters or choose another class.'
              )}
            </>
          )}
        </div>
      </section>
      <div className="summary">
        {[
          ['Shortlist', selected.length],
          ['Avg. attendance', att.length ? avg + '%' : '—'],
          [
            'Avg. CGPA',
            mean(selected.flatMap((r) => (r.cgpa == null ? [] : [r.cgpa]))),
          ],
          ['Below 75%', below],
        ].map(([label, n]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{n}</b>
          </div>
        ))}
      </div>
      <section className="card">
        <h2>Build a shortlist</h2>
        <div className="fields">
          <label className="wide">
            Name or registration
            <input
              value={f.search}
              onChange={(e) => change({ ...f, search: e.target.value })}
            />
          </label>
          {Object.entries({
            min: 'Attendance from %',
            max: 'Attendance below %',
            cgpa: 'Minimum CGPA',
            sgpa: 'Minimum SGPA',
            top: 'Top N',
          }).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                min={0}
                step={key === 'top' ? 1 : 0.01}
                placeholder="Any"
                value={f[key]}
                onChange={(e) => change({ ...f, [key]: e.target.value })}
              />
            </label>
          ))}
          <label>
            Sort by
            <select
              value={f.order}
              onChange={(e) => change({ ...f, order: e.target.value })}
            >
              <option value="rank">CGPA rank</option>
              <option value="high">Highest attendance</option>
              <option value="low">Lowest attendance</option>
              <option value="sgpa">Highest SGPA</option>
              <option value="name">Name</option>
            </select>
          </label>
          <label>
            Attendance data
            <select
              value={f.missing}
              onChange={(e) => change({ ...f, missing: e.target.value })}
            >
              <option value="all">All records</option>
              <option value="known">Recorded</option>
              <option value="missing">Missing</option>
            </select>
          </label>
        </div>
        <p>
          Rank uses stored CGPA across the chosen class before filters. Select
          individual rows or export all matches.
        </p>
        <fieldset className="mt-4">
          <legend>PDF columns · {columns.length} selected</legend>
          <div className="tools">
            {reportFields.map((field) => (
              <label className="chip" key={field}>
                <input
                  type="checkbox"
                  checked={columns.includes(field)}
                  onChange={(e) =>
                    setColumns(
                      e.target.checked
                        ? [...columns, field]
                        : columns.filter((v) => v !== field),
                    )
                  }
                />
                {field}
              </label>
            ))}
            <button
              onClick={() =>
                setColumns(
                  columns.length === reportFields.length ? [] : reportFields,
                )
              }
            >
              {columns.length === reportFields.length
                ? 'Clear columns'
                : 'All columns'}
            </button>
          </div>
          {!columns.length && (
            <p role="alert">Select at least one PDF column.</p>
          )}
        </fieldset>
        <div className="tools">
          <button
            className="primary"
            disabled={
              !columns.length ||
              !selected.length ||
              busy ||
              query.isError ||
              query.isFetching
            }
            onClick={download}
          >
            <Download size={16} />
            PDF · {selected.length}
          </button>
          <button
            onClick={() => pick(picks.length ? [] : rows.map((r) => r.id))}
          >
            <Users size={16} />
            {picks.length ? 'Clear selection' : 'Select all'}
          </button>
          <button
            onClick={() => {
              change(initial);
              ask('');
            }}
          >
            <RotateCcw size={15} />
            Reset filters
          </button>
          <button onClick={() => query.refetch()}>Refresh</button>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  'Pick',
                  'Rank',
                  'Student',
                  'Section',
                  'CGPA',
                  'SGPA',
                  'Attendance',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={picks.includes(r.id) ? 'picked' : ''}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={'Select ' + r.name}
                      checked={picks.includes(r.id)}
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [...picks, r.id]
                            : picks.filter((x) => x !== r.id),
                        )
                      }
                    />
                  </td>
                  <td>{r.rank ? '#' + r.rank : '—'}</td>
                  <td>
                    <strong>{r.name}</strong>
                    <p>{r.reg_no}</p>
                  </td>
                  <td>{r.section}</td>
                  <td>{r.cgpa?.toFixed(2) ?? '—'}</td>
                  <td>{r.sgpa?.toFixed(2) ?? '—'}</td>
                  <td>
                    {r.pct == null ? (
                      '—'
                    ) : (
                      <>
                        {r.pct}% · {r.present}/{r.total}
                        <div className="meter">
                          <i style={{ width: r.pct + '%' }} />
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
