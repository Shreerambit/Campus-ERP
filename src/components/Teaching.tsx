import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useClasses, readAll } from '../lib/classes';
import { supabase } from '../lib/supabase';
import papers from '../lib/bca2026.json';
import syllabus from '../lib/syllabus.json';
import { Link } from 'react-router-dom';
function topics(s: any) {
  const alias = {
    'BVVS-IT': 'DSC13',
    'BVVS-DA': 'DSC14',
    'BVVS-MAD': 'DSC15',
    'BVVS-SE': 'DSC16',
  };
  const paper = papers.find(
    (p) =>
      p.semester === s.semester &&
      (p.code === s.code ||
        p.category === alias[s.code] ||
        p.name.toLowerCase() === s.name.toLowerCase()),
  );
  const c = paper && (syllabus.book as any)[paper.category];
  if (!c) return [];
  const list: { unit: string; title: string; body: string; id: string }[] = [];
  function add(unit: string, title: string, body: string) {
    list.push({ unit, title, body, id: unit + ' · ' + title });
  }
  if (paper!.name.endsWith(' Lab'))
    c.labs?.forEach((a: any[], i: number) =>
      a.forEach((x, j) =>
        add(
          i ? 'Part B' : 'Part A',
          j + 1 + '. ' + x.title,
          x.steps.join('\n'),
        ),
      ),
    );
  else if (c.project)
    c.project.forEach((a: any) => add('Project', a.title, a.items.join('\n')));
  else if (!c.units.length)
    add('Internship', paper!.name, c.outcomes.join('\n'));
  else
    c.units.forEach((u: any, i: number) => {
      const unit = 'Unit ' + (i + 1) + ' · ' + u.title;
      const points = u.headings.map((h: string) => u.body.indexOf(h + ':'));
      if (points.length) {
        if (points[0] > 0) add(unit, u.title, u.body.slice(0, points[0]));
        points.forEach((n: number, j: number) =>
          add(unit, u.headings[j], u.body.slice(n, points[j + 1])),
        );
      } else {
        const segments = u.body
          .split(/(?<=\.)\s+(?=[A-Z])|;\s+|,\s+(?![^()]*\))/)
          .filter(Boolean);
        segments.forEach((x: string, j: number) =>
          add(unit, j + 1 + '. ' + x, x),
        );
      }
    });
  return list;
}
const states = ['Not Started', 'In Progress', 'Completed', 'Needs Revision'];
export default function Teaching() {
  const { choices, slots, me, cid, loading, error } = useClasses();
  const [now, tick] = useState(new Date()),
    [choice, pick] = useState('');
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const clock = now.toTimeString().slice(0, 8);
  const today = slots
    .filter((x) => x.day_of_week % 7 === now.getDay())
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const next = today.find((x) => x.start_time > clock);
  const focus = today.find((x) => x.end_time > clock) || today.at(-1);
  const current =
    choices.find((c) => c.key === choice) ||
    choices.find(
      (c) => c.key === focus?.section_id + '/' + focus?.subject_id,
    ) ||
    choices[0];
  if (loading) return <p>Loading your classes…</p>;
  if (error)
    return <p role="alert">Unable to load assignments. Refresh and retry.</p>;
  return (
    <div className="studio mb-4">
      <section className="card">
        <h2>Today’s classes</h2>
        {!today.length && <p>No classes scheduled today.</p>}
        <div className="periods">
          {today.map((x) => {
            const c = choices.find(
              (c) => c.key === x.section_id + '/' + x.subject_id,
            );
            return (
              <button
                key={x.id}
                disabled={!c}
                aria-pressed={c === current}
                onClick={() => pick(c!.key)}
              >
                <span>
                  {x.start_time.slice(0, 5)} – {x.end_time.slice(0, 5)} ·{' '}
                  {x.end_time <= clock
                    ? 'Completed'
                    : x.start_time <= clock
                      ? 'Ongoing'
                      : x === next
                        ? 'Next'
                        : 'Upcoming'}
                </span>
                <strong>{c?.s.name || 'Check assignment'}</strong>
                <small>
                  {c?.course.code} · Semester {c?.g.semester} · Section{' '}
                  {c?.g.section} · {x.room || 'Room pending'}
                </small>
              </button>
            );
          })}
        </div>
      </section>
      <section className="card">
        <h2>Teaching progress</h2>
        {current ? (
          <>
            <label>
              Teaching class
              <select
                value={current.key}
                onChange={(e) => pick(e.target.value)}
              >
                {choices.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <Tracker key={current.key} c={current} cid={cid!} teacher={me.id} />
          </>
        ) : (
          <p>
            No assigned classes. Ask your college admin to check your teaching
            assignments.
          </p>
        )}
      </section>
    </div>
  );
}
function Tracker({ c, cid, teacher }: any) {
  const list = c.course.code.toUpperCase() === 'BCA' ? topics(c.s) : [];
  const log = useQuery({
    queryKey: ['teaching', cid, teacher, c.key],
    queryFn: async () =>
      (
        await readAll('teaching_log', cid, {
          section_id: c.g.id,
          subject_id: c.s.id,
          teacher_id: teacher,
        })
      ).sort((a, b) => b.created_at.localeCompare(a.created_at)),
  });
  const [chosen, pick] = useState(''),
    [msg, say] = useState(''),
    [busy, wait] = useState(false);
  if (!list.length)
    return (
      <p>
        This subject has no matching syllabus. Check the subject code with the
        administrator.
      </p>
    );
  if (log.isLoading) return <p>Reading teaching history…</p>;
  if (log.isError)
    return (
      <p role="alert">
        Teaching history unavailable.{' '}
        <button onClick={() => log.refetch()}>Retry</button>
      </p>
    );
  const entries = log.data || [],
    last = entries[0];
  const record = (x: any) => entries.find((a) => a.topic === x.id);
  const status = (x: any) => record(x)?.status || states[0];
  const active = list.find((x) => x.id === (chosen || last?.topic)) || list[0];
  const next = list.find((x) => x !== active && status(x) !== states[2]);
  const percent = (xs: typeof list) =>
    Math.round(
      (100 * xs.filter((x) => status(x) === states[2]).length) / xs.length,
    );
  const count = list.filter((x) => status(x) === states[2]).length;
  const revision = list.filter((x) => status(x) === states[3]);
  return (
    <>
      <div className="tools">
        <b>{percent(list)}% complete</b>
        <progress max="100" value={percent(list)} />
        <small>
          {count} completed · {list.length - count} remaining
        </small>
      </div>
      <h3 className="mt-3">{active.unit}</h3>
      <b>{active.title}</b>
      <p>
        Last taught · {last?.topic || 'No saved class yet'}
        <br />
        Stopped at · {last?.stopped || '—'}
        <br />
        Next unfinished topic · {next?.id || 'None'}
        <br />
        Needs revision · {revision.map((x) => x.title).join(', ') || 'None'}
      </p>
      <details className="my-3">
        <summary>All units and topics</summary>
        {[...new Set(list.map((x) => x.unit))].map((unit) => {
          const items = list.filter((x) => x.unit === unit);
          return (
            <details key={unit} className="p-2">
              <summary>
                {unit} · {percent(items)}%
              </summary>
              {items.map((x) => (
                <button
                  disabled={busy}
                  key={x.id}
                  onClick={() => {
                    pick(x.id);
                    say('');
                  }}
                >
                  {status(x)} · {x.title}
                </button>
              ))}
            </details>
          );
        })}
      </details>
      <form
        key={active.id + last?.id}
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          say('');
          const f = new FormData(e.currentTarget);
          try {
            const { error } = await supabase!.from('teaching_log').insert({
              college_id: cid,
              teacher_id: teacher,
              section_id: c.g.id,
              subject_id: c.s.id,
              topic: active.id,
              status: f.get('state'),
              stopped: f.get('stop'),
              notes: f.get('notes'),
            });
            if (error) throw error;
            await log.refetch();
            say('Progress saved.');
          } catch {
            say('Could not save. Check your assignment and connection.');
          } finally {
            wait(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Current topic
            <select
              value={active.id}
              onChange={(e) => {
                pick(e.target.value);
                say('');
              }}
            >
              {list.map((x) => (
                <option key={x.id}>{x.id}</option>
              ))}
            </select>
          </label>
          <p className="whitespace-pre-line">{active.body}</p>
          <div className="fields">
            <label>
              Topic status
              <select name="state" defaultValue={status(active)}>
                {states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Stopped at
              <input
                name="stop"
                required
                maxLength={500}
                defaultValue={record(active)?.stopped}
              />
            </label>
          </div>
          <label>
            Teaching notes
            <textarea name="notes" maxLength={1500} />
          </label>
          <div className="tools">
            <button className="primary">Save progress</button>
            <Link to="/curriculum">Full curriculum</Link>
          </div>
        </fieldset>
      </form>
      <p role="status">{msg}</p>
      <details>
        <summary>Class history ({entries.length})</summary>
        {entries.map((x) => (
          <p className="my-2" key={x.id}>
            {new Date(x.created_at).toLocaleString()} · {x.topic} · {x.status}
            <br />
            {x.stopped} · {x.notes}
          </p>
        ))}
      </details>
    </>
  );
}
