/**
 * Live data hooks — Supabase is the ONLY source of truth.
 * No local JSON fallbacks. Every hook returns [] / null when Supabase is not
 * configured (with a warning in the console).
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { HAS_SUPABASE, supabase } from './supabase';
import { Student } from './students';
import { lookupDepartment, lookupCourse, ensureDeptCourseLookups } from './tenant';
import type { DBMark, DBResult, DBStudent, DBSubject } from './db';
import {
  fetchStudents, fetchStudentByReg, fetchMyStudent, upsertStudents,
  fetchSubjects, fetchStudentMarks, fetchStudentResults
} from './db';

/* ============================================================
 *  Adapters — DB row → app Student
 * ========================================================== */
export function dbToStudent(db: DBStudent, index = 0): Student {
  // `db` may carry extra columns from v_students_public (course_name, department_name).
  // Fall back to tenant lookups before generic labels.
  const dbAny = db as any;

  const courseLookup = lookupCourse(db.course_id);
  const deptLookup = lookupDepartment(db.department_id)
    || (courseLookup?.department_id ? lookupDepartment(courseLookup.department_id) : undefined);

  const courseName     = dbAny.course_name     || courseLookup?.name || dbAny.course_code     || courseLookup?.code || 'Unknown Course';
  const departmentName = dbAny.department_name || deptLookup?.name   || dbAny.department_code || deptLookup?.code   || 'Unknown Department';
  const courseCode     = dbAny.course_code     || courseLookup?.code || '';
  const departmentCode = dbAny.department_code || deptLookup?.code   || '';

  // Section: only store A/B explicitly; empty string means not yet assigned.
  const section = db.section ? db.section.toUpperCase() : '';

  return {
    id: `${db.college_id}:${db.reg_no}`,
    db_id: db.id,
    reg_no: db.reg_no,
    name: db.name,
    // Roll number is ALWAYS the last 3 characters of the USN/reg_no.
    // We ignore the DB `roll_number` column for display because it was
    // populated with legacy attendance-sheet serials that don't match.
    short_roll: String(db.reg_no || '').slice(-3),
    photo: db.photo_url || '/avatar.svg',
    college_id: db.college_id,
    department_id: db.department_id,
    course_id: db.course_id,
    semester_number: db.semester,
    section,
    batch_no: '',
    // These are read from DB or dynamically resolved from tenant lookup.
    department: departmentName,
    course: courseName,
    course_code: courseCode,
    department_code: departmentCode,
    semester: ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][db.semester - 1] || String(db.semester),
    admission_year: db.admission_year || 2024,
    academic_year: db.academic_year || '',
    dob: db.dob || '',
    gender: ((db.gender as any) === 'Female' ? 'Female' : 'Male') as 'Male' | 'Female',
    // `sl` is used only for sorting/order in some pages. We use the
    // numeric tail of the reg_no so it matches short_roll.
    sl: parseInt(String(db.reg_no || '').slice(-3), 10) || (index + 1),
    attendance_pct: 0,     // set by attendance-summary hook if needed
    classes_attended: 0,
    total_classes: 0,
    cgpa: Number(db.cgpa || 0),
    sgpa: Number(db.sgpa || 0),
    consecutive_absents: 0,
    overall_rank: 0, attendance_rank: 0, cgpa_rank: 0,
    personal_email: db.personal_email || '',
    phone: db.phone || '',
    emergency_contact: db.emergency_contact || '',
    skills: db.skills || [],
    achievements: db.achievements || [],
    badges: db.badges || []
  };
}

/* ============================================================
 *  Students
 * ========================================================== */
export function useCollegeStudents(collegeId?: string, filters: {
  section?: string; courseId?: string; semester?: number;
} = {}) {
  return useQuery({
    queryKey: ['students', collegeId, filters],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 30_000,
    queryFn: async (): Promise<Student[]> => {
      if (!collegeId || !HAS_SUPABASE) return [];
      await ensureDeptCourseLookups(collegeId);
      const rows = await fetchStudents({
        collegeId, section: filters.section, courseId: filters.courseId, semester: filters.semester, limit: 2000
      });
      // eslint-disable-next-line no-console
      console.info(`[liveData] students(${collegeId})`, { filters, count: rows.length });
      return rows.map((r, i) => dbToStudent(r, i));
    }
  });
}

/**
 * Roster + REAL attendance % per student, pulled from the DB view
 * v_student_attendance in one query. Used by Directory + Rankings so
 * every page displays identical numbers.
 */
/**
 * Students with real attendance %, optionally filtered by course + semester.
 * Used by Directory + Rankings — filters at the DB level, not in JS.
 */
export function useCollegeStudentsWithAttendance(
  collegeId?: string,
  filters: { courseId?: string; semester?: number; section?: string } = {}
) {
  return useQuery({
    queryKey: ['students-with-att', collegeId, filters],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 30_000,
    queryFn: async (): Promise<Student[]> => {
      if (!collegeId || !HAS_SUPABASE || !supabase) return [];
      await ensureDeptCourseLookups(collegeId);
      let rows: any[] = [];

      // Build query with optional course/semester/section scoping
      let q = supabase.from('v_students_public').select('*').eq('college_id', collegeId);
      if (filters.courseId)  q = q.eq('course_id', filters.courseId);
      if (filters.semester)  q = q.eq('semester',  filters.semester);
      if (filters.section)   q = q.eq('section',   filters.section);
      q = q.order('roll_number').limit(2000);

      const { data: pubRows, error: pubErr } = await q;

      if (!pubErr && pubRows && pubRows.length > 0) {
        rows = pubRows;
      } else {
        // Fallback to raw students table if view unavailable
        let q2 = supabase.from('students').select('*')
          .eq('college_id', collegeId).eq('status', 'active');
        if (filters.courseId)  q2 = q2.eq('course_id', filters.courseId);
        if (filters.semester)  q2 = q2.eq('semester',  filters.semester);
        if (filters.section)   q2 = q2.eq('section',   filters.section);
        q2 = q2.order('roll_number').limit(2000);
        const { data: stRows } = await q2;
        rows = stRows || [];
      }

      // Attendance view — scoped to college (and optionally course/semester)
      let attQ = supabase.from('v_student_attendance')
        .select('student_id, pct, present, total').eq('college_id', collegeId);
      if (filters.courseId)  attQ = attQ.eq('course_id', filters.courseId);
      if (filters.semester)  attQ = attQ.eq('semester',  filters.semester);
      const { data: att } = await attQ;

      const attMap = new Map<string, { pct: number; present: number; total: number }>();
      for (const a of att || []) attMap.set(a.student_id as string, { pct: Number(a.pct), present: Number(a.present), total: Number(a.total) });
      const students = rows.map((r, i) => {
        const s = dbToStudent(r as any, i);
        const a = attMap.get(s.db_id);
        if (a) {
          s.attendance_pct = a.pct;
          s.classes_attended = a.present;
          s.total_classes = a.total;
        }
        return s;
      });
      return students;
    }
  });
}

export function useMyStudent(regNo?: string, collegeId?: string) {
  return useQuery({
    queryKey: ['me:student', collegeId, regNo],
    staleTime: 60_000,
    enabled: !!collegeId && !!regNo && HAS_SUPABASE,
    queryFn: async (): Promise<Student | null> => {
      if (!HAS_SUPABASE) return null;
      await ensureDeptCourseLookups(collegeId);
      const mine = await fetchMyStudent();
      if (mine) return dbToStudent(mine);
      const row = await fetchStudentByReg(collegeId!, regNo!);
      return row ? dbToStudent(row) : null;
    }
  });
}

/* ============================================================
 *  Admin: student CRUD
 * ========================================================== */
export function useAddStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<DBStudent>) => {
      if (!HAS_SUPABASE) throw new Error('Supabase is not configured.');
      return upsertStudents([payload]);
    },
    onSuccess: (_, vars) => qc.invalidateQueries({ queryKey: ['students', vars.college_id] })
  });
}

export function useUpdateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<DBStudent> }) => {
      if (!HAS_SUPABASE || !supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.from('students').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['students'] })
  });
}

export function useDeleteStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!HAS_SUPABASE || !supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.from('students').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['students'] })
  });
}

/* ============================================================
 *  Notices
 * ========================================================== */
export type Notice = {
  admin_post?: boolean;
  id: string;
  college_id: string;
  title: string;
  body: string;
  target_scope: 'college' | 'department' | 'course' | 'semester' | 'section';
  target_ref: string | null;
  expires_at: string | null;
  created_by: string | null;         // auth.uid() of author
  created_by_name: string | null;
  created_by_photo: string | null;
  created_at: string;
};

export function useNotices(collegeId?: string) {
  return useQuery({
    queryKey: ['notices', collegeId],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 20_000,
    queryFn: async (): Promise<Notice[]> => {
      if (!collegeId || !HAS_SUPABASE || !supabase) return [];
      const { data, error } = await supabase.from('notices')
        .select('*').eq('college_id', collegeId).order('created_at', { ascending: false }).limit(100);
      if (error && error.code !== 'PGRST116') throw error;
      // eslint-disable-next-line no-console
      console.info(`[liveData] notices(${collegeId})`, { count: (data || []).length });
      return (data || []).filter(n=>!n.expires_at||Date.parse(n.expires_at)>Date.now()).sort((a,b)=>Number(!!b.admin_post)-Number(!!a.admin_post)) as Notice[];
    }
  });
}

export function useCreateNotice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (n: Omit<Notice, 'id' | 'created_at' | 'created_by'>) => {
      if (!HAS_SUPABASE || !supabase) throw new Error('Supabase is not configured.');
      // Stamp `created_by` with the current auth user so RLS ownership works
      const { data: { user } } = await supabase.auth.getUser();
      const payload = { ...n, created_by: user?.id ?? null };
      const { error } = await supabase.from('notices').insert(payload as any);
      if (error) throw error;
    },
    onSuccess: (_, vars) => qc.invalidateQueries({ queryKey: ['notices', vars.college_id] })
  });
}

/**
 * Delete a notice. RLS enforces that only the author (teacher) or
 * an admin/super can delete — see migration 015.
 */
export function useDeleteNotice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: { id: string; college_id?: string }) => {
      if (!HAS_SUPABASE || !supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.from('notices').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => qc.invalidateQueries({ queryKey: ['notices', vars.college_id] })
  });
}

/* ============================================================
 *  Teachers (real DB, no fallback)
 * ========================================================== */
export type Teacher = {
  id: string;
  emp_id: string;
  username: string | null;
  name: string;
  email: string | null;
  photo_url: string | null;
  college_id: string;
  department_id: string | null;
  assigned_subjects: string[] | null;
  assigned_sections: string[] | null;
  assigned_semesters: number[] | null;
  status: 'active' | 'inactive' | 'archived';
};

export function useTeachers(collegeId?: string) {
  return useQuery({
    queryKey: ['teachers', collegeId],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 60_000,
    queryFn: async (): Promise<Teacher[]> => {
      if (!collegeId || !HAS_SUPABASE || !supabase) return [];
      const { data, error } = await supabase.from('teachers')
        .select('id, emp_id, username, name, email, photo_url, college_id, department_id, assigned_subjects, assigned_sections, assigned_semesters, status')
        .eq('college_id', collegeId)
        .order('name');
      if (error && error.code !== 'PGRST116') throw error;
      // eslint-disable-next-line no-console
      console.info(`[liveData] teachers(${collegeId})`, { count: (data || []).length });
      return (data || []) as any;
    }
  });
}

/* ============================================================
 *  Timetable — live from public.timetable joined with subjects+teachers
 * ========================================================== */
export type TTSlot = {
  id: string; day_of_week: number; start_time: string; end_time: string;
  room: string | null; slot_type: 'Lecture' | 'Lab' | 'Tutorial';
  subject_code: string | null; subject_name: string | null;
  teacher_name: string | null;
};

export function useTimetable(collegeId?: string, sectionId?: string) {
  return useQuery({
    queryKey: ['timetable', collegeId, sectionId],
    enabled: !!collegeId && !!sectionId && HAS_SUPABASE,
    staleTime: 60_000,
    queryFn: async (): Promise<TTSlot[]> => {
      if (!collegeId || !sectionId || !HAS_SUPABASE || !supabase) return [];
      const { data, error } = await supabase
        .from('timetable')
        .select('id, day_of_week, start_time, end_time, room, slot_type, subject:subject_id (code, name), teacher:teacher_id (name)')
        .eq('college_id', collegeId)
        .eq('section_id', sectionId)
        .order('day_of_week').order('start_time');
      if (error && error.code !== 'PGRST116') throw error;
      return (data || []).map((r: any) => ({
        id: r.id, day_of_week: r.day_of_week, start_time: r.start_time, end_time: r.end_time,
        room: r.room, slot_type: r.slot_type,
        subject_code: r.subject?.code || null, subject_name: r.subject?.name || null,
        teacher_name: r.teacher?.name || null
      }));
    }
  });
}

/** Find the DB `section_id` for the student's current (course, semester, section). */
export function useMySectionId(courseId?: string, semester?: number, section?: string) {
  return useQuery({
    queryKey: ['section-id', courseId, semester, section],
    enabled: !!courseId && !!semester && !!section && HAS_SUPABASE,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<string | null> => {
      if (!supabase) return null;
      const { data, error } = await supabase.from('sections').select('id')
        .eq('course_id', courseId!).eq('semester', semester!).eq('section', section!)
        .maybeSingle();
      if (error && error.code !== 'PGRST116') throw error;
      return data?.id || null;
    }
  });
}

/* ============================================================
 *  Academic data: subjects, marks, results
 * ========================================================== */
export function useSubjects(collegeId?: string) {
  return useQuery({
    queryKey: ['subjects', collegeId],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<DBSubject[]> => {
      if (!collegeId || !HAS_SUPABASE) return [];
      return await fetchSubjects(collegeId);
    }
  });
}

export type StudentSubjectMark = {
  subject_id: string; code: string; name: string;
  semester: number; credits: number;
  cia: number | null; cia_max: number;
  see: number | null; see_max: number;
  total: number; max_total: number;
  percentage: number; grade: string;
};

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

export function useStudentAcademics(studentId?: string, collegeId?: string) {
  return useQuery({
    queryKey: ['academics', studentId],
    enabled: !!studentId && !!collegeId && HAS_SUPABASE,
    staleTime: 60_000,
    queryFn: async () => {
      if (!studentId || !collegeId || !HAS_SUPABASE) {
        return { subjects: [] as StudentSubjectMark[], results: [] as DBResult[] };
      }
      const [subjects, marks, results] = await Promise.all([
        fetchSubjects(collegeId),
        fetchStudentMarks(studentId),
        fetchStudentResults(studentId)
      ]);
      const marksBySubject = new Map<string, { cia?: DBMark; see?: DBMark }>();
      for (const m of marks) {
        const cur = marksBySubject.get(m.subject_id) || {};
        if (m.kind === 'internal') cur.cia = m;
        if (m.kind === 'external') cur.see = m;
        marksBySubject.set(m.subject_id, cur);
      }
      const items: StudentSubjectMark[] = subjects
        .filter(s => marksBySubject.has(s.id))
        .map(s => {
          const m = marksBySubject.get(s.id)!;
          const cia = m.cia?.score ?? null;
          const see = m.see?.score ?? null;
          const cia_max = m.cia?.max_score ?? 20;
          const see_max = m.see?.max_score ?? 80;
          const total = (cia ?? 0) + (see ?? 0);
          const max_total = cia_max + see_max;
          const pct = max_total ? (total / max_total) * 100 : 0;
          return {
            subject_id: s.id, code: s.code, name: s.name,
            semester: s.semester ?? 0, credits: s.credits,
            cia, cia_max, see, see_max, total, max_total,
            percentage: Math.round(pct * 10) / 10,
            grade: letterGrade(pct)
          };
        })
        .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code));
      return { subjects: items, results };
    }
  });
}

/* ============================================================
 *  Attendance summary (per student, aggregated from public.attendance)
 * ========================================================== */
export function useStudentAttendance(studentId?: string) {
  return useQuery({
    queryKey: ['attendance:summary', studentId],
    enabled: !!studentId && HAS_SUPABASE,
    staleTime: 30_000,
    queryFn: async () => {
      if (!studentId || !supabase) return { total: 0, present: 0, absent: 0, leave: 0, pct: 0 };
      const { data, error } = await supabase.from('attendance').select('status').eq('student_id', studentId);
      if (error && error.code !== 'PGRST116') throw error;
      const total   = (data || []).length;
      const present = (data || []).filter(x => x.status === 'present').length;
      const absent  = (data || []).filter(x => x.status === 'absent').length;
      const leaveN  = (data || []).filter(x => x.status === 'leave').length;
      const pct = total ? Math.round(((present + leaveN) / total) * 100) : 0;
      return { total, present, absent, leave: leaveN, pct };
    }
  });
}

/**
 * Subject-wise attendance breakdown for one student.
 * Returns [{ subject_id, code, name, total, present, absent, pct }, ...]
 * plus a computed `overall` object. Every subject is calculated
 * independently — no cross-contamination.
 */
export type SubjectAttendance = {
  subject_id: string; code: string; name: string;
  total: number; present: number; absent: number; leave: number; pct: number;
};
export function useStudentAttendanceBySubject(studentId?: string, collegeId?: string) {
  return useQuery({
    queryKey: ['attendance:by-subject', studentId],
    enabled: !!studentId && HAS_SUPABASE,
    staleTime: 30_000,
    queryFn: async (): Promise<{ subjects: SubjectAttendance[]; overall: { total: number; present: number; absent: number; pct: number } }> => {
      if (!studentId || !supabase) return { subjects: [], overall: { total: 0, present: 0, absent: 0, pct: 0 } };
      const { data, error } = await supabase.from('attendance')
        .select('status, subject_id, taken_on, subject:subject_id(code, name)')
        .eq('student_id', studentId)
        .order('taken_on', { ascending: false });
      if (error && error.code !== 'PGRST116') throw error;

      const bySubject = new Map<string, SubjectAttendance>();
      let oTotal = 0, oPresent = 0, oAbsent = 0, oLeave = 0;
      for (const r of (data || []) as any[]) {
        const sid = r.subject_id as string;
        const cur = bySubject.get(sid) || {
          subject_id: sid,
          code: r.subject?.code || '—',
          name: r.subject?.name || 'Subject',
          total: 0, present: 0, absent: 0, leave: 0, pct: 0
        };
        cur.total++;
        if (r.status === 'present') cur.present++;
        else if (r.status === 'absent') cur.absent++;
        else if (r.status === 'leave') cur.leave++;
        bySubject.set(sid, cur);

        oTotal++;
        if (r.status === 'present') oPresent++;
        else if (r.status === 'absent') oAbsent++;
        else if (r.status === 'leave')  oLeave++;
      }
      const subjects = Array.from(bySubject.values())
        .map(s => ({ ...s, pct: s.total ? Math.round(((s.present + s.leave) / s.total) * 1000) / 10 : 0 }))
        .sort((a, b) => a.code.localeCompare(b.code));
      const overallPct = oTotal ? Math.round(((oPresent + oLeave) / oTotal) * 1000) / 10 : 0;
      return { subjects, overall: { total: oTotal, present: oPresent, absent: oAbsent, pct: overallPct } };
    }
  });
}

/**
 * Recent attendance history for one student in ONE subject.
 * Returns most recent → oldest, limited to `limit` entries.
 * Used by the teacher's attendance card to render the ball-by-ball
 * strip.
 */
export function useStudentSubjectHistory(studentId?: string, subjectId?: string, limit = 15) {
  return useQuery({
    queryKey: ['attendance:history', studentId, subjectId, limit],
    enabled: !!studentId && !!subjectId && HAS_SUPABASE,
    staleTime: 30_000,
    queryFn: async (): Promise<{ status: 'present'|'absent'|'late'|'leave'; taken_on: string }[]> => {
      if (!studentId || !subjectId || !supabase) return [];
      const { data, error } = await supabase.from('attendance')
        .select('status, taken_on')
        .eq('student_id', studentId)
        .eq('subject_id', subjectId)
        .order('taken_on', { ascending: false })
        .limit(limit);
      if (error && error.code !== 'PGRST116') throw error;
      return (data || []) as any;
    }
  });
}

/**
 * The current logged-in teacher's own row (used to know which subjects
 * they are allowed to take attendance for).
 */
/**
 * The current logged-in teacher's own row.
 * Resolves canonically: first by auth.uid() via the teacher.auth_user_id FK
 * (the true link), then falls back to username (for older manual seeds and
 * for when the page is loaded cold from a persisted session).
 */
export function useMyTeacher(collegeId?: string, username?: string) {
  return useQuery({
    queryKey: ['me:teacher', collegeId, username],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (!collegeId || !supabase) return null;
      // Ask Supabase for the current auth uid (works for freshly-logged-in users)
      const { data: auth } = await supabase.auth.getUser().catch(() => ({ data: null as any }));
      const uid = auth?.user?.id;
      // 1) Canonical link: teachers.auth_user_id = auth.uid()
      if (uid) {
        const byUid = await supabase.from('teachers')
          .select('id, name, username, email, photo_url, assigned_courses, assigned_subjects, assigned_sections, assigned_semesters, college_id, department_id, status')
          .eq('college_id', collegeId).eq('auth_user_id', uid).maybeSingle();
        if (byUid.data) return byUid.data as any;
        if (byUid.error && byUid.error.code !== 'PGRST116') throw byUid.error;
      }
      // 2) Fallback: lookup by username (requires a username to be passed in)
      if (username && !username.includes('@')) {
        const byUname = await supabase.from('teachers')
          .select('id, name, username, email, photo_url, assigned_courses, assigned_subjects, assigned_sections, assigned_semesters, college_id, department_id, status')
          .eq('college_id', collegeId).ilike('username', username).maybeSingle();
        if (byUname.data) return byUname.data as any;
        if (byUname.error && byUname.error.code !== 'PGRST116') throw byUname.error;
      }
      return null;
    }
  });
}

/* ============================================================
 *  Leave — Supabase-only
 * ========================================================== */
export type LeaveApp = {
  letter_details?: Record<string,unknown>;
  id: string; college_id: string; student_id: string | null;
  subject: string; reason: string; leave_type: string;
  from_date: string; to_date: string; status: string;
  teacher_note: string | null; created_at: string;
};

export function useMyLeaves(studentId?: string) {
  return useQuery({
    queryKey: ['leaves:mine', studentId],
    enabled: !!studentId && HAS_SUPABASE,
    staleTime: 20_000,
    queryFn: async (): Promise<LeaveApp[]> => {
      if (!studentId || !supabase) return [];
      const { data, error } = await supabase.from('leave_applications')
        .select('*').eq('student_id', studentId).order('created_at', { ascending: false });
      if (error && error.code !== 'PGRST116') throw error;
      return (data || []) as any;
    }
  });
}

export function useCollegeLeaves(collegeId?: string) {
  return useQuery({
    queryKey: ['leaves:college', collegeId],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 20_000,
    queryFn: async (): Promise<LeaveApp[]> => {
      if (!collegeId || !supabase) return [];
      const { data, error } = await supabase.from('leave_applications')
        .select('*, student:student_id (id, name, reg_no, section, roll_number, department_id, course_id, semester)')
        .eq('college_id', collegeId).order('created_at', { ascending: false });
      if (error && error.code !== 'PGRST116') throw error;
      return (data || []) as any;
    }
  });
}

export function useCreateLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: Partial<LeaveApp> & { college_id: string; student_id: string }) => {
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.from('leave_applications').insert(a as any);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['leaves:mine', vars.student_id] });
      qc.invalidateQueries({ queryKey: ['leaves:college', vars.college_id] });
    }
  });
}

export function useDecideLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, note }: { id: string; status: 'approved' | 'rejected'; note?: string }) => {
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.from('leave_applications')
        .update({ status, teacher_note: note || null, approved_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leaves:college'] })
  });
}

/* ============================================================
 *  Attendance write path
 * ========================================================== */
export async function saveAttendanceBatch(
  rows: { student_id: string; subject_id: string; college_id: string; taken_on: string; status: 'present'|'absent'|'late'|'leave' }[]
): Promise<{ inserted: number }> {
  if (!HAS_SUPABASE || !supabase) throw new Error('Supabase is not configured.');
  const { error, count } = await supabase.from('attendance')
    .upsert(rows, { onConflict: 'student_id,subject_id,taken_on', count: 'exact' });
  if (error) throw error;
  return { inserted: count || rows.length };
}

/* ============================================================
 *  Rankings — overall + per-section
 * ========================================================== */
export type Rank = { rank: number; total: number };

/**
 * Rankings for one student, scoped to their specific course + semester.
 * This ensures BCA Sem 5 ranks are among BCA Sem 5 students only.
 */
export function useStudentRanks(
  collegeId?: string,
  regNo?: string,
  section?: string,
  courseId?: string,
  semester?: number
) {
  return useQuery({
    queryKey: ['ranks', collegeId, regNo, section, courseId, semester],
    enabled: !!collegeId && !!regNo && HAS_SUPABASE,
    staleTime: 30_000,
    queryFn: async (): Promise<{ overall: Rank; sectionRank: Rank; attendance: Rank }> => {
      if (!collegeId || !supabase) return { overall: { rank: 0, total: 0 }, sectionRank: { rank: 0, total: 0 }, attendance: { rank: 0, total: 0 } };

      // Scope: same college + same course + same semester (peers only)
      let all: any[] = [];
      let q = supabase.from('v_students_public')
        .select('reg_no, cgpa, section')
        .eq('college_id', collegeId);
      if (courseId)  q = q.eq('course_id', courseId);
      if (semester)  q = q.eq('semester',  semester);
      const { data: pubData, error: pubErr } = await q;

      if (!pubErr && pubData && pubData.length > 0) {
        all = pubData;
      } else {
        let q2 = supabase.from('students')
          .select('reg_no, cgpa, section')
          .eq('college_id', collegeId).eq('status', 'active');
        if (courseId)  q2 = q2.eq('course_id', courseId);
        if (semester)  q2 = q2.eq('semester',  semester);
        const { data: stData } = await q2;
        all = stData || [];
      }

      // Attendance also scoped to same course+semester
      let attQ = supabase.from('v_student_attendance')
        .select('reg_no, pct').eq('college_id', collegeId);
      if (courseId)  attQ = attQ.eq('course_id', courseId);
      if (semester)  attQ = attQ.eq('semester',  semester);
      const { data: att } = await attQ;

      const arr = all.map(x => ({ reg_no: x.reg_no, cgpa: Number(x.cgpa || 0), section: x.section }));
      arr.sort((a, b) => b.cgpa - a.cgpa);
      const overallIdx = arr.findIndex(x => x.reg_no === regNo);
      const inSec = arr.filter(x => x.section === section);
      const secIdx = inSec.findIndex(x => x.reg_no === regNo);

      const attByReg = (att || []).map((x: any) => ({ reg_no: x.reg_no, pct: Number(x.pct || 0) }));
      attByReg.sort((a, b) => b.pct - a.pct);
      const attIdx = attByReg.findIndex(x => x.reg_no === regNo);

      return {
        overall:     { rank: overallIdx >= 0 ? overallIdx + 1 : 0, total: arr.length },
        sectionRank: { rank: secIdx >= 0 ? secIdx + 1 : 0,         total: inSec.length },
        attendance:  { rank: attIdx >= 0 ? attIdx + 1 : 0,         total: attByReg.length }
      };
    }
  });
}

/* ============================================================
 *  Timetable upload
 * ========================================================== */
export type UploadedSlot = {
  semester: number;
  section: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  subject_code: string;
  subject_name: string;
  teacher: string;      // username or emp_id
  room: string;
  slot_type: 'Lecture' | 'Lab' | 'Tutorial';
};

export async function uploadTimetable(collegeId: string, courseId: string, rows: UploadedSlot[], replace = true) {
  if (!HAS_SUPABASE || !supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('upload_timetable', {
    p_college_id: collegeId,
    p_course_id: courseId,
    p_replace: replace,
    p_rows: rows as any
  });
  if (error) throw error;
  return data as { inserted: number; skipped: number };
}

/* ============================================================
 *  Teacher notes / study materials (with PDF uploads)
 * ========================================================== */
export type Note = {
  id: string;
  college_id: string;
  subject_id: string;
  title: string;
  body: string | null;
  kind: 'pdf' | 'ppt' | 'doc' | 'video' | 'link' | 'note' | null;
  path_or_url: string | null;
  uploaded_by: string | null;
  created_at: string;
  subject?: { code: string; name: string; semester?: number };
  teacher?: { name: string };
};

export function useNotes(collegeId?: string, filters: { subjectId?: string; semester?: number } = {}) {
  return useQuery({
    queryKey: ['notes', collegeId, filters],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 20_000,
    queryFn: async (): Promise<Note[]> => {
      if (!collegeId || !supabase) return [];
      let q = supabase.from('study_materials')
        .select('*, subject:subject_id(code, name, semester), teacher:uploaded_by(name)')
        .eq('college_id', collegeId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (filters.subjectId) q = q.eq('subject_id', filters.subjectId);
      const { data, error } = await q;
      if (error && error.code !== 'PGRST116') throw error;
      let rows = (data || []) as any[];
      if (filters.semester) rows = rows.filter(r => r.subject?.semester === filters.semester);
      return rows as Note[];
    }
  });
}

/** Detect the note kind from a File object. */
export function getFileKind(file: File): Note['kind'] {
  const mime = file.type.toLowerCase();
  const ext  = file.name.split('.').pop()?.toLowerCase() || '';
  if (mime === 'application/pdf' || ext === 'pdf')                          return 'pdf';
  if (mime.startsWith('image/'))                                             return 'pdf'; // stored as attachment; display as doc icon
  if (['ppt','pptx'].includes(ext) || mime.includes('presentat'))           return 'ppt';
  if (['doc','docx'].includes(ext) || mime.includes('word') || mime.includes('opendocument.text')) return 'doc';
  if (['xls','xlsx','csv'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel')) return 'doc';
  if (mime.startsWith('video/'))                                             return 'video';
  return 'doc'; // fallback
}

export async function uploadNoteFile(collegeId: string, subjectCode: string, file: File): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const safeName = file.name.replace(/[^\w.-]+/g, '_');
  const path = `${collegeId}/${subjectCode || 'general'}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from('notes').upload(path, file, {
    upsert: false, contentType: file.type || 'application/octet-stream'
  });
  if (error) throw error;
  const { data } = supabase.storage.from('notes').getPublicUrl(path);
  return data.publicUrl;
}

/** @deprecated Use uploadNoteFile instead */
export const uploadNotePdf = uploadNoteFile;

export function useCreateNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (n: {
      college_id: string; subject_id: string; title: string;
      body?: string | null; kind?: Note['kind']; path_or_url?: string | null;
    }) => {
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.from('study_materials').insert({
        college_id: n.college_id,
        subject_id: n.subject_id,
        title: n.title,
        body: n.body ?? null,
        kind: n.kind ?? (n.path_or_url ? 'pdf' : 'note'),
        path_or_url: n.path_or_url ?? null
      } as any);
      if (error) throw error;
    },
    onSuccess: (_, v) => qc.invalidateQueries({ queryKey: ['notes', v.college_id] })
  });
}


export function useDeleteNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: { id: string; college_id?: string }) => {
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.from('study_materials').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, v) => qc.invalidateQueries({ queryKey: ['notes', v.college_id] })
  });
}

/* ============================================================
 *  Colleges (Super admin + login pickers)
 * ========================================================== */
export function useColleges() {
  return useQuery({
    queryKey: ['colleges'],
    enabled: HAS_SUPABASE,
    staleTime: 60 * 60_000,
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase.from('colleges').select('*').order('name');
      if (error) throw error;
      return data || [];
    }
  });
}

export type CollegeSummaryStat = {
  college_id: string;
  college_name?: string;
  college_code?: string;
  status?: string;
  student_count: number;
  teacher_count: number;
  department_count: number;
  course_count: number;
};

export function useSuperAdminCollegeStats() {
  return useQuery({
    queryKey: ['super:college-stats'],
    enabled: HAS_SUPABASE,
    staleTime: 30_000,
    queryFn: async (): Promise<Record<string, CollegeSummaryStat>> => {
      if (!supabase) return {};
      // 1. Try view first
      const { data: viewData, error: viewErr } = await supabase.from('v_college_summary').select('*');
      if (!viewErr && viewData && viewData.length > 0) {
        const map: Record<string, CollegeSummaryStat> = {};
        for (const row of viewData) {
          map[row.college_id] = {
            college_id: row.college_id,
            college_name: row.college_name,
            college_code: row.college_code,
            status: row.status,
            student_count: Number(row.student_count || 0),
            teacher_count: Number(row.teacher_count || 0),
            department_count: Number(row.department_count || 0),
            course_count: Number(row.course_count || 0),
          };
        }
        return map;
      }

      // 2. Direct fallback aggregation
      const [{ data: st }, { data: tc }] = await Promise.all([
        supabase.from('students').select('college_id').eq('status', 'active'),
        supabase.from('teachers').select('college_id')
      ]);

      const map: Record<string, CollegeSummaryStat> = {};
      for (const s of st || []) {
        if (!map[s.college_id]) {
          map[s.college_id] = { college_id: s.college_id, student_count: 0, teacher_count: 0, department_count: 0, course_count: 0 };
        }
        map[s.college_id].student_count++;
      }
      for (const t of tc || []) {
        if (!map[t.college_id]) {
          map[t.college_id] = { college_id: t.college_id, student_count: 0, teacher_count: 0, department_count: 0, course_count: 0 };
        }
        map[t.college_id].teacher_count++;
      }
      return map;
    }
  });
}

export type AdminDashboardStats = {
  studentCount: number;
  teacherCount: number;
  courseCount: number;
  departmentCount: number;
  noticeCount: number;
  pendingLeaves: number;
  courseBreakdown: { courseId: string; courseCode: string; semester: number; count: number }[];
};

export function useAdminDashboardStats(collegeId?: string) {
  return useQuery({
    queryKey: ['admin:dashboard-stats', collegeId],
    enabled: !!collegeId && HAS_SUPABASE,
    staleTime: 30_000,
    queryFn: async (): Promise<AdminDashboardStats> => {
      const empty: AdminDashboardStats = {
        studentCount: 0,
        teacherCount: 0,
        courseCount: 0,
        departmentCount: 0,
        noticeCount: 0,
        pendingLeaves: 0,
        courseBreakdown: []
      };
      if (!collegeId || !supabase) return empty;

      try {
        const [
          { data: stRows },
          { data: tcRows },
          { data: deptRows },
          { data: courseRows },
          { data: notRows },
          { data: leaveRows }
        ] = await Promise.all([
          supabase.from('students').select('id, course_id, semester').eq('college_id', collegeId).eq('status', 'active'),
          supabase.from('teachers').select('id').eq('college_id', collegeId),
          supabase.from('departments').select('id').eq('college_id', collegeId),
          supabase.from('courses').select('id, code, name'),
          supabase.from('notices').select('id').eq('college_id', collegeId),
          supabase.from('leave_applications').select('id').eq('college_id', collegeId).eq('status', 'pending')
        ]);

        const courseCodeMap = new Map<string, string>();
        for (const c of courseRows || []) {
          courseCodeMap.set(c.id, c.code);
        }

        // Group students by course_id + semester
        const breakdownMap = new Map<string, { courseId: string; courseCode: string; semester: number; count: number }>();
        for (const s of stRows || []) {
          const key = `${s.course_id}:${s.semester}`;
          const cur = breakdownMap.get(key) || {
            courseId: s.course_id,
            courseCode: courseCodeMap.get(s.course_id) || 'Course',
            semester: s.semester,
            count: 0
          };
          cur.count++;
          breakdownMap.set(key, cur);
        }

        return {
          studentCount: (stRows || []).length,
          teacherCount: (tcRows || []).length,
          courseCount: (courseRows || []).length,
          departmentCount: (deptRows || []).length,
          noticeCount: (notRows || []).length,
          pendingLeaves: (leaveRows || []).length,
          courseBreakdown: Array.from(breakdownMap.values()).sort((a, b) => a.courseCode.localeCompare(b.courseCode) || a.semester - b.semester)
        };
      } catch (e) {
        console.error('Failed to load admin stats', e);
        return empty;
      }
    }
  });
}

/* ============================================================
 *  Profile photo upload — Supabase Storage
 * ========================================================== */
export async function uploadStudentPhoto(file: File, collegeId: string, regNo: string): Promise<string> {
  if (!HAS_SUPABASE || !supabase) throw new Error('Supabase is not configured.');
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${collegeId}/${regNo}.${ext}`;
  const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  await supabase.from('students').update({ photo_url: data.publicUrl }).eq('college_id', collegeId).eq('reg_no', regNo);
  return data.publicUrl;
}
