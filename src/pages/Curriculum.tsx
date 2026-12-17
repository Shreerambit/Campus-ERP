import { useState } from 'react';
import {
  BookOpen,
  Download,
  FlaskConical,
  Search,
  ChevronRight,
  Check,
  Library,
  Code2,
  BrainCircuit,
  Cloud,
  ShieldCheck,
  FolderKanban,
  Smartphone,
  BarChart3,
  Globe,
  Briefcase,
  Layers,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import papers from '../lib/bca2026.json';
import content from '../lib/syllabus.json';
import './curriculum.css';

type Paper = (typeof papers)[number];
type Topic = { title: string; items: string[] };
type Section = { title: string; body: string; headings: string[] };
function UnitTopics({ unit }: { unit: Section }) {
  const { body, headings } = unit;
  const offsets = headings.map((h) => body.indexOf(h + ':'));
  if (!offsets.length) return <p>{body}</p>;
  return (
    <>
      {offsets[0] > 0 && <p>{body.slice(0, offsets[0])}</p>}
      {headings.map((h, j) => (
        <div className="sy-topic" key={h}>
          <strong>{h}</strong>
          <p>
            {body
              .slice(offsets[j] + h.length + 1, offsets[j + 1])
              .trim()
              .replace(/,$/, '')}
          </p>
        </div>
      ))}
    </>
  );
}
type Activity = { title: string; steps: string[] };
type Course = {
  outcomes: string[];
  units: Section[];
  refs: string[];
  pre: string;
  labs?: Activity[][];
  project?: Topic[];
};
const book: Record<string, Course> = content.book;
const icons = {
  DSC13: Globe,
  DSC14: BarChart3,
  DSC15: Smartphone,
  DSC16: Layers,
  COM4: Briefcase,
  DSC17: Code2,
  DSC18: BrainCircuit,
  DSC19: Cloud,
  DSC20: ShieldCheck,
  DSC21: FolderKanban,
};
const title = (p: Paper) =>
  p.category === 'DSC21'
    ? 'Project work'
    : p.category === 'COM4'
      ? 'Internships & practical skills'
      : p.name;
const roman = ['I', 'II', 'III', 'IV'];
function Info({ p }: { p: Paper }) {
  return (
    <div className="paper-info">
      <b>
        {p.code}
        {p.code === 'COM4' ? ' · Local ID' : ''}
      </b>
      <span>{p.credits} credits</span>
      <span>
        {p.ia} internal + {p.see} exam
      </span>
      <span>{p.exam} hr exam</span>
      <span>
        {[
          p.lecture ? p.lecture + ' lecture' : '',
          p.practical ? p.practical + ' practical' : '',
        ]
          .filter(Boolean)
          .join(' + ')}{' '}
        hr/week
      </span>
    </div>
  );
}
function TextList({ items }: { items: string[] }) {
  return (
    <ul>
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
function Artwork() {
  return (
    <svg className="volume" viewBox="0 0 230 160" aria-hidden="true">
      <defs>
        <linearGradient id="spine" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#b3faff" />
          <stop offset="1" stopColor="#5287ff" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="#bcdcff" opacity=".4">
        <ellipse
          cx="112"
          cy="88"
          rx="108"
          ry="38"
          transform="rotate(-24 112 88)"
        />
        <ellipse
          cx="112"
          cy="88"
          rx="105"
          ry="42"
          transform="rotate(24 112 88)"
        />
      </g>
      {[38, 19, 0].map((y, i) => (
        <g key={i} transform={'translate(0 ' + y + ')'}>
          <path
            d="M37 58L115 22L192 58V72L115 110L37 72Z"
            fill={['#987aff', '#4ecdbd', '#5d8aff'][i]}
          />
          <path d="M115 95L190 59V69L115 105Z" fill="#e8f2ff" />
          <path
            d="M37 57L115 19L193 57L115 96Z"
            fill={['#af9aff', '#7cf5de', 'url(#spine)'][i]}
          />
        </g>
      ))}
      <path
        d="M76 61L112 43L151 61L115 79Z M92 70V80L115 91L138 80V70 M151 61V81"
        fill="#2848b6"
        stroke="#243783"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        fill="#fff"
        d="M179 10l3 10 10 3-10 3-3 10-3-10-10-3 10-3zM39 93l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"
      />
    </svg>
  );
}
export default function Curriculum() {
  const { user } = useAuth();
  const own = Number(user?.student?.semester_number);
  const [term, setTerm] = useState(own === 6 ? 6 : 5);
  const [category, setCategory] = useState('');
  const [tab, setTab] = useState('Theory');
  const [query, search] = useState('');
  const [part, setPart] = useState(0);
  const [expanded, expand] = useState<string[]>(['unit0']);
  const key =
    'bca-study-2026:' +
    JSON.stringify([user?.college_id, user?.role, user?.id]);
  const [done, mark] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || '[]');
    } catch {
      return [];
    }
  });
  const [warning, warn] = useState(false);
  const rows = papers.filter((p) => p.semester === term);
  const groups = rows.filter((p) => !p.name.endsWith(' Lab'));
  const paper = groups.find((p) => p.category === category) || groups[0];
  const group = paper.category,
    subject = book[group],
    lab = rows.find((p) => p.category === group && p.name.endsWith(' Lab'));
  const sections = (c: Course) =>
    c.project ? 'Project guide' : c.units.length ? 'Theory' : 'Overview';
  const pages = [
    sections(subject),
    ...(lab ? ['Lab programs'] : []),
    ...(subject.refs.length ? ['Reading'] : []),
  ];
  const current = pages.includes(tab) ? tab : pages[0];
  const labCount = (c: Course) => c.labs?.flat().length || 0;
  const total = (f: (p: Paper) => number) => rows.reduce((a, p) => a + f(p), 0);
  const csv = [
    'code,name,semester,credits',
    ...rows.map((p) =>
      [p.code, JSON.stringify(p.name), term, p.credits].join(','),
    ),
  ].join('\r\n');
  function pick(cat: string, page = sections(book[cat]), at = 0, id = 'unit0') {
    setCategory(cat);
    setTab(page);
    search('');
    setPart(at);
    expand([id]);
    if (query.trim())
      requestAnimationFrame(() =>
        document
          .querySelector('.syllabus .sy-item[data-selected=true]')
          ?.scrollIntoView({ block: 'center' }),
      );
  }
  function fold(id: string) {
    expand(
      expanded.includes(id)
        ? expanded.filter((x) => x !== id)
        : [...expanded, id],
    );
  }
  function toggle(id: string) {
    const next = done.includes(id)
      ? done.filter((x) => x !== id)
      : [...done, id];
    mark(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      warn(true);
    }
  }
  const check = (id: string, label: string) => (
    <button
      type="button"
      className="tick"
      aria-label={'Completed · ' + label}
      aria-pressed={done.includes(id)}
      title="Mark complete"
      onClick={() => toggle(id)}
    >
      {done.includes(id) && <Check size={15} />}
    </button>
  );
  const q = query
    .trim()
    .toLowerCase()
    .replace(/viva-voce/g, 'viva voce');
  const results: {
    cat: string;
    label: string;
    page: string;
    part: number;
    id: string;
  }[] = [];
  if (q)
    for (const p of groups) {
      const cat = p.category,
        c = book[cat];
      function add(
        label: string,
        body: string,
        page: string,
        id: string,
        part = 0,
      ) {
        if ((label + ' ' + body).toLowerCase().includes(q))
          results.push({ cat, label, page, id, part });
      }
      add(
        p.name,
        [cat, p.code, c.pre, ...c.outcomes].join(' '),
        sections(c),
        'outcomes',
      );
      c.units.forEach((u, i) =>
        add('Unit ' + roman[i] + ' · ' + u.title, u.body, 'Theory', 'unit' + i),
      );
      if (c.labs) {
        const l = rows.find(
          (r) => r.category === cat && r.name.endsWith(' Lab'),
        )!;
        add(l.name, l.code + ' lab programs practical', 'Lab programs', 'lab0');
        c.labs.forEach((a, j) =>
          a.forEach((x, i) =>
            add(
              (j ? 'B' : 'A') + (i + 1) + ' · ' + x.title,
              x.steps.join(' '),
              'Lab programs',
              'lab' + i,
              j,
            ),
          ),
        );
      }
      c.project?.forEach((x, i) =>
        add(x.title, x.items.join(' '), 'Project guide', 'unit' + i),
      );
      if (c.refs.length) add('Reading list', c.refs.join(' '), 'Reading', '');
    }
  const units = subject.project || subject.units;
  const exercises = subject.labs?.[part] || [];
  const studied = units.filter((_, i) =>
    done.includes(group + '-unit' + i),
  ).length;
  const complete =
    subject.labs?.reduce(
      (v, a, j) =>
        v + a.filter((_, i) => done.includes(group + '-' + j + '-' + i)).length,
      0,
    ) || 0;
  return (
    <div className="syllabus">
      <header className="sy-hero">
        <Artwork />
        <div className="sy-kicker">
          Bagalkot University, Jamkhandi · 2026–27
        </div>
        <h1>BCA curriculum</h1>
        <div className="sy-switch">
          {[5, 6].map((n) => (
            <button
              key={n}
              aria-pressed={term === n}
              onClick={() => {
                setTerm(n);
                pick(n === 5 ? 'DSC13' : 'DSC17');
              }}
            >
              Semester {n}
              {own === n && <small> · Yours</small>}
            </button>
          ))}
        </div>
        <div className="sy-stats">
          {[
            rows.length + ' papers',
            total((p) => p.credits) + ' credits',
            total((p) => p.ia + p.see) + ' marks',
            total((p) => p.lecture + p.practical) + ' hours/week',
          ].map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </header>
      <div className="sy-search">
        <Search size={19} />
        <input
          aria-label="Search semester"
          placeholder={'Search topics, labs or codes'}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {query && (
          <button aria-label="Clear search" onClick={() => search('')}>
            <X size={18} />
          </button>
        )}
      </div>
      {q ? (
        <section className="card sy-results">
          <h2>
            {results.length} results in semester {term}
          </h2>
          {!results.length && (
            <p>Try another topic or switch semesters above.</p>
          )}
          {results.map((x, i) => (
            <button key={i} onClick={() => pick(x.cat, x.page, x.part, x.id)}>
              <small>
                {title(groups.find((g) => g.category === x.cat)!)} · {x.page}
              </small>
              {x.label}
            </button>
          ))}
        </section>
      ) : (
        <div className="sy-grid">
          <aside>
            <div className="sy-kicker">Subjects</div>
            <select
              aria-label="Choose subject"
              value={group}
              onChange={(e) => pick(e.target.value)}
            >
              {groups.map((p) => (
                <option key={p.code} value={p.category}>
                  {title(p)}
                </option>
              ))}
            </select>
            {groups.map((p) => {
              const Icon = icons[p.category],
                c = book[p.category];
              return (
                <button
                  key={p.code}
                  aria-pressed={group === p.category}
                  onClick={() => pick(p.category)}
                >
                  <Icon size={19} />
                  <span>
                    {title(p)}
                    <small>
                      {c.project
                        ? 'Report & evaluation'
                        : !c.units.length
                          ? 'Requirements'
                          : '4 units' +
                            (c.labs ? ' · ' + labCount(c) + ' labs' : '')}
                    </small>
                  </span>
                </button>
              );
            })}
          </aside>
          <article className="card" key={group}>
            <div className="sy-kicker">
              {group} · Semester {term}
            </div>
            <h2>{paper.name}</h2>
            <div className="sy-tabs">
              {pages.map((t) => (
                <button
                  key={t}
                  aria-pressed={current === t}
                  onClick={() => pick(group, t)}
                >
                  {t === 'Lab programs' ? (
                    <FlaskConical size={16} />
                  ) : t === 'Reading' ? (
                    <Library size={16} />
                  ) : (
                    <BookOpen size={16} />
                  )}
                  {t}
                </button>
              ))}
            </div>
            {current === 'Lab programs' && lab ? (
              <section key="lab">
                <h3>{lab.name}</h3>
                <Info p={lab} />
                <p>Prerequisite · Basic programming knowledge</p>
                <div className="sy-parts">
                  {subject.labs!.map((a, i) => (
                    <button
                      key={i}
                      aria-pressed={part === i}
                      onClick={() => pick(group, current, i)}
                    >
                      Part {i ? 'B' : 'A'} · {a.length}
                    </button>
                  ))}
                </div>
                <div className="sy-caption">
                  {complete} of {labCount(subject)} programs completed
                </div>
                {exercises.map((ex, i) => {
                  const id = 'lab' + i,
                    code = (part ? 'B' : 'A') + (i + 1),
                    open = expanded.includes(id);
                  return (
                    <div
                      key={part + id}
                      className="sy-item"
                      data-selected={open}
                    >
                      <div className="sy-row">
                        {check(group + '-' + part + '-' + i, code)}
                        {ex.steps.length ? (
                          <button aria-expanded={open} onClick={() => fold(id)}>
                            <b>{code}</b>
                            <span>{ex.title}</span>
                            <ChevronRight size={16} />
                          </button>
                        ) : (
                          <div>
                            <b>{code}</b>
                            <span>{ex.title}</span>
                          </div>
                        )}
                      </div>
                      {open && !!ex.steps.length && (
                        <div className="sy-steps">
                          {ex.steps.map((s, k) => (
                            <p
                              key={k}
                              className={
                                /^[•▪]|^o /.test(s) ? 'indent-step' : ''
                              }
                            >
                              {s}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            ) : current === 'Reading' ? (
              <section>
                <h3>Books and learning resources</h3>
                <TextList items={subject.refs} />
              </section>
            ) : (
              <section key={group}>
                <Info p={paper} />
                {subject.pre && <p>Prerequisite · {subject.pre}</p>}
                {subject.outcomes.length > 0 &&
                  (subject.units.length ? (
                    <details open={expanded.includes('outcomes')}>
                      <summary>Learning outcomes</summary>
                      <TextList items={subject.outcomes} />
                    </details>
                  ) : (
                    <>
                      <TextList items={subject.outcomes} />
                      <p>
                        COM4 is the university category used as a local ID. The
                        university lists no individual units or lab programs for
                        this paper.
                      </p>
                    </>
                  ))}
                {!!units.length && (
                  <div className="sy-caption">
                    <span>
                      {studied} of {units.length}{' '}
                      {subject.project ? 'sections' : 'units'} reviewed
                    </span>
                    <button
                      onClick={() =>
                        expand(
                          units.every((_, i) => expanded.includes('unit' + i))
                            ? []
                            : units.map((_, i) => 'unit' + i),
                        )
                      }
                    >
                      {units.every((_, i) => expanded.includes('unit' + i))
                        ? 'Collapse all'
                        : 'Expand all'}
                    </button>
                  </div>
                )}
                {units.map((u: Section | Topic, i) => {
                  const id = 'unit' + i,
                    open = expanded.includes(id);
                  return (
                    <div className="sy-item" key={id} data-selected={open}>
                      <div className="sy-row">
                        {check(group + '-' + id, u.title)}
                        <button aria-expanded={open} onClick={() => fold(id)}>
                          <span>
                            {!subject.project && (
                              <small>Unit {roman[i]} · 13 hours</small>
                            )}
                            {u.title}
                          </span>
                          <ChevronRight size={17} />
                        </button>
                      </div>
                      {open && (
                        <div className="sy-steps">
                          {'items' in u ? (
                            <TextList items={u.items} />
                          ) : (
                            <UnitTopics unit={u} />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}
            {warning && (
              <p role="alert">
                Browser storage is unavailable. Checks will last until you leave
                this page.
              </p>
            )}
          </article>
        </div>
      )}
      <footer className="card">
        <details>
          <summary>Program outcomes and credit system</summary>
          {content.program.map((s) => (
            <details key={s.title}>
              <summary>{s.title}</summary>
              <TextList items={s.items} />
            </details>
          ))}
          <p>
            Credits and assessment weights follow the university program
            structure wherever individual descriptions differ.
          </p>
        </details>
        <div className="sy-links">
          <a
            download={'BCA-semester-' + term + '.csv'}
            href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}
          >
            <Download size={15} />
            Subject CSV
          </a>
          {user?.role === 'admin' && <Link to="/import">Import records</Link>}
          <small>Study checks are personal to this browser.</small>
        </div>
      </footer>
    </div>
  );
}
