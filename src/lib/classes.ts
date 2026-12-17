import { useQuery } from '@tanstack/react-query';
import { useAuth } from './auth';
import { useMyTeacher, useSubjects } from './liveData';
import { useTenant } from './tenant';
import { supabase } from './supabase';
export async function readAll(
  table: string,
  cid: string,
  filters: Record<string, any> = {},
  columns = '*',
) {
  const rows: any[] = [];
  for (;;) {
    let query = supabase!.from(table).select(columns).eq('college_id', cid);
    for (const [k, v] of Object.entries(filters)) query = query.eq(k, v);
    const { data, error } = await query
      .order('id')
      .range(rows.length, rows.length + 499);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 500) return rows;
  }
}
export function useClasses() {
  const { user } = useAuth(),
    cid = user?.college_id,
    teacher = user?.role === 'teacher';
  const college = useTenant().findCollege(cid!);
  const t = useMyTeacher(teacher ? cid : undefined, user?.id),
    subjects = useSubjects(cid);
  const courses =
    college?.departments.flatMap((d) =>
      d.courses.map((c) => ({ ...c, dept: d.id })),
    ) || [];
  const sections = useQuery({
    queryKey: ['class-list', cid, courses.map((c) => c.id)],
    enabled: !!courses.length,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from('sections')
        .select('id,course_id,semester,section')
        .in(
          'course_id',
          courses.map((c) => c.id),
        );
      if (error) throw error;
      return data || [];
    },
  });
  const me = t.data as any;
  const slots = useQuery({
    queryKey: ['instructor-slots', cid, me?.id],
    enabled: !!me?.id,
    queryFn: () => readAll('timetable', cid!, { teacher_id: me.id }),
  });
  const choices = (sections.data || [])
    .flatMap((g) => {
      const course = courses.find((c) => c.id === g.course_id);
      if (!course) return [];
      return (subjects.data || [])
        .filter(
          (s) =>
            s.semester === g.semester &&
            (!s.department_id || s.department_id === course.dept) &&
            (!teacher ||
              (me?.status === 'active' &&
                ((slots.data || []).some(
                  (a) => a.subject_id === s.id && a.section_id === g.id,
                ) ||
                  ((!me.department_id || me.department_id === course.dept) &&
                    (!me.assigned_courses?.length ||
                      me.assigned_courses.includes(course.code)) &&
                    me.assigned_sections?.includes(g.section) &&
                    me.assigned_semesters?.includes(g.semester) &&
                    me.assigned_subjects?.includes(s.code))))),
        )
        .map((s) => ({
          key: g.id + '/' + s.id,
          g,
          s,
          course,
          label:
            course.code +
            ' · Sem ' +
            g.semester +
            ' · ' +
            g.section +
            ' · ' +
            s.name,
        }));
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return {
    user,
    cid,
    me,
    choices,
    slots: slots.data || [],
    subjects: subjects.data || [],
    loading:
      t.isLoading ||
      subjects.isLoading ||
      sections.isLoading ||
      slots.isLoading,
    error: t.error || subjects.error || sections.error || slots.error,
  };
}
