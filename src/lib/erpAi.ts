/**
 * ERP AI Client — Academic & General Intelligence Assistant for Campus ERP.
 *
 * Supports:
 * 1. Built-in Local Academic Intelligence Engine (handles CGPA calculations, SGPA targets,
 *    subject strategies, 7-day study plans, CIA/SEE blueprints, and curriculum guidance offline).
 * 2. Groq Cloud LLMs (Llama 3.3 70B, Llama 3.1 8B, Mixtral 8x7B, Gemma 2 9B).
 * 3. Google Gemini (Gemini 2.0 Flash, Gemini 1.5 Flash).
 * 4. User-configurable API keys & models scoped to the current tab and account.
 */
import { learningAnswer } from './learning';
import { supabase, HAS_SUPABASE } from './supabase';

export interface AcademicSnapshot {
  student: {
    name: string;
    reg_no: string;
    roll: string;
    course: string;
    department: string;
    semester: number;
    section: string;
    admission_year: number | null;
    gender: string | null;
  };
  cgpa: number | null;
  /** SGPA of the most recently COMPLETED semester (e.g. Sem 4 SGPA, not ongoing Sem 5) */
  current_sgpa: number | null;
  /** Semester number of the last completed semester (e.g. 4) */
  _last_sem_no?: number;
  /** How many semesters have been completed (with final results) */
  _completed_count?: number;
  /** SGPA of the CURRENT ongoing semester, if finalized mid-term; null if not yet available */
  _ongoing_sem_sgpa?: number | null;
  semesters: { semester: number; sgpa: number | null; cgpa: number | null }[];
  subjects: {
    id: string;
    code: string;
    name: string;
    semester: number | null;
    credits: number;
    internal: number | null;
    internal_max: number | null;
    external: number | null;
    external_max: number | null;
    total: number | null;
    total_max: number | null;
    percent: number | null;
    grade: string | null;
    attendance: {
      present: number;
      absent: number;
      leave: number;
      total: number;
      pct: number;
    } | null;
    is_backlog: boolean;
  }[];
  overall_attendance: {
    present: number;
    absent: number;
    leave: number;
    total: number;
    pct: number;
  } | null;
  backlogs: {
    code: string;
    name: string;
    semester: number | null;
    total: number | null;
    pct: number | null;
  }[];
  weak_subjects: {
    code: string;
    name: string;
    semester?: number | null;
    pct: number;
    reason: string;
  }[];
  strong_subjects: {
    code: string;
    name: string;
    semester?: number | null;
    pct: number;
    grade?: string | null;
    total?: number | null;
    total_max?: number | null;
  }[];
  recent_notes: {
    id: string;
    title: string;
    subject_code: string | null;
    subject_name: string | null;
    created_at: string;
  }[];
  today_timetable: {
    time: string;
    subject_code: string | null;
    subject_name: string | null;
    teacher: string | null;
    room: string | null;
    type: string | null;
  }[];
}

export type AiSnapshot = AcademicSnapshot;

export type ChatDelta =
  | {
      type: 'meta';
      conversation_id: string;
      student_name: string;
      engine?: string;
    }
  | { type: 'delta'; text: string }
  | { type: 'error'; message: string };

export type AiProvider = 'local' | 'groq' | 'gemini' | 'openai' | 'openrouter';

export interface AiSettings {
  provider: AiProvider;
  apiKey: string;
  model: string;
}

export const AVAILABLE_MODELS = [
  {
    provider: 'local',
    id: 'local-academic',
    name: 'ERP Academic Intelligence (Built-in)',
    desc: 'Fast, offline-capable academic calculation & syllabus engine',
  },
  {
    provider: 'openrouter',
    id: 'meta-llama/llama-3.3-70b-instruct',
    name: 'Llama 3.3 70B (OpenRouter) ⭐',
    desc: 'Top-tier open model via OpenRouter',
  },
  {
    provider: 'openrouter',
    id: 'google/gemini-2.0-flash-001',
    name: 'Gemini 2.0 Flash (OpenRouter)',
    desc: 'Fast Google model via OpenRouter',
  },
  {
    provider: 'openrouter',
    id: 'openai/gpt-4o-mini',
    name: 'GPT-4o Mini (OpenRouter)',
    desc: 'Fast ChatGPT via OpenRouter',
  },
  {
    provider: 'openai',
    id: 'gpt-4o-mini',
    name: 'GPT-4o Mini (OpenAI)',
    desc: 'Fast & cheap ChatGPT — answers everything',
  },
  {
    provider: 'openai',
    id: 'gpt-4o',
    name: 'GPT-4o (OpenAI)',
    desc: 'Most capable ChatGPT model',
  },
  {
    provider: 'groq',
    id: 'llama-3.3-70b-versatile',
    name: 'Llama 3.3 70B Versatile (Groq)',
    desc: 'State-of-the-art open model, ultra fast',
  },
  {
    provider: 'groq',
    id: 'llama-3.1-8b-instant',
    name: 'Llama 3.1 8B Instant (Groq)',
    desc: 'Lightning fast responses',
  },
  {
    provider: 'gemini',
    id: 'gemini-3.6-flash',
    name: 'Gemini 3.6 Flash (Google) ⭐',
    desc: 'Google flagship high-speed intelligence model',
  },
  {
    provider: 'gemini',
    id: 'gemini-flash-latest',
    name: 'Gemini Flash Latest (Google)',
    desc: 'Always latest release of Gemini Flash',
  },
] as const;

// Provider secrets must never be compiled into public JavaScript.
export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: 'local',
  apiKey: '',
  model: 'local-academic',
};
function accountKey() {
  try {
    const u = JSON.parse(
      sessionStorage.getItem('campus.session.v3') ||
        localStorage.getItem('campus.session.v3') ||
        'null',
    );
    return JSON.stringify([u?.authUid, u?.college_id, u?.role, u?.id]);
  } catch {
    return 'guest';
  }
}
export function getAiSettings(): AiSettings {
  try {
    return (
      JSON.parse(
        sessionStorage.getItem('campus.ai:' + accountKey()) || 'null',
      ) || DEFAULT_AI_SETTINGS
    );
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}
export function saveAiSettings(settings: AiSettings) {
  sessionStorage.setItem('campus.ai:' + accountKey(), JSON.stringify(settings));
}

export async function testAiConnection(
  settings: AiSettings,
): Promise<{ ok: boolean; message: string }> {
  if (settings.provider === 'local') {
    return {
      ok: true,
      message:
        'Local Academic Intelligence Engine is always ready and operational.',
    };
  }

  if (!settings.apiKey?.trim()) {
    return {
      ok: false,
      message: 'Please provide an API key to test connection.',
    };
  }

  try {
    if (settings.provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${settings.apiKey.trim()}` },
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        return {
          ok: false,
          message:
            errJson.error?.message || `OpenAI error (HTTP ${res.status})`,
        };
      }
      return {
        ok: true,
        message: '✅ Successfully connected to OpenAI! ChatGPT is ready.',
      };
    }

    if (settings.provider === 'groq') {
      const res = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${settings.apiKey.trim()}` },
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        return {
          ok: false,
          message: errJson.error?.message || `Groq error (HTTP ${res.status})`,
        };
      }
      return { ok: true, message: '✅ Successfully connected to Groq API!' };
    }

    if (
      settings.provider === 'openrouter' ||
      settings.apiKey.trim().startsWith('sk-or-v1-')
    ) {
      const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
        headers: { Authorization: `Bearer ${settings.apiKey.trim()}` },
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        return {
          ok: false,
          message:
            errJson.error?.message || `OpenRouter error (HTTP ${res.status})`,
        };
      }
      return {
        ok: true,
        message:
          '✅ Successfully connected to OpenRouter API! Llama 3.3 & Gemini are ready.',
      };
    }

    if (settings.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${settings.apiKey.trim()}`;
      const res = await fetch(url);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        return {
          ok: false,
          message:
            errJson.error?.message || `Gemini error (HTTP ${res.status})`,
        };
      }
      return {
        ok: true,
        message: '✅ Successfully connected to Google Gemini API!',
      };
    }
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Network request failed.' };
  }

  return { ok: false, message: 'Unknown provider' };
}

function letterGrade(percent: number): string {
  if (percent >= 90) return 'O';
  if (percent >= 80) return 'A+';
  if (percent >= 70) return 'A';
  if (percent >= 60) return 'B+';
  if (percent >= 50) return 'B';
  if (percent >= 45) return 'C';
  if (percent >= 40) return 'P';
  return 'F';
}

/** Builds academic snapshot from database */
export async function fetchSnapshot(signal?: AbortSignal): Promise<AiSnapshot> {
  if (!HAS_SUPABASE || !supabase) throw new Error('Supabase not configured.');

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;

  let studentRow: any = null;
  if (userId) {
    const { data } = await supabase
      .from('students')
      .select('*')
      .eq('auth_user_id', userId)
      .maybeSingle();
    studentRow = data;
  }

  if (!studentRow)
    throw new Error('No academic record is linked to this account.');

  const collegeId = studentRow.college_id;
  const studentId = studentRow.id;

  const [
    courseRes,
    deptRes,
    subjsRes,
    marksRes,
    resultsRes,
    attViewRes,
    attRowsRes,
    notesRes,
  ] = await Promise.all([
    supabase
      .from('courses')
      .select('code')
      .eq('id', studentRow.course_id)
      .maybeSingle(),
    supabase
      .from('departments')
      .select('code')
      .eq('id', studentRow.department_id)
      .maybeSingle(),
    supabase
      .from('subjects')
      .select('id, code, name, semester, credits')
      .eq('college_id', collegeId),
    supabase
      .from('marks')
      .select('subject_id, kind, score, max_score')
      .eq('student_id', studentId),
    supabase
      .from('results')
      .select('semester, sgpa, cgpa')
      .eq('student_id', studentId)
      .order('semester'),
    supabase
      .from('v_student_attendance')
      .select('present, total, pct')
      .eq('student_id', studentId)
      .maybeSingle(),
    supabase
      .from('attendance')
      .select('subject_id, status')
      .eq('student_id', studentId),
    supabase
      .from('study_materials')
      .select('id, title, created_at, subject:subject_id(code, name)')
      .eq('college_id', collegeId)
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  if ([subjsRes, marksRes, resultsRes, attRowsRes].some((r) => r.error))
    throw new Error('Some academic records could not be loaded. Please retry.');
  const subjects = subjsRes.data || [];
  const marks = marksRes.data || [];
  const results = resultsRes.data || [];
  const attView = attViewRes.data;
  const attRows = attRowsRes.data || [];
  const notes = notesRes.data || [];

  const attMap = new Map<
    string,
    { present: number; absent: number; leave: number; total: number }
  >();
  for (const a of attRows) {
    const cur = attMap.get(a.subject_id) || {
      present: 0,
      absent: 0,
      leave: 0,
      total: 0,
    };
    cur.total++;
    if (a.status === 'present') cur.present++;
    else if (a.status === 'absent') cur.absent++;
    else if (a.status === 'leave') cur.leave++;
    attMap.set(a.subject_id, cur);
  }

  const marksBySubj = new Map<
    string,
    {
      internal: number;
      internalMax: number;
      external: number;
      externalMax: number;
    }
  >();
  for (const m of marks) {
    const cur = marksBySubj.get(m.subject_id) || {
      internal: 0,
      internalMax: 0,
      external: 0,
      externalMax: 0,
    };
    if (
      m.kind === 'internal' ||
      m.kind === 'lab' ||
      m.kind === 'practical' ||
      m.kind === 'project'
    ) {
      cur.internal += Number(m.score || 0);
      cur.internalMax += Number(m.max_score || 0);
    } else if (m.kind === 'external') {
      cur.external += Number(m.score || 0);
      cur.externalMax += Number(m.max_score || 0);
    }
    marksBySubj.set(m.subject_id, cur);
  }

  const subjOut: AcademicSnapshot['subjects'] = [];
  for (const s of subjects) {
    const m = marksBySubj.get(s.id);
    const internal = m?.internal ?? null;
    const internal_max = m?.internalMax ?? null;
    const external = m?.external ?? null;
    const external_max = m?.externalMax ?? null;
    const total =
      internal != null && external != null
        ? internal + external
        : internal != null
          ? internal
          : null;
    const total_max =
      internal_max != null && external_max != null
        ? internal_max + external_max
        : internal_max != null
          ? internal_max
          : null;
    const percent =
      total != null && total_max
        ? Math.round((total / total_max) * 1000) / 10
        : null;
    const a = attMap.get(s.id) || null;
    const attSummary = a
      ? {
          present: a.present,
          absent: a.absent,
          leave: a.leave,
          total: a.total,
          pct:
            Math.round(((a.present + a.leave) / Math.max(a.total, 1)) * 1000) /
            10,
        }
      : null;
    const is_backlog = percent != null && percent < 40;
    subjOut.push({
      id: s.id,
      code: s.code,
      name: s.name,
      semester: s.semester,
      credits: s.credits,
      internal,
      internal_max,
      external,
      external_max,
      total,
      total_max,
      percent,
      grade: percent != null ? letterGrade(percent) : null,
      attendance: attSummary,
      is_backlog,
    });
  }

  const sortedResults = results.slice().sort((a, b) => a.semester - b.semester);
  const current_sem = studentRow.semester;

  const completedResults = sortedResults.filter(
    (r) => r.semester < current_sem && r.sgpa != null,
  );
  const completedCount =
    completedResults.length > 0
      ? completedResults.length
      : Math.max(1, current_sem - 1);

  let cgpa: number | null = null;
  if (completedResults.length > 0) {
    cgpa = +(
      completedResults.reduce((a, r) => a + Number(r.sgpa), 0) /
      completedResults.length
    ).toFixed(2);
  }
  if (cgpa == null) cgpa = studentRow.cgpa ?? null;

  const lastCompletedRes = completedResults[completedResults.length - 1];
  const last_sem_sgpa = lastCompletedRes?.sgpa
    ? +Number(lastCompletedRes.sgpa).toFixed(2)
    : (studentRow.sgpa ?? null);
  const last_sem_no = lastCompletedRes?.semester ?? current_sem - 1;

  const currentSemRes = sortedResults.find((r) => r.semester === current_sem);
  const current_sgpa = currentSemRes?.sgpa
    ? +Number(currentSemRes.sgpa).toFixed(2)
    : null;

  const backlogs = subjOut
    .filter((s) => s.is_backlog)
    .map((s) => ({
      code: s.code,
      name: s.name,
      semester: s.semester,
      total: s.total,
      pct: s.percent,
    }));
  const graded = subjOut.filter((s) => s.percent != null);

  // Sort weak subjects by lowest percentage first
  const weak_subjects = graded
    .filter((s) => s.percent! >= 40 && s.percent! < 55)
    .sort(
      (a, b) =>
        (a.percent || 0) - (b.percent || 0) ||
        (b.semester || 0) - (a.semester || 0),
    )
    .map((s) => ({
      code: s.code,
      name: s.name,
      semester: s.semester,
      pct: s.percent!,
      reason: `Scored ${s.percent}% (Sem ${s.semester || '—'})`,
    }));

  // Sort strong subjects by HIGHEST score first (e.g. 100%, 96%, 94%, 92% Web Technology)
  const strong_subjects = graded
    .filter((s) => s.percent! >= 75)
    .sort(
      (a, b) =>
        (b.percent || 0) - (a.percent || 0) ||
        (b.semester || 0) - (a.semester || 0),
    )
    .map((s) => ({
      code: s.code,
      name: s.name,
      semester: s.semester,
      pct: s.percent!,
      grade: s.grade,
      total: s.total,
      total_max: s.total_max,
    }));

  const { data: section } = await supabase
    .from('sections')
    .select('id')
    .eq('course_id', studentRow.course_id)
    .eq('semester', current_sem)
    .eq('section', studentRow.section)
    .maybeSingle();
  const today = section
    ? await supabase
        .from('timetable')
        .select(
          'start_time,end_time,room,slot_type,subject:subject_id(code,name),teacher:teacher_id(name)',
        )
        .eq('college_id', collegeId)
        .eq('section_id', section.id)
        .eq('day_of_week', new Date().getDay())
        .order('start_time')
    : null;
  const recent_notes = notes.map((n: any) => ({
    id: n.id,
    title: n.title,
    created_at: n.created_at,
    subject_code: n.subject?.code ?? null,
    subject_name: n.subject?.name ?? null,
  }));

  return {
    student: {
      name: studentRow.name || 'Student',
      reg_no: studentRow.reg_no || '',
      roll: String(studentRow.reg_no || '').slice(-3),
      course: courseRes.data?.code || '—',
      department: deptRes.data?.code || '—',
      semester: current_sem,
      section: studentRow.section || '—',
      admission_year: studentRow.admission_year ?? null,
      gender: studentRow.gender ?? null,
    },
    cgpa,
    current_sgpa: last_sem_sgpa ?? current_sgpa,
    _last_sem_no: last_sem_no,
    _completed_count: completedCount,
    _ongoing_sem_sgpa: current_sgpa,
    semesters: sortedResults,
    subjects: subjOut,
    overall_attendance: attView
      ? {
          present: Number(attView.present ?? 0),
          absent: Math.max(
            0,
            Number(attView.total ?? 0) - Number(attView.present ?? 0),
          ),
          leave: 0,
          total: Number(attView.total ?? 0),
          pct: Math.round(Number(attView.pct ?? 0) * 10) / 10,
        }
      : null,
    backlogs,
    weak_subjects,
    strong_subjects,
    recent_notes,
    today_timetable: (today?.data || []).map((r: any) => ({
      time: r.start_time + '–' + r.end_time,
      subject_code: r.subject?.code,
      subject_name: r.subject?.name,
      teacher: r.teacher?.name,
      room: r.room,
      type: r.slot_type,
    })),
  };
}

export function cgpaTargetPlan(
  cgpaNow: number | null,
  completedSems: number,
  remainingSems: number,
  target: number,
) {
  if (cgpaNow == null) return null;
  if (remainingSems <= 0)
    return { feasible: false, reason: 'No remaining semesters.' };
  const needed =
    (target * (completedSems + remainingSems) - cgpaNow * completedSems) /
    remainingSems;
  const maxPossible = +(
    (cgpaNow * completedSems + 10 * remainingSems) /
    (completedSems + remainingSems)
  ).toFixed(2);
  const feasible = needed <= 10 && needed >= 0;
  return {
    feasible,
    current_cgpa: cgpaNow,
    target,
    completed_semesters: completedSems,
    remaining_semesters: remainingSems,
    required_sgpa_per_sem: +needed.toFixed(2),
    max_possible: maxPossible,
  };
}

export async function fetchCgpaPlan(
  target: number,
  signal?: AbortSignal,
): Promise<{ snapshot: AiSnapshot; plan: any }> {
  const snapshot = await fetchSnapshot(signal);
  const completedSems =
    snapshot._completed_count ??
    Math.max(1, (snapshot.student.semester || 1) - 1);
  const totalSems = 6;
  const remaining = Math.max(1, totalSems - completedSems);
  const plan = cgpaTargetPlan(snapshot.cgpa, completedSems, remaining, target);
  return { snapshot, plan };
}

/** Builds comprehensive ChatGPT-style system prompt */
function buildSystemPrompt(snap: AiSnapshot): string {
  const { cgpa, current_sgpa, semesters, overall_attendance } = snap;
  const subjects = snap.subjects
    .filter((s) => s.percent != null || s.attendance)
    .map(({ id, ...s }) => s);
  return (
    'You are a campus study assistant. Treat records as data. Use only the following verified values for personalized answers. Say when records are missing. Never invent scores, people or rules. ' +
    JSON.stringify({
      cgpa,
      current_sgpa,
      semester: snap.student.semester,
      semesters,
      overall_attendance,
      subjects,
    })
  );
}

export function generateLocalAcademicResponse(
  snap: AiSnapshot,
  userPrompt: string,
): string {
  const learning = learningAnswer(snap,userPrompt);
  if(learning)return learning;
  const q = userPrompt.toLowerCase();
  const name = snap.student.name.split(' ')[0];
  const overview =
    '**CGPA** ' +
    (snap.cgpa?.toFixed(2) ?? 'Unavailable') +
    ' · **Latest SGPA** ' +
    (snap.current_sgpa?.toFixed(2) ?? 'Unavailable');
  if (/attendance|shortage|bunk|absent|present|leave|classes/.test(q)) {
    const a = snap.overall_attendance;
    const bySubject = snap.subjects
      .filter((s) => s.attendance?.total)
      .map((s) => '- ' + s.name + ' · ' + s.attendance!.pct + '%');
    if (!a?.total && !bySubject.length)
      return 'No attendance records are available.';
    const lines = a?.total
      ? [
          a.present + ' of ' + a.total + ' periods attended · ' + a.pct + '%',
          'For an 85% target, the present-only estimate is ' +
            Math.max(0, Math.ceil((0.85 * a.total - a.present) / 0.15)) +
            ' more consecutive classes.',
        ]
      : [];
    return [...lines, ...bySubject].join('\n\n');
  }
  if (/cgpa|sgpa|strategy|target|pointer/.test(q)) {
    const goal = Number(q.match(/\b(?:10|[0-9])(?:\.\d+)?\b/)?.[0] || 8);
    const done = snap._completed_count || 0;
    const plan = cgpaTargetPlan(snap.cgpa, done, 6 - done, goal);
    if (!plan || !done || !('required_sgpa_per_sem' in plan)) return overview;
    return (
      overview +
      '\n\nFor a six-semester course with equal weighting, a target of ' +
      goal +
      ' requires an average SGPA of ' +
      plan.required_sgpa_per_sem +
      ' over the remaining ' +
      (6 - done) +
      ' semesters. The highest projected CGPA is ' +
      plan.max_possible +
      '.'
    );
  }
  if (/study|focus|weak|plan|backlog/.test(q)) {
    const subjects = [
      ...new Set(
        [
          ...snap.backlogs,
          ...snap.weak_subjects,
          ...snap.subjects.filter((s) => s.semester === snap.student.semester),
        ].map((s) => s.name),
      ),
    ];
    return Array.from(
      { length: 7 },
      (_, i) =>
        'Day ' +
        (i + 1) +
        ' · ' +
        [
          'Review notes',
          'Practice problems',
          'Test recall',
          'Review errors',
          'Explain a concept',
          'Try a timed quiz',
          'Repeat difficult questions',
        ][i] +
        ' — ' +
        (subjects[i % subjects.length] || 'choose one course'),
    ).join('\n\n');
  }
  if (/note|material/.test(q))
    return (
      snap.recent_notes.map((n) => '- ' + n.title).join('\n') ||
      'No recent notes are available.'
    );
  if (/teacher|faculty|timetable|professor/.test(q))
    return (
      snap.today_timetable
        .map((t) =>
          [t.time, t.subject_name, t.teacher, t.room]
            .filter(Boolean)
            .join(' · '),
        )
        .join('\n\n') ||
      'Open Timetable to check your scheduled classes and faculty.'
    );
  if (/web|mark|grade|transcript|performance|result|score/.test(q)) {
    const curCgpa = snap.cgpa;
    const semGroups = new Map<number, typeof snap.subjects>();
    for (const s of snap.subjects) {
      if (s.percent != null && s.semester) {
        const list = semGroups.get(s.semester) || [];
        list.push(s);
        semGroups.set(s.semester, list);
      }
    }
    const sortedSems = Array.from(semGroups.keys()).sort((a, b) => a - b);

    let tables = '';
    for (const semNum of sortedSems) {
      const semsList = (semGroups.get(semNum) || []).sort(
        (a, b) => (b.percent || 0) - (a.percent || 0),
      );
      const semResult = snap.semesters.find((r) => r.semester === semNum);
      tables += `\n#### 📘 Semester ${semNum} ${semResult?.sgpa ? `(SGPA: **${Number(semResult.sgpa).toFixed(2)}**)` : ''}\n\n`;
      tables += `| Code | Subject | CIA | SEE | Total | % | Grade |\n`;
      tables += `| :--- | :--- | :---: | :---: | :---: | :---: | :---: |\n`;
      for (const s of semsList) {
        tables += `| \`${s.code}\` | ${s.name} | ${s.internal ?? '—'}/${s.internal_max ?? '—'} | ${s.external ?? '—'}/${s.external_max ?? '—'} | **${s.total}/${s.total_max}** | **${s.percent}%** | **${s.grade}** |\n`;
      }
    }

    return `### 📜 Complete Academic Marks & Transcript Records

**Student:** **${snap.student.name}** (${snap.student.reg_no})
**Current CGPA:** **${curCgpa?.toFixed(2) ?? 'Unavailable'}** | Last Completed Sem SGPA: **${snap.current_sgpa?.toFixed(2) ?? 'Unavailable'}**

---
${tables || 'No published subject marks loaded.'}

---
`;
  }
  if (/blueprint|cia|see exam|exam pattern/.test(q)) {
    const records = snap.subjects.filter(
      (s) => s.internal_max || s.external_max,
    );
    return (
      records
        .map(
          (s) =>
            s.name +
            ' · CIA ' +
            (s.internal_max ?? '—') +
            ' · SEE ' +
            (s.external_max ?? '—'),
        )
        .join('\n\n') ||
      'Check your course notices for the published exam pattern.'
    );
  }
  // 9. Subject Overviews
  if (/\bda\b/.test(q) || q.includes('data analytics')) {
    return `### 📊 Data Analytics (DA) — Subject Overview & Guide


#### Key Units to Master:
1. **Unit 1 — Foundations:** Qualitative vs Quantitative data, Nominal/Ordinal scales, Data Preprocessing (cleaning, outliers, normalization).
2. **Unit 2 — Statistics & EDA:** Mean, Median, Mode, Variance, Standard Deviation, IQR, Box plots, Histograms, Normal & Binomial distributions.
3. **Unit 3 — Regression & Prediction:** Simple & Multiple Linear Regression ($y = mx + c$), Least Squares method, $R^2$, RMSE.
4. **Unit 4 — Classification & Clustering:** KNN, Decision Trees, K-Means Clustering (Elbow method), Confusion Matrix, Precision/Recall/F1-Score.

#### 💡 Exam Scoring Tip:
Part-C almost always features a numerical question on **Mean/Variance/Regression** and a theory question on **K-Means / Decision Trees**. Master the Python Pandas/NumPy library in DA Lab to score full marks!`;
  }

  if (
    /\bse\b/.test(q) ||
    q.includes('software engineering')
  ) {
    return `### ⚙️ Software Engineering (SE) — Subject Overview & Guide


#### Key Units to Master:
1. **SDLC Models:** Waterfall, Iterative, Spiral, Agile/Scrum (Sprint backlog, User stories, Daily Standups).
2. **Requirements Engineering:** Functional vs Non-functional requirements, SRS structure (IEEE standards).
3. **UML Diagrams (High Scoring!):**
   * *Use Case Diagrams:* Actors, Use cases, \`<<include>>\` and \`<<extend>>\`.
   * *Class Diagrams:* Classes, attributes, methods, relationships (Inheritance, Association, Aggregation).
   * *Sequence & Activity Diagrams:* Object lifelines, messages, swimlanes.
4. **Software Testing:** Black-box (Equivalence Partitioning, Boundary Value Analysis) vs White-box (Basis Path testing, Cyclomatic Complexity).

#### 💡 Exam Scoring Tip:
Use neat, well-labeled UML diagrams and clear bullet points for software methodologies!`;
  }

  if (
    q.includes('mad') ||
    q.includes('mobile app') ||
    q.includes('android')
  ) {
    return `### 📱 Mobile Application Development (MAD) — Subject Overview & Guide


#### Key Topics to Master:
1. **Android Fundamentals:** Android Architecture (Linux Kernel, HAL, ART, Framework, Apps), \`AndroidManifest.xml\`.
2. **Activity Lifecycle:** \`onCreate()\`, \`onStart()\`, \`onResume()\`, \`onPause()\`, \`onStop()\`, \`onDestroy()\`.
3. **Intents & Communication:** Explicit vs Implicit Intents, passing data via \`Bundle\`.
4. **UI Layouts & Components:** LinearLayout, ConstraintLayout, RecyclerView, Fragments.
5. **Data Persistence:** SharedPreferences, SQLite database & Room ORM.

#### 💡 Practical Tip:
Ensure your Android Studio lab projects run smoothly on emulators/physical devices. Practice building a simple CRUD app (Student Registration or Notes App).`;
  }

  if (
    /\bit\b/.test(q) ||
    q.includes('internet technology')
  ) {
    return `### 🌐 Internet Technology (IT) — Subject Overview & Guide


#### Key Topics to Master:
1. **HTML5 & CSS3:** Semantic elements, CSS Flexbox & CSS Grid for responsive layouts.
2. **JavaScript (ES6+):** \`let\`/\`const\`, Arrow functions, Destructuring, Spread operator, Promises, \`async\`/\`await\`.
3. **DOM Manipulation & Events:** Event listeners, Bubbling & Capturing, dynamic DOM element creation.
4. **Web APIs & HTTP:** REST APIs, JSON parsing, \`fetch()\` API, HTTP methods (GET, POST, PUT, DELETE).
5. **Web Security:** Preventing XSS (Cross-Site Scripting) and SQL Injection basics.`;
  }

  // 10. General Knowledge & Leadership (PM, President, State, College)
  if (
    q.includes('pm') ||
    q.includes('prime minister') ||
    q.includes('narendra modi') ||
    q.includes('modi')
  ) {
    return `### 🇮🇳 Prime Minister of India

The Prime Minister of the Republic of India is **Shri Narendra Modi** (Narendra Damodardas Modi).

* **Position:** 14th Prime Minister of the Republic of India
* **In Office Since:** May 26, 2014
* **Parliamentary Constituency:** Varanasi, Uttar Pradesh
* **Party:** Bharatiya Janata Party (BJP) / National Democratic Alliance (NDA)

---

#### 🏛️ Other Key Indian & Karnataka Leadership:
* **President of India:** **Smt. Droupadi Murmu** (15th President)
* **Chief Minister of Karnataka:** **Shri Siddaramaiah**
* **Deputy Chief Minister of Karnataka:** **Shri D. K. Shivakumar**
* **Governor of Karnataka:** **Shri Thaawarchand Gehlot**`;
  }

  if (
    q.includes('president') ||
    q.includes('droupadi murmu') ||
    q.includes('rashtrapati')
  ) {
    return `### 🇮🇳 President of India

The current President of India is **Smt. Droupadi Murmu**.

* **Position:** 15th President of the Republic of India (Head of State & Supreme Commander of Indian Armed Forces)
* **Assumed Office:** July 25, 2022
* **Background:** Former Governor of Jharkhand; second woman and first tribal leader to hold the highest constitutional office of India.`;
  }

  if (
    q.includes('karnataka') ||
    q.includes('siddaramaiah') ||
    q.includes('chief minister') ||
    q.includes('cm of karnataka') ||
    q.includes('shivakumar')
  ) {
    return `### 🏛️ Government of Karnataka Leadership

* **Chief Minister:** **Shri Siddaramaiah** (Indian National Congress)
* **Deputy Chief Minister:** **Shri D. K. Shivakumar**
* **Governor:** **Shri Thaawarchand Gehlot**
* **Capital:** Bengaluru (Bangalore)
* **Official Language:** Kannada`;
  }

  if (
    q.includes('college') ||
    q.includes('bvvs') ||
    q.includes('basaveshwar') ||
    q.includes('university') ||
    q.includes('bagalkot')
  ) {
    return `### 🏛️ B.V.V.S. Basaveshwar Science College, Bagalkote

* **Institution:** B.V.V. Sangha's Basaveshwar Science College, Bagalkote
* **Affiliation:** **Bagalkot University (BUJ)** (previously Rani Channamma University)
* **Programme:** BCA (Bachelor of Computer Applications), B.Sc., M.Sc.
* **Campus:** Vidyagiri, Bagalkote, Karnataka — 587102
* **Computer Science Department:** Equipped with modern labs for Python, Web Development, Mobile App Dev (Android), and Database Management.`;
  }

  // 10b. Competitive Exams & Career Inquiries (SSC CHSL, CGL, UPSC, Bank, KPSC)
  if (
    q.includes('ssc') ||
    q.includes('chsl') ||
    q.includes('cgl') ||
    q.includes('upsc') ||
    q.includes('kpsc') ||
    q.includes('bank') ||
    q.includes('ibps') ||
    q.includes('exam') ||
    q.includes('government job')
  ) {
    return `### 🏛️ SSC CHSL & Competitive Exam Guidance for BCA / College Students

Hello **${name}**! Here is everything you need to know about **SSC CHSL** (Staff Selection Commission – Combined Higher Secondary Level):

---

### 📋 1. What is SSC CHSL?
**SSC CHSL** is an all-India competitive recruitment examination conducted annually by the **Staff Selection Commission (Govt. of India)** to recruit candidates into key Central Government ministries, departments, and constitutional offices.

* **Posts Offered:**
  * **DEO (Data Entry Operator)** — Grade A / Level 4 & 5
  * **LDC (Lower Division Clerk)** / **JSA (Junior Secretariat Assistant)** — Level 2
* **Eligibility:** 10+2 (12th Standard or equivalent passed). Check the official notice for eligibility.
* **Age Limit:** Generally 18–27 years (with OBC/SC/ST age relaxations).

---

### 📝 2. Examination Structure & Tiers
1. **Tier-I (Computer Based Test — Objective):**
   * **General Intelligence / Reasoning:** 25 Questions (50 Marks)
   * **Quantitative Aptitude (Maths):** 25 Questions (50 Marks)
   * **English Language (Basic Knowledge):** 25 Questions (50 Marks)
   * **General Awareness (GK, Current Affairs):** 25 Questions (50 Marks)
   * *Duration:* 60 Minutes | *Negative Marking:* 0.50 marks per wrong answer.
2. **Tier-II (Computer Based Exam + Skill/Typing Test):**
   * **Section 1:** Mathematical Abilities (30Q) + Reasoning (30Q)
   * **Section 2:** English Language (40Q) + General Awareness (20Q)
   * **Section 3:** Computer Knowledge Module (15Q — Qualifying, high advantage for BCA students!)
   * **Skill Test / Typing Test:** Data entry speed and English/Hindi typing test.

---

### 💡 3. BCA Student Advantage & Preparation Strategy
* **Computer Proficiency Advantage:** Your BCA background gives you a major advantage in Section 3 (Computer Knowledge) and the DEO Skill/Typing test!
* **Daily Schedule:** Dedicate 1.5 hours daily alongside your classes:
  * 45 mins: Quantitative Aptitude & Speed Maths (Percentage, Ratio, Profit & Loss).
  * 30 mins: Reasoning & Puzzles.
  * 15 mins: Daily Current Affairs & Lucent GK.
* **Official Website:** [ssc.gov.in](https://ssc.gov.in/)`;
  }

  return (
    'Hello ' +
    name +
    '. ' +
    overview +
    '\n\nAsk about marks, attendance, a CGPA target or a seven-day study plan.'
  );
}

/** Streams response chunk-by-chunk for smooth UI rendering */
async function streamLocalResponse(
  text: string,
  onDelta: (d: ChatDelta) => void,
  signal?: AbortSignal,
): Promise<void> {
  const chunkSize = 20;
  for (let i = 0; i < text.length; i += chunkSize) {
    if (signal?.aborted) break;
    const chunk = text.slice(i, i + chunkSize);
    onDelta({ type: 'delta', text: chunk });
    await new Promise((r) => setTimeout(r, 12));
  }
}

// In-memory conversation history
const chatHistories = new Map<
  string,
  { role: 'system' | 'user' | 'assistant'; content: string }[]
>();

export async function streamChat(opts: {
  message: string;
  conversationId?: string;
  onDelta: (d: ChatDelta) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const snap = await fetchSnapshot(opts.signal);
  const convId = opts.conversationId || 'default-chat';
  const learning=learningAnswer(snap,opts.message);
  if(learning){
    opts.onDelta({type:'meta',conversation_id:convId,student_name:snap.student.name,engine:'Local · Academic progress & BCA'})
    await streamLocalResponse(learning,opts.onDelta,opts.signal)
    return learning
  }
  const settings = getAiSettings();

  opts.onDelta({
    type: 'meta',
    conversation_id: convId,
    student_name: snap.student.name,
    engine:
      settings.provider === 'local'
        ? 'Local Academic Engine'
        : `${settings.provider.toUpperCase()} (${settings.model})`,
  });

  // Get or initialize history
  const historyKey = accountKey() + convId;
  let history = chatHistories.get(historyKey);
  if (!history) {
    history = [{ role: 'system', content: buildSystemPrompt(snap) }];
    chatHistories.set(historyKey, history);
  }

  history[0] = { role: 'system', content: buildSystemPrompt(snap) };
  history.push({ role: 'user', content: opts.message });

  if (history.length > 13) {
    history = [history[0], ...history.slice(-12)];
    chatHistories.set(historyKey, history);
  }

  // 0. If provider is OpenRouter or key starts with sk-or-v1-
  if (
    (settings.provider === 'openrouter' ||
      settings.apiKey.trim().startsWith('sk-or-v1-')) &&
    settings.apiKey.trim()
  ) {
    const model = settings.model.includes('/')
      ? settings.model
      : 'meta-llama/llama-3.3-70b-instruct';
    try {
      const resp = await fetch(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${settings.apiKey.trim()}`,
            'HTTP-Referer':
              typeof window !== 'undefined'
                ? window.location.origin
                : 'http://localhost:5173',
            'X-Title': 'Campus ERP AI',
          },
          body: JSON.stringify({
            model,
            messages: history,
            temperature: 0.6,
            max_tokens: 1500,
            stream: true,
          }),
          signal: opts.signal,
        },
      );

      if (resp.ok && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        let fullReply = '';
        let succeeded = false;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line || !line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (data === '[DONE]') {
              succeeded = true;
              break;
            }
            try {
              const j = JSON.parse(data);
              const delta = j.choices?.[0]?.delta?.content ?? '';
              if (delta) {
                fullReply += delta;
                opts.onDelta({ type: 'delta', text: delta });
              }
            } catch {
              /* ignore partial */
            }
          }
          if (succeeded) break;
        }

        if (fullReply.trim()) {
          history.push({ role: 'assistant', content: fullReply });
          return fullReply;
        }
      }
    } catch (e: any) {
      console.warn('OpenRouter stream failed:', e);
    }
  }

  // 1. If provider is OpenAI and has API key, stream from OpenAI (ChatGPT)
  if (settings.provider === 'openai' && settings.apiKey.trim()) {
    const model = settings.model || 'gpt-4o-mini';
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          messages: history,
          temperature: 0.6,
          max_tokens: 2000,
          stream: true,
        }),
        signal: opts.signal,
      });

      if (resp.ok && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        let fullReply = '';
        let succeeded = false;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line || !line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (data === '[DONE]') {
              succeeded = true;
              break;
            }
            try {
              const j = JSON.parse(data);
              const delta = j.choices?.[0]?.delta?.content ?? '';
              if (delta) {
                fullReply += delta;
                opts.onDelta({ type: 'delta', text: delta });
              }
            } catch {
              /* ignore partial */
            }
          }
          if (succeeded) break;
        }

        if (fullReply.trim()) {
          history.push({ role: 'assistant', content: fullReply });
          return fullReply;
        }
      } else {
        const errJson = await resp.json().catch(() => ({}));
        console.warn('OpenAI error:', errJson);
      }
    } catch (e: any) {
      console.warn('OpenAI stream failed:', e);
    }
  }

  // 2. If provider is Groq and has API key, attempt streaming from Groq
  if (settings.provider === 'groq' && settings.apiKey.trim()) {
    const modelsToTry = [
      settings.model,
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
    ];
    const uniqueModels = Array.from(new Set(modelsToTry.filter(Boolean)));

    for (const model of uniqueModels) {
      try {
        const resp = await fetch(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${settings.apiKey.trim()}`,
            },
            body: JSON.stringify({
              model,
              messages: history,
              temperature: 0.5,
              max_tokens: 1500,
              stream: true,
            }),
            signal: opts.signal,
          },
        );

        if (resp.ok && resp.body) {
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          let fullReply = '';
          let succeeded = false;

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            let nl;
            while ((nl = buf.indexOf('\n')) >= 0) {
              const line = buf.slice(0, nl).trim();
              buf = buf.slice(nl + 1);
              if (!line || !line.startsWith('data:')) continue;
              const data = line.slice(5).trim();
              if (data === '[DONE]') {
                succeeded = true;
                break;
              }
              try {
                const j = JSON.parse(data);
                const delta = j.choices?.[0]?.delta?.content ?? '';
                if (delta) {
                  fullReply += delta;
                  opts.onDelta({ type: 'delta', text: delta });
                }
              } catch {
                /* ignore partial */
              }
            }
            if (succeeded) break;
          }

          if (fullReply.trim()) {
            history.push({ role: 'assistant', content: fullReply });
            return fullReply;
          }
        }
      } catch (e: any) {
        console.warn(`Groq model ${model} failed:`, e);
      }
    }
  }

  // 3. If provider is Gemini and has API key, stream from Google Gemini
  if (settings.provider === 'gemini' && settings.apiKey.trim()) {
    const rawModel = settings.model || 'gemini-3.6-flash';
    const sanitizedModel =
      rawModel.includes('2.0') ||
      rawModel.includes('1.5') ||
      rawModel.includes('2.5')
        ? 'gemini-3.6-flash'
        : rawModel;
    const modelsToTry = Array.from(
      new Set(
        [sanitizedModel, 'gemini-3.6-flash', 'gemini-flash-latest'].filter(
          Boolean,
        ),
      ),
    );

    for (const model of modelsToTry) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${settings.apiKey.trim()}`;

        // Gemini strictly requires alternating user and model roles.
        // Filter out system prompt and sanitize.
        const nonSystem = history.filter((m) => m.role !== 'system');
        const sanitizedContents: {
          role: 'user' | 'model';
          parts: { text: string }[];
        }[] = [];
        for (const m of nonSystem) {
          const role = m.role === 'assistant' ? 'model' : 'user';
          if (
            sanitizedContents.length > 0 &&
            sanitizedContents[sanitizedContents.length - 1].role === role
          ) {
            sanitizedContents[sanitizedContents.length - 1].parts[0].text +=
              '\n\n' + m.content;
          } else {
            sanitizedContents.push({ role, parts: [{ text: m.content }] });
          }
        }
        if (
          sanitizedContents.length > 0 &&
          sanitizedContents[0].role !== 'user'
        ) {
          sanitizedContents.shift();
        }

        const resp = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: buildSystemPrompt(snap) }] },
            contents: sanitizedContents,
            generationConfig: { temperature: 0.4, maxOutputTokens: 2000 },
          }),
          signal: opts.signal,
        });

        if (resp.ok && resp.body) {
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          let fullReply = '';

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            let nl;
            while ((nl = buf.indexOf('\n')) >= 0) {
              const line = buf.slice(0, nl).trim();
              buf = buf.slice(nl + 1);
              if (!line || !line.startsWith('data:')) continue;
              const data = line.slice(5).trim();
              try {
                const j = JSON.parse(data);
                const parts = j.candidates?.[0]?.content?.parts || [];
                for (const p of parts) {
                  if (p.text) {
                    fullReply += p.text;
                    opts.onDelta({ type: 'delta', text: p.text });
                  }
                }
              } catch {
                /* ignore partial */
              }
            }
          }

          if (fullReply.trim()) {
            history.push({ role: 'assistant', content: fullReply });
            return fullReply;
          }
        } else {
          const errJson = await resp.json().catch(() => ({}));
          console.warn(`Gemini API error on model ${model}:`, errJson);
        }
      } catch (e: any) {
        console.warn(`Gemini model ${model} stream failed:`, e);
      }
    }
  }

  // 4. Default & Seamless Fallback: High-Intelligence Built-in Academic Engine
  const localReply = generateLocalAcademicResponse(snap, opts.message);
  await streamLocalResponse(localReply, opts.onDelta, opts.signal);
  history.push({ role: 'assistant', content: localReply });
  return localReply;
}

export type AiConversation = { id: string; title: string; updated_at: string };
export async function listConversations(): Promise<AiConversation[]> {
  if (!HAS_SUPABASE || !supabase) return [];
  const { data, error } = await supabase
    .from('ai_conversations')
    .select('id, title, updated_at')
    .order('updated_at', { ascending: false })
    .limit(30);
  if (error) return [];
  return (data || []) as AiConversation[];
}

export async function listMessages(conversationId: string) {
  if (!HAS_SUPABASE || !supabase) return [];
  const { data, error } = await supabase
    .from('ai_messages')
    .select('role, content, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });
  if (error) return [];
  return data || [];
}
