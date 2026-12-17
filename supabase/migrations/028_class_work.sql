begin;
alter table public.leave_applications add column if not exists letter_details jsonb;

create table public.teaching_log (
 id uuid primary key default gen_random_uuid(),
 college_id uuid not null references public.colleges,
 section_id uuid not null references public.sections,
 subject_id uuid not null references public.subjects,
 teacher_id uuid not null references public.teachers,
 topic text not null check(length(trim(topic))>0),
 status text not null check(status in ('Not Started','In Progress','Completed','Needs Revision')),
 stopped text not null check(length(trim(stopped)) between 1 and 500),
 notes text check(length(notes)<=1500),
 created_at timestamptz not null default now()
);
create index teaching_class on public.teaching_log(college_id,teacher_id,section_id,subject_id,created_at desc);
create table public.class_resources (
 id uuid primary key default gen_random_uuid(),
 college_id uuid not null references public.colleges,
 section_id uuid not null references public.sections,
 subject_id uuid not null references public.subjects,
 teacher_id uuid not null references public.teachers,
 category text not null check(category in ('Question Papers','Assignment Questions','Subject Notes','Lab Programs')),
 paper_type text check(paper_type in ('Previous year','Model')),
 title text not null check(length(trim(title)) between 1 and 180),
 description text,
 files jsonb not null default '[]' check(jsonb_typeof(files)='array' and (jsonb_array_length(files)>0 or (category='Subject Notes' and length(trim(coalesce(description,'')))>0))),
 created_at timestamptz not null default now()
);
create index class_folder on public.class_resources(college_id,section_id,subject_id,created_at desc);
alter table public.teaching_log enable row level security;
alter table public.class_resources enable row level security;
revoke all on public.teaching_log,public.class_resources from anon,authenticated;
grant select,insert on public.teaching_log,public.class_resources to authenticated;
grant delete on public.class_resources to authenticated;

-- Protect the fields used by authorization even where older self-update policies exist.
create function public.guard_scope_028() returns trigger language plpgsql set search_path='' as $$
declare k text;
begin
 if auth.uid() is null or public.current_role()='super' then return new; end if;
 if tg_table_name<>'profiles' and public.current_role()='admin' and old.college_id=public.current_college() and new.college_id=old.college_id then return new; end if;
 foreach k in array tg_argv loop
 if to_jsonb(old)->k is distinct from to_jsonb(new)->k then raise exception 'Only administrators can change assignment fields'; end if;
 end loop;
 return new;
end $$;
create trigger scope_profile before update on public.profiles for each row execute function public.guard_scope_028('id','role','college_id');
create trigger scope_teacher before update on public.teachers for each row execute function public.guard_scope_028('id','college_id','department_id','auth_user_id','assigned_courses','assigned_sections','assigned_semesters','assigned_subjects','status');
create trigger scope_student before update on public.students for each row execute function public.guard_scope_028('id','college_id','department_id','auth_user_id','course_id','semester','status');

-- Intersect older broad grants with the caller's own tenant.
do $$ declare tbl text;
begin
 foreach tbl in array array['students','teachers','study_materials','attendance','marks','results','timetable','notices','leave_applications','subjects'] loop
 execute format('create policy campus_boundary_028 on public.%I as restrictive for all to authenticated using (public.current_role()=''super'' or college_id=public.current_college()) with check (public.current_role()=''super'' or college_id=public.current_college())',tbl);
 execute format('create policy monitor_read_028 on public.%I for select to authenticated using (public.current_role()=''super'')',tbl);
 end loop;
end $$;

create function public.can_teach_028(cid uuid, tid uuid, sid uuid, gid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.teachers t join public.subjects s on s.college_id=t.college_id
 join public.sections g on g.semester=s.semester join public.courses c on c.id=g.course_id
 join public.departments d on d.id=c.department_id and d.college_id=t.college_id
 where public.current_role()='teacher' and cid=public.current_college() and t.auth_user_id=auth.uid()
 and t.status='active' and t.id=tid and t.college_id=cid and s.id=sid and g.id=gid
 and (s.department_id is null or s.department_id=d.id)
 and (exists(select 1 from public.timetable a where a.college_id=cid and a.section_id=gid and a.subject_id=sid and a.teacher_id=t.id)
 or ((t.department_id is null or t.department_id=d.id)
 and (coalesce(cardinality(t.assigned_courses),0)=0 or c.code=any(t.assigned_courses))
 and s.code=any(t.assigned_subjects) and g.semester=any(t.assigned_semesters) and g.section=any(t.assigned_sections))))
$$;
revoke all on function public.can_teach_028(uuid,uuid,uuid,uuid) from public;
grant execute on function public.can_teach_028(uuid,uuid,uuid,uuid) to authenticated;

create policy log_read on public.teaching_log for select to authenticated using (
 public.current_role()='super' or public.can_teach_028(college_id,teacher_id,subject_id,section_id));
create policy log_append on public.teaching_log for insert to authenticated with check (
 public.can_teach_028(college_id,teacher_id,subject_id,section_id));

create policy resource_read on public.class_resources for select to authenticated using (
 public.current_role()='super' or (college_id=public.current_college() and (
 (public.current_role()='admin' and category in ('Lab Programs','Subject Notes'))
 or exists(select 1 from public.teachers t where t.auth_user_id=auth.uid() and public.can_teach_028(class_resources.college_id,t.id,class_resources.subject_id,class_resources.section_id))
 or (public.current_role()='student' and exists(select 1 from public.students s join public.sections g on g.course_id=s.course_id and g.section=s.section and g.semester=s.semester
 where s.auth_user_id=auth.uid() and s.status='active' and s.college_id=class_resources.college_id and g.id=class_resources.section_id))
 )));
create function public.files_match_028(files jsonb,prefix text) returns boolean language sql immutable set search_path='' as $$
 select not exists(select 1 from jsonb_array_elements(files) f where coalesce(f->>'path','') !~ ('^'||prefix||'[a-f0-9-]{36}$') or coalesce(f->>'name','')='')
$$;
create policy resource_publish on public.class_resources for insert to authenticated with check (
 public.can_teach_028(college_id,teacher_id,subject_id,section_id)
 and public.files_match_028(files,college_id||'/'||teacher_id||'/'||subject_id||'/'||section_id||'/'));
create policy resource_remove on public.class_resources for delete to authenticated using (
 public.can_teach_028(college_id,teacher_id,subject_id,section_id));

-- Legacy notes stay intact. Restrict faculty writes even through older permissive policies.
create policy legacy_assignment on public.study_materials as restrictive for insert to authenticated with check(
 public.current_role() in ('admin','super') or exists(select 1 from public.sections g join public.teachers t on t.auth_user_id=auth.uid()
 where public.can_teach_028(study_materials.college_id,t.id,study_materials.subject_id,g.id) and t.id=study_materials.uploaded_by));
create policy legacy_edit on public.study_materials as restrictive for update to authenticated using(public.current_role() in ('admin','super'));
create policy legacy_delete on public.study_materials as restrictive for delete to authenticated using(public.current_role() in ('admin','super') or exists(select 1 from public.teachers t where t.id=uploaded_by and t.auth_user_id=auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit) values('class-files','class-files',false,52428800);
create function public.owns_class_path_028(path text) returns boolean language plpgsql stable set search_path='' as $$
declare a text[]:=string_to_array(path,'/');
begin
 return cardinality(a)=5 and a[5]::uuid is not null and public.can_teach_028(a[1]::uuid,a[2]::uuid,a[3]::uuid,a[4]::uuid);
exception when invalid_text_representation then return false;
end $$;
create policy class_files_insert on storage.objects for insert to authenticated with check(bucket_id='class-files' and public.owns_class_path_028(name));
create policy class_files_read on storage.objects for select to authenticated using(bucket_id='class-files' and
 (public.owns_class_path_028(name) or exists(select 1 from public.class_resources r where r.files @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))));
create policy class_files_delete on storage.objects for delete to authenticated using(bucket_id='class-files' and public.owns_class_path_028(name));
commit;

