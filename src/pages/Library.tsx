import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FolderOpen } from 'lucide-react';
import { useClasses, readAll } from '../lib/classes';
import { supabase } from '../lib/supabase';
import { dispatchErpNotification } from '../lib/notifications';
import Legacy from './Notes';
const sorts = [
  'Recently updated',
  'Newest first',
  'Oldest first',
  'Subject name A–Z',
  'Subject name Z–A',
];
const docs =
  'pdf png jpg jpeg webp gif doc docx ppt pptx xls xlsx odt txt csv'.split(' ');
const code = 'py c cpp h java js ts sql json css html xml r cs kt php'.split(
  ' ',
);
const bucket = 'class-files';
const extension = (s: string) => s.split('.').pop()!.toLowerCase();
const compare = (i: number, a: any, b: any) =>
  i >= 3
    ? (i === 3 ? 1 : -1) * a.title.localeCompare(b.title)
    : (i === 2 ? 1 : -1) * a.created_at.localeCompare(b.created_at);
export function FileAction({ path, name }: { path: string; name: string }) {
  const [url, set] = useState(''),
    [body, write] = useState(''),
    [msg, say] = useState('');
  const ext = extension(name),
    image = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext),
    text = [...code, 'txt', 'csv'].includes(ext);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function open(preview: boolean) {
    say('Loading…');
    try {
      const { data, error } = await supabase!.storage
        .from(bucket)
        .download(path);
      if (error || !data) throw error;
      if (preview && text) {
        write((await data.text()) || '(Empty file)');
      } else {
        const href = URL.createObjectURL(
          data.slice(
            0,
            data.size,
            ext === 'pdf'
              ? 'application/pdf'
              : image
                ? 'image/' + (ext === 'jpg' ? 'jpeg' : ext)
                : 'application/octet-stream',
          ),
        );
        if (preview) set(href);
        else {
          const a = document.createElement('a');
          a.href = href;
          a.download = name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(href), 30000);
        }
      }
      say('');
    } catch {
      say('File unavailable. Check access and retry.');
    }
  }
  return (
    <div className="my-2 min-w-0">
      <p>{name}</p>
      <div className="tools">
        {(image || text || ext === 'pdf') && (
          <button
            onClick={() => (url || body ? (set(''), write('')) : open(true))}
          >
            {url || body ? 'Close preview' : 'Preview'}
          </button>
        )}
        <button onClick={() => open(false)}>Download</button>
        {msg}
      </div>
      {url &&
        (image ? (
          <img className="max-w-full" src={url} alt={name} />
        ) : (
          <iframe className="w-full h-96" src={url} title={name} />
        ))}
      {body && <pre className="overflow-auto max-h-96 text-sm">{body}</pre>}
    </div>
  );
}
export default function Library({
  questions = false,
}: {
  questions?: boolean;
}) {
  const { user, cid, choices, me, subjects, loading, error } = useClasses();
  const teacher = user?.role === 'teacher',
    student = user?.student;
  const cats = questions
    ? ['Question Papers', 'Assignment Questions']
    : ['Subject Notes', 'Lab Programs'];
  const [tab, setTab] = useState(0),
    [folder, select] = useState(''),
    [query, search] = useState(''),
    [sort, order] = useState(0),
    [inside, arrange] = useState(1),
    [busy, wait] = useState(false),
    [message, say] = useState(''),
    [posting, show] = useState(false),
    [scope, target] = useState('');
  const cat = cats[tab],
    allowed = [...docs, ...(!questions && tab ? code : [])];
  const context = choices.find((c) => c.key === scope) || choices[0];
  const results = useQuery({
    queryKey: ['library', cid, user?.authUid, questions],
    enabled: !!cid,
    queryFn: async () => {
      const [legacy, files] = await Promise.allSettled([
        questions
          ? Promise.resolve([])
          : readAll(
              'study_materials',
              cid!,
              {},
              '*,subject:subject_id(name,semester,code),teacher:uploaded_by(name)',
            ),
        readAll(
          'class_resources',
          cid!,
          {},
          '*,subject:subject_id(name,semester,code),teacher:teacher_id(name),section:section_id(section,semester,course_id)',
        ),
      ]);
      const rows =
        legacy.status === 'fulfilled'
          ? legacy.value.map((x) => ({
              ...x,
              legacy: true,
              category: /\blab\b/i.test(x.subject?.name || '')
                ? 'Lab Programs'
                : 'Subject Notes',
            }))
          : [];
      return {
        rows: [...rows, ...(files.status === 'fulfilled' ? files.value : [])],
        failed: legacy.status === 'rejected' || files.status === 'rejected',
      };
    },
  });
  const match = (results.data?.rows || []).filter((r) => {
    if (r.category !== cat) return false;
    if(!r.legacy&&user?.role==='admin'&&questions)return false;
    if (
      teacher &&
      !choices.some(
        (c) =>
          c.s.id === r.subject_id && (!r.section_id || c.g.id === r.section_id),
      )
    )
      return false;
    if (['student', 'parent'].includes(user?.role || '')) {
      if (!student) return false;
      const g = choices.find((c) => c.g.id === r.section_id)?.g;
      if (
        r.section_id &&
        (!g ||
          g.course_id !== student.course_id ||
          g.semester !== student.semester_number ||
          g.section !== student.section)
      )
        return false;
      if (
        r.legacy &&
        r.subject_id &&
        r.subject?.semester &&
        !choices.some(
          (c) => c.g.course_id === student.course_id && c.s.id === r.subject_id,
        )
      )
        return false;
      if (r.subject?.semester && r.subject.semester !== student.semester_number)
        return false;
      if (
        r.target_semester &&
        Number(r.target_semester) !== student.semester_number
      )
        return false;
      if (r.target_section && r.target_section !== student.section)
        return false;
    }
    return [
      r.title,
      r.description,
      r.body,
      r.subject?.name,
      r.subject?.code,
      r.teacher?.name,
      r.paper_type,
      ...(r.files || []).map((f) => f.name),
    ]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });
  const groups = Array.from(
    new Set<string>(match.map((x) => x.subject_id || 'other')),
  )
    .map((id) => {
      const items = match
        .filter((x) => (x.subject_id || 'other') === id)
        .sort((a, b) => compare(inside, a, b));
      return {
        id,
        title: items[0].subject?.name || 'Other notes',
        created_at: items
          .map((x) => x.created_at)
          .sort()
          .at(-1),
        items,
      };
    })
    .sort((a, b) => compare(sort, a, b));
  const opened = groups.find((g) => g.id === folder);
  async function submit(e: any) {
    e.preventDefault();
    if (!context || !teacher || !me || busy) return;
    const form = new FormData(e.currentTarget),
      files = (form.getAll('files') as File[]).filter((f) => f.name),
      title = String(form.get('title')).trim(),
      description = String(form.get('description')).trim();
    if (!title || (!files.length && (questions || tab || !description)))
      return say('Provide a title and material.');
    if (
      files.some(
        (f) =>
          !allowed.includes(extension(f.name)) || !f.size || f.size > 52428800,
      )
    )
      return say('Check file types and the 50 MB per file limit.');
    wait(true);
    say('Uploading…');
    const storage = supabase!.storage.from(bucket),
      uploaded: { name: string; path: string }[] = [];
    let committed = false;
    try {
      for (const file of files) {
        const path = [
          cid,
          me.id,
          context.s.id,
          context.g.id,
          crypto.randomUUID(),
        ].join('/');
        const { error } = await storage.upload(path, file, {
          contentType: 'application/octet-stream',
        });
        if (error) throw error;
        uploaded.push({ name: file.name, path });
      }
      const { error } = await supabase!.from('class_resources').insert({
        college_id: cid,
        teacher_id: me.id,
        subject_id: context.s.id,
        section_id: context.g.id,
        title,
        description,
        category: cat,
        paper_type: form.get('type'),
        files: uploaded,
      });
      if (error) throw error;
      committed = true;
      show(false);
      search('');
      select(context.s.id);
      say('Published to ' + context.label);
      await results.refetch();
      if (!questions)
        void dispatchErpNotification({
          college_id: cid!,
          role_scope: 'student',
          title: cat,
          message: 'New class material available.',
          link: '/notes',
          type: 'notice',
        } as any).catch(() => {});
    } catch {
      if (!committed && uploaded.length)
        await storage.remove(uploaded.map((f) => f.path)).catch(() => {});
      say('Upload failed. Check your assignment and file size.');
    } finally {
      wait(false);
    }
  }
  async function remove(x: any) {
    if (!confirm('Delete this material and its files?')) return;
    wait(true);
    try {
      const { error } = await supabase!
        .from('class_resources')
        .delete()
        .eq('id', x.id)
        .eq('teacher_id', me.id)
        .select('id')
        .single();
      if (error) throw error;
      const result = x.files.length
        ? await supabase!.storage
            .from(bucket)
            .remove(x.files.map((f) => f.path))
        : null;
      say(
        result?.error ? 'Record removed. Storage cleanup failed.' : 'Removed.',
      );
      await results.refetch();
    } catch {
      say('Unable to delete material.');
    } finally {
      wait(false);
    }
  }
  if (loading || results.isLoading) return <p>Loading subjects…</p>;
  return (
    <div className="studio">
      <section className="card">
        <h2>{questions ? 'Question Bank' : 'Notes & study materials'}</h2>
        <div className="tools">
          {cats.map((s, i) => (
            <button
              disabled={busy}
              key={s}
              className={tab === i ? 'primary' : ''}
              onClick={() => {
                setTab(i);
                select('');
                show(false);
                say('');
                search('');
              }}
            >
              {s}
            </button>
          ))}
          {teacher && context && (
            <button disabled={busy} onClick={() => show(!posting)}>
              {posting ? 'Cancel' : 'Upload material'}
            </button>
          )}
          <button onClick={() => results.refetch()}>Refresh</button>
        </div>
        {teacher && !context && <p>No assigned classes found.</p>}
        {posting && context && (
          <form key={cat} onSubmit={submit}>
            <fieldset disabled={busy}>
              <label>
                Assigned class and subject
                <select
                  value={context.key}
                  onChange={(e) => target(e.target.value)}
                >
                  {choices.map((c) => (
                    <option value={c.key} key={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              {questions && !tab && (
                <label>
                  Paper type
                  <select name="type">
                    <option>Previous year</option>
                    <option>Model</option>
                  </select>
                </label>
              )}
              <label>
                Title
                <input required name="title" maxLength={180} />
              </label>
              <label>
                Description
                <textarea name="description" />
              </label>
              <label>
                Files · up to 50 MB each
                <input
                  type="file"
                  name="files"
                  multiple
                  required={questions || !!tab}
                  accept={allowed.map((e) => '.' + e).join(',')}
                />
              </label>
              <button className="primary mt-3">Publish</button>
            </fieldset>
          </form>
        )}
        <div className="fields">
          <label>
            Search
            <input
              value={query}
              placeholder="Subject, title or teacher"
              onChange={(e) => {
                search(e.target.value);
                select('');
              }}
            />
          </label>
          <label>
            Folder order
            <select value={sort} onChange={(e) => order(+e.target.value)}>
              {sorts.map((s, i) => (
                <option key={s} value={i}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
        {(results.data?.failed || results.isError || !!error) && (
          <p role="alert">
            Some materials could not load. Check the database migration and
            refresh.
          </p>
        )}
        <p role="status">{message}</p>
        {!groups.length && <p>No matching materials.</p>}
        <div className="periods">
          {groups.map((g) => (
            <button
              key={g.id}
              className={folder === g.id ? 'primary' : ''}
              onClick={() => select(folder === g.id ? '' : g.id)}
            >
              <FolderOpen size={17} />
              {g.title} · {g.items.length} ·{' '}
              {new Date(g.created_at).toLocaleDateString()}
            </button>
          ))}
        </div>
      </section>
      {opened && (
        <>
          <div className="fields">
            <h3>{opened.title}</h3>
            <label>
              File order
              <select value={inside} onChange={(e) => arrange(+e.target.value)}>
                {['Newest first', 'Oldest first', 'Title A–Z', 'Title Z–A'].map(
                  (s, i) => (
                    <option key={s} value={i + 1}>
                      {s}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          {opened.items.map((x) =>
            x.legacy ? (
              <Legacy key={x.id} item={x} refresh={() => results.refetch()} />
            ) : (
              <article className="card" key={x.id}>
                <h3>{x.title}</h3>
                <p>
                  {x.paper_type} · {x.teacher?.name} ·{' '}
                  {new Date(x.created_at).toLocaleString()} ·{' '}
                  {
                    choices.find(
                      (c) => c.g.id === x.section_id && c.s.id === x.subject_id,
                    )?.label
                  }
                </p>
                <p className="whitespace-pre-wrap">{x.description}</p>
                {x.files.map((f) => (
                  <FileAction key={f.path} {...f} />
                ))}
                {teacher && me?.id === x.teacher_id && (
                  <button disabled={busy} onClick={() => remove(x)}>
                    Delete material
                  </button>
                )}
              </article>
            ),
          )}
        </>
      )}
      {!questions && user?.role === 'admin' && (
        <details>
          <summary>Manage college notes</summary>
          <Legacy />
        </details>
      )}
    </div>
  );
}
