-- Mark new college admin posts from the authenticated session.
-- Older posts remain unlabelled because their original role is unknown.
alter table public.notices add column if not exists admin_post boolean not null default false;
create or replace function public.stamp_notice_priority()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    new.admin_post := coalesce(public.current_role() = 'admin'
      and new.college_id = public.current_college()
      and new.created_by = auth.uid(), false);
  else
    new.admin_post := old.admin_post and new.created_by is not distinct from old.created_by
      and new.college_id = old.college_id and public.current_role() = 'admin';
  end if;
  return new;
end;
$$;
drop trigger if exists stamp_notice_priority on public.notices;
create trigger stamp_notice_priority before insert or update on public.notices
for each row execute function public.stamp_notice_priority();
