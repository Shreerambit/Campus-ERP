import { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Plus, Pencil, FileSpreadsheet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTenant } from '../lib/tenant';
import { useAuth } from '../lib/auth';
import { useSubjects, useTeachers } from '../lib/liveData';
import { supabase } from '../lib/supabase';
import * as XLSX from 'xlsx';
import SheetGuide from '../components/SheetGuide';
import type { ParsedRow } from '../lib/importUtils';

const days = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const kinds = ['Lecture', 'Lab', 'Tutorial'];
const fields =
  'day start_time end_time semester section subject_code subject_name teacher room slot_type'.split(
    ' ',
  );
type Section = { id: string; section: string; semester: number };
type Slot = {
  id?: string;
  section_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  subject_id: string;
  teacher_id: string;
  room: string;
  slot_type: string;
};
const key = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
function clock(raw: unknown) {
  const t = key(raw);
  if (t && +t >= 0 && +t < 1) {
    const n = Math.round(+t * 1440);
    return (
      String(Math.floor(n / 60)).padStart(2, '0') +
      ':' +
      String(n % 60).padStart(2, '0')
    );
  }
  const m = t.match(/^(\d{1,2}):(\d\d)(?::00)?\s*(am|pm)?$/);
  if (!m || (m[4] && (+m[1] > 12 || +m[1] < 1))) return '';
  return (
    String(m[4] ? (+m[1] % 12) + (m[4] === 'pm' ? 12 : 0) : +m[1]).padStart(
      2,
      '0',
    ) +
    ':' +
    m[2]
  );
}
async function listSlots(cid: string) {
  const slots: Slot[] = [];
  for (;;) {
    const { data, error } = await supabase!
      .from('timetable')
      .select(
        'id,section_id,day_of_week,start_time,end_time,subject_id,teacher_id,room,slot_type',
      )
      .eq('college_id', cid)
      .order('id')
      .range(slots.length, slots.length + 499);
    if (error) throw error;
    slots.push(
      ...(data || []).map((s) => ({
        ...s,
        day_of_week: s.day_of_week || 7,
        start_time: s.start_time.slice(0, 5),
        end_time: s.end_time.slice(0, 5),
        room: s.room || '',
        subject_id: s.subject_id || '',
        teacher_id: s.teacher_id || '',
      })),
    );
    if (!data || data.length < 500) return slots;
  }
}
function conflict(s: Slot, others: Slot[]) {
  if (!s.section_id) return 'Unknown semester or section';
  if (!s.subject_id) return 'Check subject code for this semester';
  if (!s.teacher_id)
    return 'Choose an active teacher by staff ID or unique name';
  if (s.day_of_week < 1 || s.day_of_week > 7) return 'Choose a weekday';
  if (!s.slot_type) return 'Choose Lecture, Lab or Tutorial';
  if (
    ![s.start_time, s.end_time].every((t) =>
      /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
    ) ||
    s.start_time >= s.end_time
  )
    return 'Enter a valid start and later end time';
  for (const a of others) {
    if (
      (s.id && a.id === s.id) ||
      a.day_of_week !== s.day_of_week ||
      a.start_time >= s.end_time ||
      s.start_time >= a.end_time
    )
      continue;
    const cause =
      a.section_id === s.section_id
        ? 'Section'
        : a.teacher_id === s.teacher_id
          ? 'Teacher'
          : key(s.room) && key(s.room) === key(a.room)
            ? 'Room'
            : '';
    if (cause)
      return (
        cause +
        ' already booked on ' +
        days[a.day_of_week - 1] +
        ' from ' +
        a.start_time +
        ' to ' +
        a.end_time
      );
  }
  return '';
}
export default function AdminTimetable({ bulk = false }: { bulk?: boolean }) {
  const { user } = useAuth(),
    cid = user?.college_id,
    client = useQueryClient(),
    college = useTenant().findCollege(cid!);
  const courses =
    college?.departments.flatMap((d) =>
      d.courses.map((c) => ({ ...c, dept: d.id, department: d.code })),
    ) || [];
  const [courseId, choose] = useState(''),
    [sectionId, select] = useState(''),
    [draft, edit] = useState<Slot | null>(null),
    [busy, wait] = useState(false),
    [message, say] = useState(''),
    [upload, toggle] = useState(bulk),
    [batch, preview] = useState<Slot[]>([]);
  const editor = useRef<HTMLFormElement>(null);
  const course = courses.find((c) => c.id === courseId) || courses[0];
  const subjects = useSubjects(cid),
    teachers = useTeachers(cid);
  const query = useQuery({
    queryKey: ['schedule', cid, course?.id],
    enabled: !!(cid && course && supabase && user?.role === 'admin'),
    queryFn: async () => {
      const { data, error } = await supabase!
        .from('sections')
        .select('id,section,semester')
        .eq('course_id', course.id)
        .order('semester')
        .order('section');
      if (error) throw error;
      return {
        sections: (data || []) as Section[],
        slots: await listSlots(cid!),
      };
    },
  });
  const groups = query.data?.sections || [],
    slots = query.data?.slots || [];
  const group =
    groups.find((g) => g.id === sectionId) ||
    groups.find((g) => g.semester === 5) ||
    groups[0];
  const units = (g?: Section) =>
    subjects.data?.filter(
      (s) =>
        s.semester === g?.semester &&
        (!s.department_id || s.department_id === course?.dept),
    ) || [];
  const staff = teachers.data?.filter((t) => t.status === 'active') || [];
  const name = (s: Slot) =>
    subjects.data?.find((u) => u.id === s.subject_id)?.name || 'Choose subject';
  const faculty = (s: Slot) =>
    teachers.data?.find((t) => t.id === s.teacher_id)?.name || 'Choose teacher';
  function open(s: Slot) {
    edit(s);
    say('');
    requestAnimationFrame(() =>
      editor.current?.scrollIntoView({ block: 'center' }),
    );
  }
  function add(day: number) {
    open({
      day_of_week: day,
      section_id: group.id,
      start_time: '09:00',
      end_time: '10:00',
      slot_type: 'Lecture',
      teacher_id: '',
      subject_id: '',
      room: '',
    });
  }
  function reset() {
    preview([]);
    say('');
    edit(null);
  }
  function parse(rows: ParsedRow[]) {
    reset();
    if (rows.length > 500) return say('Preview up to 500 classes at a time.');
    preview(
      rows.map((r) => {
        const g = groups.find(
          (g) =>
            g.semester === Number(r.semester) &&
            key(g.section) === key(r.section),
        );
        const unit = units(g).find((u) => key(u.code) === key(r.subject_code));
        const people = staff.filter(
          (t) =>
            key(r.teacher) &&
            [t.name, t.username, t.emp_id].some(
              (v) => key(v) === key(r.teacher),
            ),
        );
        const day = key(r.day);
        return {
          day_of_week: /^[0-7]$/.test(day)
            ? Number(day) || 7
            : days.findIndex((d) =>
                [key(d), key(d.slice(0, 3))].includes(day),
              ) + 1,
          section_id: g?.id || '',
          start_time: clock(r.start_time),
          end_time: clock(r.end_time),
          subject_id: unit?.id || '',
          teacher_id: people.length === 1 ? people[0].id : '',
          room: String(r.room || ''),
          slot_type:
            kinds.find((k) => key(k) === key(r.slot_type || 'Lecture')) || '',
        };
      }),
    );
  }
  const errors = batch.map((s, i) =>
    conflict(s, [...slots, ...batch.slice(0, i)]),
  );
  async function save(items: Slot[], remove = false) {
    if (!cid || !supabase || busy || user?.role !== 'admin' || !items.length)
      return;
    wait(true);
    say('');
    try {
      const fresh = await listSlots(cid);
      const s = items[0];
      if (!remove)
        for (const [i, item] of items.entries()) {
          const g = groups.find((g) => g.id === item.section_id);
          const issue = conflict(item, [...fresh, ...items.slice(0, i)]);
          if (issue) throw Error(issue);
          if (
            !units(g).some((u) => u.id === item.subject_id) ||
            !staff.some((t) => t.id === item.teacher_id)
          )
            throw Error('Check the subject and teacher for this class.');
        }
      const payload = items.map(({ id, ...slot }) => ({
        ...slot,
        college_id: cid,
        room: slot.room.trim() || null,
      }));
      const table = supabase.from('timetable');
      if (s.id) {
        const current = fresh.find((a) => a.id === s.id);
        if (
          !current ||
          JSON.stringify(current) !==
            JSON.stringify(slots.find((a) => a.id === s.id))
        )
          throw Error('This class has changed. Refresh and check it again.');
        const { error } = await (
          remove ? table.delete() : table.update(payload[0])
        )
          .eq('college_id', cid)
          .eq('id', s.id)
          .select('id')
          .single();
        if (error) throw error;
      } else {
        const { error } = await table.insert(payload);
        if (error) throw error;
      }
      reset();
      if (!remove) select(s.section_id);
      say(
        remove
          ? 'Class removed.'
          : s.id
            ? 'Class updated.'
            : items.length === 1
              ? 'Class added.'
              : items.length + ' classes added.',
      );
      await Promise.all(
        ['schedule', 'timetable'].map((k) =>
          client.invalidateQueries({ queryKey: [k, cid] }),
        ),
      );
    } catch (e: any) {
      say(e.message || 'Could not save changes.');
    } finally {
      wait(false);
    }
  }
  if (user?.role !== 'admin') return <p>College admin access required.</p>;
  const week = slots
    .filter((s) => s.section_id === group?.id)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const target = groups.find((g) => g.id === draft?.section_id);
  return (
    <div className="studio">
      <section className="card">
        <div className="tools">
          <CalendarDays />
          <h2>Weekly timetable</h2>
          <button
            disabled={busy}
            onClick={() => {
              reset();
              toggle(!upload);
            }}
          >
            <FileSpreadsheet size={16} />
            {upload ? 'Manual entry' : 'Bulk upload'}
          </button>
        </div>
        <div className="fields class-selectors">
          <label>
            Course
            <select
              disabled={busy}
              value={course?.id || ''}
              onChange={(e) => {
                reset();
                choose(e.target.value);
                select('');
              }}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.department} · {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
          {!upload && (
            <label>
              Class
              <select
                disabled={busy}
                value={group?.id || ''}
                onChange={(e) => {
                  reset();
                  select(e.target.value);
                }}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    Semester {g.semester} · Section {g.section}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!upload && group && (
            <button className="primary" disabled={busy} onClick={() => add(1)}>
              <Plus size={16} />
              Add class
            </button>
          )}
        </div>
        {query.isError || teachers.isError || subjects.isError ? (
          <p role="alert">
            Could not load the timetable. Refresh before editing.
          </p>
        ) : !query.data ? (
          <p>Loading schedule…</p>
        ) : !group ? (
          <Link to="/admin/semester">Set up a semester and section</Link>
        ) : (
          <p>
            {upload
              ? 'Import new classes for this course. Existing classes are kept.'
              : week.length +
                ' classes this week · Select a class to edit it, or add a period under any day.'}
          </p>
        )}
      </section>
      {group && upload && (
        <section className="card">
          <div className="tools">
            <h3>Import periods</h3>
            <button
              onClick={() => {
                const book = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(
                  book,
                  XLSX.utils.aoa_to_sheet([fields]),
                  'Timetable',
                );
                XLSX.writeFile(book, 'timetable.xlsx');
              }}
            >
              Download template
            </button>
          </div>
          <p>
            Use Mon to Sun, 24-hour times or AM/PM, and a registered subject
            code. Match teachers by employee ID, username or unique name.
            Subject codes determine the displayed names. Default type is
            Lecture.
          </p>
          <SheetGuide
            key={course.id}
            fields={fields}
            optional={['subject_name', 'room', 'slot_type']}
            busy={busy || subjects.isLoading || teachers.isLoading}
            onRead={parse}
            onReset={reset}
          />
          {!!batch.length && (
            <>
              <div className="my-4">
                {batch.map((s, i) => {
                  const g = groups.find((g) => g.id === s.section_id);
                  return (
                    <p key={i}>
                      {i + 1} · {days[s.day_of_week - 1]} {s.start_time}–
                      {s.end_time} · {g?.semester}
                      {g?.section} · {name(s)} · {faculty(s)} · {s.room} ·{' '}
                      {s.slot_type}{' '}
                      <strong className="text-ios-red">{errors[i]}</strong>
                    </p>
                  );
                })}
              </div>
              <button
                className="primary"
                disabled={busy || errors.some(Boolean)}
                onClick={() => save(batch)}
              >
                Add {batch.length} {batch.length === 1 ? 'period' : 'periods'}
              </button>
            </>
          )}
        </section>
      )}
      {draft && (
        <form
          ref={editor}
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            save([draft]);
          }}
        >
          <h3>
            {draft.id ? 'Edit class' : 'New class'} · {course.code}
          </h3>
          <fieldset disabled={busy} className="fields">
            <label>
              Day
              <select
                value={draft.day_of_week}
                onChange={(e) =>
                  edit({ ...draft, day_of_week: +e.target.value })
                }
              >
                {days.map((d, i) => (
                  <option key={d} value={i + 1}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Semester & section
              <select
                value={draft.section_id}
                onChange={(e) =>
                  edit({ ...draft, section_id: e.target.value, subject_id: '' })
                }
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    Sem {g.semester} · {g.section}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Start time
              <input
                type="time"
                required
                value={draft.start_time}
                onChange={(e) => edit({ ...draft, start_time: e.target.value })}
              />
            </label>
            <label>
              End time
              <input
                type="time"
                required
                value={draft.end_time}
                onChange={(e) => edit({ ...draft, end_time: e.target.value })}
              />
            </label>
            <label>
              Subject
              <select
                required
                value={draft.subject_id}
                onChange={(e) => edit({ ...draft, subject_id: e.target.value })}
              >
                <option value="">Choose subject</option>
                {units(target).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} · {u.name}
                  </option>
                ))}
                {draft.subject_id &&
                  !units(target).some((u) => u.id === draft.subject_id) && (
                    <option value={draft.subject_id}>
                      {name(draft)} (review)
                    </option>
                  )}
              </select>
            </label>
            <label>
              Teacher
              <select
                required
                value={draft.teacher_id}
                onChange={(e) => edit({ ...draft, teacher_id: e.target.value })}
              >
                <option value="">Choose teacher</option>
                {staff.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.emp_id}
                  </option>
                ))}
                {draft.teacher_id &&
                  !staff.some((t) => t.id === draft.teacher_id) && (
                    <option value={draft.teacher_id}>
                      {faculty(draft)} (review)
                    </option>
                  )}
              </select>
            </label>
            <label>
              Room
              <input
                placeholder="Optional"
                value={draft.room}
                onChange={(e) => edit({ ...draft, room: e.target.value })}
              />
            </label>
            <label>
              Class type
              <select
                value={draft.slot_type}
                onChange={(e) => edit({ ...draft, slot_type: e.target.value })}
              >
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </fieldset>
          {!units(target).length && (
            <Link to="/admin/semester">Set up subjects</Link>
          )}
          <div className="tools">
            <button className="primary" disabled={busy}>
              Save class
            </button>
            <button type="button" disabled={busy} onClick={reset}>
              Cancel
            </button>
            {draft.id && (
              <button
                type="button"
                disabled={busy}
                className="text-ios-red"
                onClick={() => {
                  if (confirm('Remove this period from the weekly timetable?'))
                    save([draft], true);
                }}
              >
                Remove class
              </button>
            )}
          </div>
        </form>
      )}
      {message && (
        <div role="status" className="card text-sm font-semibold">
          {message}
        </div>
      )}
      {group &&
        !upload &&
        days.map((day, i) => (
          <section key={day} className="card">
            <div className="tools">
              <h3 className="mr-auto">{day}</h3>
              <button disabled={busy} onClick={() => add(i + 1)}>
                <Plus size={15} />
                Add {day}
              </button>
            </div>
            <div className="periods">
              {week
                .filter((s) => s.day_of_week === i + 1)
                .map((s) => (
                  <button key={s.id} disabled={busy} onClick={() => open(s)}>
                    <span>
                      {s.start_time} – {s.end_time} · {s.slot_type}
                      <Pencil size={13} />
                    </span>
                    <strong>{name(s)}</strong>
                    <small>
                      {faculty(s)} · {s.room || 'No room'}
                    </small>
                  </button>
                ))}
            </div>
          </section>
        ))}
    </div>
  );
}
