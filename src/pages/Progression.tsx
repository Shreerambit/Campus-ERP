import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, Layers, BookOpen, Users } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useTenant } from '../lib/tenant';
import { useSubjects, useTeachers } from '../lib/liveData';
import { supabase } from '../lib/supabase';

export default function Progression() {
  const { user } = useAuth(),
    cid = user?.college_id;
  const tenant = useTenant(),
    college = tenant.findCollege(cid!),
    client = useQueryClient();
  const courses =
    college?.departments.flatMap((d) =>
      d.courses.map((c) => ({ ...c, dept: d.id })),
    ) || [];
  const [chosen, choose] = useState(''),
    [semester, term] = useState(0),
    [section, group] = useState(''),
    [picked, pick] = useState<string[]>([]),
    [q, search] = useState('');
  const [msg, report] = useState(''),
    [busy, wait] = useState(false),
    [confirm, review] = useState(false);
  const [subject, select] = useState(''),
    [faculty, assign] = useState('');
  const course = courses.find((c) => c.id === chosen) || courses[0];
  const source =
    course?.semesters.find((s) => s.number === semester) ||
    course?.semesters.find((s) => s.number === 5) ||
    course?.semesters[0];
  const sec = source?.sections.includes(section)
    ? section
    : source?.sections[0];
  const next = (source?.number || 0) + 1;
  const exists = course?.semesters.some(
    (s) => s.number === next && s.sections.includes(sec!),
  );
  const subjects = useSubjects(cid),
    teachers = useTeachers(cid);
  const units =
    subjects.data?.filter(
      (s) =>
        s.semester === next &&
        (!s.department_id || s.department_id === course?.dept),
    ) || [];
  const staff =
    teachers.data?.filter(
      (t) =>
        t.status === 'active' &&
        (!t.department_id || t.department_id === course?.dept),
    ) || [];
  const unit = units.find((s) => s.id === subject) || units[0],
    teacher = staff.find((t) => t.id === faculty) || staff[0];
  const allowed = !!(
    supabase &&
    user?.role === 'admin' &&
    cid &&
    college &&
    source &&
    course &&
    sec
  );
  const roster = useQuery({
    queryKey: ['progression', cid, course?.id, source?.number, sec],
    enabled: allowed,
    queryFn: async () => {
      const { data, error, count } = await supabase!
        .from('students')
        .select('id,reg_no,name', { count: 'exact' })
        .eq('college_id', cid!)
        .eq('course_id', course.id)
        .eq('semester', source!.number)
        .eq('section', sec!)
        .eq('status', 'active')
        .order('reg_no');
      if (error) throw error;
      if (count != null && count !== data.length)
        throw Error('Roster incomplete. Please contact your administrator.');
      return data;
    },
  });
  const rows = roster.data || [],
    visible = rows.filter((s) =>
      (s.reg_no + ' ' + s.name).toLowerCase().includes(q.toLowerCase().trim()),
    );
  const selected = rows.filter((s) => picked.includes(s.id));
  function reset() {
    pick([]);
    review(false);
    search('');
    report('');
    select('');
    assign('');
  }
  async function run(action: () => Promise<string>) {
    if (!allowed || busy || next > 12) return;
    wait(true);
    report('');
    try {
      report(await action());
      await client.invalidateQueries();
    } catch (e: any) {
      report('Could not complete this action. ' + e.message);
    } finally {
      wait(false);
    }
  }
  function promote() {
    if (!exists || !selected.length || !confirm) return;
    run(async () => {
      const { data, error } = await supabase!
        .from('students')
        .update({ semester: next })
        .eq('college_id', cid!)
        .eq('course_id', course.id)
        .eq('semester', source!.number)
        .eq('section', sec!)
        .eq('status', 'active')
        .in(
          'id',
          selected.map((s) => s.id),
        )
        .select('id');
      if (error) throw error;
      reset();
      return (
        'Promoted ' +
        data.length +
        ' of ' +
        selected.length +
        ' students to semester ' +
        next +
        '. ' +
        (data.length !== selected.length
          ? 'Some records changed. Check the refreshed list.'
          : 'Previous results were retained.')
      );
    });
  }
  if (!allowed)
    return (
      <div className="card">
        Choose a college account with a configured course and section.
      </div>
    );
  return (
    <div className="studio">
      <section className="card insight">
        <div className="eyeline">
          <Layers size={16} />
          {college!.name}
        </div>
        <h2>
          Semester {source!.number} →{' '}
          {next <= 12 ? 'Semester ' + next : 'End of course range'}
        </h2>
        <fieldset disabled={busy}>
          <div className="fields">
            <label>
              Course
              <select
                value={course.id}
                onChange={(e) => {
                  choose(e.target.value);
                  term(0);
                  group('');
                  reset();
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
              From semester
              <select
                value={source!.number}
                onChange={(e) => {
                  term(+e.target.value);
                  group('');
                  reset();
                }}
              >
                {course.semesters.map((s) => (
                  <option key={s.number}>{s.number}</option>
                ))}
              </select>
            </label>
            <label>
              Section
              <select
                value={sec}
                onChange={(e) => {
                  group(e.target.value);
                  reset();
                }}
              >
                {source!.sections.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>
        <div className="summary">
          <div>
            <small>Active students</small>
            <b>{rows.length}</b>
          </div>
          <div>
            <small>Selected</small>
            <b>{selected.length}</b>
          </div>
          <div>
            <small>Next semester subjects</small>
            <b>{units.length}</b>
          </div>
        </div>
        <div className="tools">
          {exists ? (
            <span className="chip">
              Semester {next} · Section {sec} ready
            </span>
          ) : (
            <button
              className="primary"
              disabled={busy || next > 12}
              onClick={() =>
                run(async () => {
                  const { error } = await supabase!
                    .from('sections')
                    .insert({
                      course_id: course.id,
                      semester: next,
                      section: sec,
                    });
                  if (error) throw error;
                  await tenant.refetch();
                  return 'Created semester ' + next + ' section ' + sec + '.';
                })
              }
            >
              Create semester {next} · {sec}
            </button>
          )}
          <Link to="/admin/teachers">Add teacher</Link>
          <Link to="/admin/timetable">Set timetable</Link>
          {course?.code?.toUpperCase()==='BCA'&&<Link to="/curriculum">BCA curriculum</Link>}
        </div>
      </section>
      {msg && (
        <div className="notice" role="status">
          {msg}
        </div>
      )}
      {next <= 12 && (
        <section className="card">
          <div className="eyeline">
            <BookOpen size={16} />
            Academic setup
          </div>
          <h2>Semester {next} subjects and teachers</h2>
          <p>
            Subjects belong to the department. Assignments are added to the
            teacher’s existing subjects, semesters and sections.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const d = new FormData(form);
              run(async () => {
                const code = String(d.get('code')).trim().toUpperCase(),
                  name = String(d.get('title')).trim();
                if (!code || !name)
                  throw Error('Enter a subject name and code.');
                if (subjects.data?.some((s) => s.code.toUpperCase() === code))
                  throw Error('That code is already in use.');
                const { data, error } = await supabase!
                  .from('subjects')
                  .insert({
                    college_id: cid,
                    department_id: course.dept,
                    semester: next,
                    code,
                    name,
                    credits: Number(d.get('credits')),
                  })
                  .select('id')
                  .single();
                if (error) throw error;
                select(data.id);
                form.reset();
                return name + ' added to semester ' + next + '.';
              });
            }}
          >
            <div className="fields">
              <label>
                Subject code
                <input
                  name="code"
                  placeholder="CS601"
                  required
                  maxLength={32}
                />
              </label>
              <label>
                Subject name
                <input
                  required
                  name="title"
                  placeholder="Cloud Computing"
                  maxLength={120}
                />
              </label>
              <label>
                Credits
                <input
                  type="number"
                  min={0}
                  max={30}
                  defaultValue={3}
                  name="credits"
                  required
                />
              </label>
              <button className="primary" disabled={busy}>
                Add subject
              </button>
            </div>
          </form>
          {units.length > 0 && (
            <div className="fields">
              <label>
                Subject
                <select
                  value={unit?.id}
                  onChange={(e) => select(e.target.value)}
                >
                  {units.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Teacher
                <select
                  value={teacher?.id || ''}
                  onChange={(e) => assign(e.target.value)}
                >
                  {staff.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="primary"
                disabled={!teacher || busy || !exists}
                onClick={() =>
                  run(async () => {
                    const { data: current, error: err } = await supabase!
                      .from('teachers')
                      .select(
                        'assigned_subjects,assigned_semesters,assigned_sections,assigned_courses',
                      )
                      .eq('college_id', cid!)
                      .eq('id', teacher.id)
                      .eq('status', 'active')
                      .single();
                    if (err) throw err;
                    const { error } = await supabase!
                      .from('teachers')
                      .update({
                        ...(current.assigned_courses?.length
                          ? {
                              assigned_courses: [
                                ...new Set([
                                  ...current.assigned_courses,
                                  course.code,
                                ]),
                              ],
                            }
                          : {}),
                        assigned_subjects: [
                          ...new Set([
                            ...(current.assigned_subjects || []),
                            unit.code,
                          ]),
                        ],
                        assigned_sections: [
                          ...new Set([
                            ...(current.assigned_sections || []),
                            sec,
                          ]),
                        ],
                        assigned_semesters: [
                          ...new Set([
                            ...(current.assigned_semesters || []),
                            next,
                          ]),
                        ],
                      })
                      .eq('college_id', cid!)
                      .eq('id', teacher.id)
                      .eq('status', 'active')
                      .select('id')
                      .single();
                    if (error) throw error;
                    return (
                      teacher.name +
                      ' assigned to ' +
                      unit.name +
                      ' · Semester ' +
                      next +
                      ' · ' +
                      sec +
                      '.'
                    );
                  })
                }
              >
                Assign teacher
              </button>
            </div>
          )}
          {units.map((s) => (
            <p key={s.id}>
              <strong>
                {s.code} · {s.name}
              </strong>{' '}
              —{' '}
              {staff
                .filter(
                  (t) =>
                    t.assigned_subjects?.includes(s.code) &&
                    t.assigned_semesters?.includes(next) &&
                    t.assigned_sections?.includes(sec!),
                )
                .map((t) => t.name)
                .join(', ') || 'No assignment for this section'}
            </p>
          ))}
        </section>
      )}
      <section className="card">
        <div className="eyeline">
          <Users size={16} />
          Class roster
        </div>
        <h2>Promote students</h2>
        <p>
          Only the semester changes. Registration, marks, attendance history and
          section stay linked to each student. Confirm eligibility before
          promotion.
        </p>
        {roster.isError ? (
          <div role="alert">
            Unable to load this roster.{' '}
            <button onClick={() => roster.refetch()}>Retry</button>
          </div>
        ) : roster.isLoading ? (
          <p>Loading roster…</p>
        ) : !rows.length ? (
          <p>No active students in this section.</p>
        ) : (
          <>
            <fieldset disabled={busy || confirm}>
              <div className="tools">
                <input
                  style={{ flex: '1 1 185px' }}
                  placeholder="Search name or registration"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
                <button
                  onClick={() =>
                    pick([...new Set([...picked, ...visible.map((s) => s.id)])])
                  }
                >
                  Select visible ({visible.length})
                </button>
                <button onClick={() => pick([])}>Clear</button>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Move</th>
                      <th>Student</th>
                      <th>Registration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(confirm ? selected : visible).map((s) => (
                      <tr
                        key={s.id}
                        className={picked.includes(s.id) ? 'picked' : ''}
                      >
                        <td>
                          <input
                            aria-label={'Promote ' + s.name}
                            type="checkbox"
                            checked={picked.includes(s.id)}
                            onChange={(e) =>
                              pick(
                                e.target.checked
                                  ? [...picked, s.id]
                                  : picked.filter((k) => k !== s.id),
                              )
                            }
                          />
                        </td>
                        <td>{s.name}</td>
                        <td>{s.reg_no}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </fieldset>
            {selected.length > 100 && (
              <p>Promote up to 100 students per batch.</p>
            )}
            {!exists && <p>Create the destination section first.</p>}
            {confirm ? (
              <div className="notice">
                Move {selected.length} students from {course.code} semester{' '}
                {source!.number} to semester {next}, section {sec}? This updates
                their current class immediately.
                <div className="tools">
                  <button className="primary" disabled={busy} onClick={promote}>
                    Confirm promotion
                  </button>
                  <button disabled={busy} onClick={() => review(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="primary"
                disabled={
                  !exists ||
                  busy ||
                  !selected.length ||
                  selected.length > 100 ||
                  roster.isFetching
                }
                onClick={() => review(true)}
              >
                Review promotion ({selected.length}) <ArrowRight size={16} />
              </button>
            )}
          </>
        )}
      </section>
      {msg && <p>{msg}</p>}
    </div>
  );
}
