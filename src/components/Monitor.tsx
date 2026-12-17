import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { readAll } from '../lib/classes';
import { parseNoteAttachments } from '../pages/Notes';
import { FileAction } from '../pages/Library';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';

const tables = {
  students:
    'id,name,reg_no,course_id,semester,section,sgpa,cgpa,status,created_at',
  teachers:
    'id,name,emp_id,assigned_courses,assigned_subjects,assigned_sections,assigned_semesters,status,created_at',
  attendance: 'id,taken_on,subject_id,student_id,status,created_at',
  results: 'id,student_id,semester,sgpa,cgpa,created_at',
  marks: 'id,student_id,subject_id,kind,score,max_score,entered_at',
  timetable:
    'id,day_of_week,start_time,end_time,room,subject_id,teacher_id,section_id,slot_type',
  notices: 'id,title,body,created_by_name,target_scope,created_at',
  study_materials:
    'id,title,body,subject_id,uploaded_by,path_or_url,created_at',
  class_resources: '*',
  teaching_log: '*',
  leave_applications:
    'id,student_id,subject,reason,from_date,to_date,status,teacher_note,created_at',
  subjects: 'id,name,code,semester',
};
const labels = {
  study_materials: 'Existing notes',
  class_resources: 'Question Bank & notes',
  teaching_log: 'Syllabus progress',
  leave_applications: 'Leave applications',
};
export default function Monitor({ colleges }: { colleges: any[] }) {
  const [chosen, pick] = useState(''),
    [table, set] = useState('students'),
    [search, find] = useState(''),
    [page, move] = useState(0);
  const { user } = useAuth();
  const college = colleges.find((c) => c.id === chosen) || colleges[0],
    cid = college?.id;
  const courses = college?.departments.flatMap((d) => d.courses) || [];
  const q = useQuery({
    queryKey: ['monitor', cid, user?.authUid],
    enabled: !!cid && user?.role === 'super',
    queryFn: async () => {
      const data: any = {},
        failed: string[] = [];
      await Promise.all(
        Object.entries(tables).map(async ([k, col]) => {
          try {
            data[k] = await readAll(k, cid, {}, col);
          } catch {
            failed.push(k);
            data[k] = [];
          }
        }),
      );
      if (courses.length) {
        const { data: groups, error } = await supabase!
          .from('sections')
          .select('*')
          .in(
            'course_id',
            courses.map((c) => c.id),
          );
        if (error) failed.push('sections');
        data.sections = groups || [];
      }
      return { data, failed };
    },
  });
  if (!cid || user?.role !== 'super') return null;
  const data = q.data?.data || {};
  const names = new Map<string, string>();
  for (const row of [
    ...(data.students || []),
    ...(data.teachers || []),
    ...(data.subjects || []),
    ...courses,
  ])
    names.set(
      row.id,
      [row.name, row.reg_no || row.code || row.emp_id].join(' · '),
    );
  for (const g of data.sections || [])
    names.set(
      g.id,
      names.get(g.course_id) + ' · Sem ' + g.semester + ' · ' + g.section,
    );
  const date = (r: any) => r.created_at || r.entered_at || r.taken_on || '';
  const display = (k: string, v: any) =>
    k === 'day_of_week'
      ? [
          'Sunday',
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
        ][v % 7]
      : names.get(v) || (Array.isArray(v) ? v.join(', ') : String(v));
  const activity = Object.keys(tables)
    .flatMap((k) =>
      (data[k] || [])
        .filter((r) => date(r))
        .map((r) => ({ ...r, source: labels[k] || k })),
    )
    .sort((a, b) => date(b).localeCompare(date(a)))
    .slice(0, 6);
  const rows = (data[table] || [])
    .filter((r) =>
      Object.entries(r).some(([k, v]) =>
        display(k, v).toLowerCase().includes(search.toLowerCase()),
      ),
    )
    .sort((a, b) =>
      table === 'timetable'
        ? a.day_of_week - b.day_of_week ||
          a.start_time.localeCompare(b.start_time)
        : date(b).localeCompare(date(a)),
    );
  return (
    <section className="card studio my-4">
      <h2>College monitor</h2>
      <div className="fields">
        <label>
          Monitoring college
          <select
            value={cid}
            onChange={(e) => {
              pick(e.target.value);
              move(0);
              find('');
            }}
          >
            {colleges.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Records
          <select
            value={table}
            onChange={(e) => {
              set(e.target.value);
              move(0);
              find('');
            }}
          >
            {Object.keys(tables).map((k) => (
              <option value={k} key={k}>
                {labels[k] || k} · {data[k]?.length ?? '—'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Search records
          <input
            value={search}
            onChange={(e) => {
              find(e.target.value);
              move(0);
            }}
          />
        </label>
        <button onClick={() => q.refetch()}>Refresh</button>
      </div>
      {q.isFetching ? (
        <p>Reading college records…</p>
      ) : (
        <>
          {!!q.data?.failed.length && (
            <p role="alert">Unavailable · {q.data.failed.join(', ')}</p>
          )}
          <p>
            {data.students?.length} students · {data.teachers?.length} teachers
            · {data.attendance?.filter((x) => x.status === 'present').length}/
            {data.attendance?.length} periods present ·{' '}
            {
              data.leave_applications?.filter((x) => x.status === 'pending')
                .length
            }{' '}
            pending leave requests
          </p>
          <div className="tools">
            <button disabled={!page} onClick={() => move(page - 1)}>
              Previous
            </button>
            {rows.length
              ? Math.min(page * 10 + 1, rows.length) +
                '–' +
                Math.min(page * 10 + 10, rows.length) +
                ' of ' +
                rows.length
              : 'No matching records'}
            <button
              disabled={(page + 1) * 10 >= rows.length}
              onClick={() => move(page + 1)}
            >
              Next
            </button>
          </div>
          {!!activity.length && (
            <details>
              <summary>Recent college activity</summary>
              {activity.map((r) => (
                <p key={r.source + r.id}>
                  {new Date(date(r)).toLocaleString()} · {r.source} ·{' '}
                  {r.title ||
                    r.name ||
                    r.topic ||
                    names.get(r.student_id) ||
                    r.status}
                </p>
              ))}
            </details>
          )}
          {rows.slice(page * 10, page * 10 + 10).map((r) => (
            <details className="border-b py-2 min-w-0 break-words" key={r.id}>
              <summary>
                {r.name ||
                  r.title ||
                  (typeof r.subject === 'string'
                    ? r.subject
                    : r.subject?.name) ||
                  r.topic ||
                  names.get(r.student_id) ||
                  names.get(r.subject_id) ||
                  r.id}{' '}
                · {r.status || r.category || r.start_time || ''} ·{' '}
                {date(r).slice(0, 10)}
              </summary>
              {Object.entries(r)
                .filter(
                  ([k, v]) =>
                    v != null &&
                    ![
                      'id',
                      'files',
                      'path_or_url',
                      'college_id',
                      'student',
                      'teacher',
                      'subject',
                    ].includes(k),
                )
                .map(([k, v]) => (
                  <p key={k}>
                    <b>{k.replaceAll('_', ' ')}</b> · {display(k, v)}
                  </p>
                ))}
              {r.path_or_url &&
                parseNoteAttachments(r.path_or_url)
                  .filter((f) => /^https?:/.test(f.url))
                  .map((f) => (
                    <a
                      key={f.url}
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {f.name}
                    </a>
                  ))}
              {r.files?.map((f) => (
                <FileAction key={f.path} {...f} />
              ))}
            </details>
          ))}
        </>
      )}
    </section>
  );
}
