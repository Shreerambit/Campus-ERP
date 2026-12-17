import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Student } from './students';
import { HAS_SUPABASE, supabase } from './supabase';
import { fetchMyProfile, fetchStudentByReg } from './db';
import { dbToStudent } from './liveData';
import { ensureDeptCourseLookups } from './tenant';

export type Role = 'student' | 'teacher' | 'admin' | 'parent' | 'super';

export type SessionUser = {
  authUid?: string;
  role: Role;
  id: string; // reg_no (student), username (teacher), admin_id, super_id
  displayName: string;
  college_id?: string;
  student?: Student;
  passwordChanged?: boolean;
  photo?: string;
  email?: string;
  emergencyContact?: string;
};

type AuthState = {
  user: SessionUser | null;
  remember: boolean;
  loading: boolean;
  isRemote: boolean;
  loginStudent: (opts: {
    collegeId: string;
    regNo: string;
    dobISO: string;
    remember: boolean;
  }) => Promise<{ ok: boolean; error?: string; firstLogin?: boolean }>;
  loginTeacher: (opts: {
    collegeId: string;
    empId: string;
    password: string;
    remember: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginAdmin: (opts: {
    collegeId: string;
    adminId: string;
    password: string;
    remember: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginParent: (opts: {
    collegeId: string;
    regNo: string;
    password: string;
    remember: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginSuper: (
    id: string,
    password: string,
    remember: boolean,
  ) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (
    current: string,
    next: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  updateProfile: (
    patch: Partial<Pick<SessionUser, 'photo' | 'email' | 'emergencyContact'>>,
  ) => Promise<void>;
  setSection: (section: string) => void;
  logout: () => Promise<void>;
};

const STORAGE_KEY = 'campus.session.v3';
const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const signingIn = useRef(false);
  const currentUid = useRef<string>();
  const [remember, setRemember] = useState<boolean>(
    () => !!localStorage.getItem(STORAGE_KEY),
  );
  const [loading, setLoading] = useState<boolean>(HAS_SUPABASE);

  const persist = (u: SessionUser | null, rem: boolean) => {
    setUser(u);
    setRemember(rem);
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
    if (!u) return;
    const { authUid, role, college_id, id } = u;
    (rem ? localStorage : sessionStorage).setItem(
      STORAGE_KEY,
      JSON.stringify({ authUid, role, college_id, id }),
    );
  };

  // Never render a previous profile while the SDK restores or changes identity.
  const generation = useRef(0);
  useEffect(() => {
    if (!supabase) return;
    const safety = setTimeout(() => setLoading(false), 8000);
    let timer: number;
    let active: string | undefined;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const uid = session?.user.id;
      if (uid && uid === active) return;
      currentUid.current = uid;
      active = uid;
      const ticket = ++generation.current;
      clearTimeout(timer);
      if (!uid) {
        persist(null, false);
        clearTimeout(safety);
        setLoading(false);
        return;
      }
      setUser(null);
      if (signingIn.current && event === 'SIGNED_IN') return;
      // Defer SDK calls until the auth lock has been released.
      timer = window.setTimeout(() => {
        rebuildFromSupabase(uid, ticket)
          .catch(() => {})
          .finally(() => {
            if (ticket === generation.current) {
              clearTimeout(safety);
              setLoading(false);
            }
          });
      }, 0);
    });
    return () => {
      generation.current++;
      clearTimeout(timer);
      clearTimeout(safety);
      sub.subscription.unsubscribe();
    };
  }, []);

  async function rebuildFromSupabase(uid: string, ticket: number) {
    if (!supabase) return;
    const profile = await fetchMyProfile();
    if (!profile || profile.id !== uid || ticket !== generation.current) return;

    let student: Student | undefined;
    let id: string = profile.full_name || 'user';
    let displayName: string = profile.full_name || 'User';
    let photo: string | undefined = profile.photo_url || undefined;
    let email: string | undefined;
    let emergencyContact: string | undefined;
    let passwordChanged = true;
    const college_id = profile.college_id ?? undefined;

    if (profile.role === 'student' && college_id) {
      await ensureDeptCourseLookups(college_id);
      const { data } = await supabase
        .from('students')
        .select('*')
        .eq('auth_user_id', profile.id)
        .maybeSingle();
      if (data) {
        student = dbToStudent(data);
        id = student.reg_no;
        displayName = student.name;
        photo = student.photo || photo;
        email = student.personal_email || undefined;
        emergencyContact = student.emergency_contact || undefined;
        passwordChanged = data.password_changed;
      }
    } else if (profile.role === 'teacher' && college_id) {
      // Canonical teacher identity: join profiles → teachers by auth_user_id
      const { data: t } = await supabase
        .from('teachers')
        .select(
          'id, username, name, photo_url, email, password_changed, status',
        )
        .eq('auth_user_id', profile.id)
        .eq('college_id', college_id)
        .maybeSingle();
      if (t) {
        if (t.status === 'inactive' || t.status === 'archived') return;
        id = t.username || t.id;
        displayName = t.name || profile.full_name || 'Faculty';
        photo = t.photo_url || photo;
        email = t.email || undefined;
        passwordChanged = t.password_changed;
      } else {
        // Fallback: some rows may have been linked by username before auth_user_id was set.
        // Match by email suffix on the auth user.
        const { data: u } = await supabase.auth.getUser();
        const emailAddr = u.user?.email || '';
        const uname = emailAddr.split('@')[0];
        if (uname) {
          const { data: t2 } = await supabase
            .from('teachers')
            .select(
              'id, username, name, photo_url, email, password_changed, status',
            )
            .eq('college_id', college_id)
            .ilike('username', uname)
            .maybeSingle();
          if (t2) {
            if (t2.status === 'inactive' || t2.status === 'archived') return;
            id = t2.username || t2.id;
            displayName = t2.name || profile.full_name || 'Faculty';
            photo = t2.photo_url || photo;
            email = t2.email || undefined;
            passwordChanged = t2.password_changed;
          }
        }
      }
    } else if (profile.role === 'parent' && college_id) {
      // Parent identity: derive reg_no from email `parent-<regno>@<college>.parent.local`
      const { data: u } = await supabase.auth.getUser();
      const emailAddr = u.user?.email || '';
      const localPart = emailAddr.split('@')[0] || '';
      const regNo = localPart.replace(/^parent-/, '').toUpperCase();
      if (regNo) {
        await ensureDeptCourseLookups(college_id);
        const s = await fetchStudentByReg(college_id, regNo).catch(() => null);
        if (s) {
          student = dbToStudent(s);
          id = regNo;
          displayName = `Parent of ${s.name}`;
          photo = s.photo_url || photo;
        } else {
          id = regNo;
          displayName = 'Parent';
        }
      }
    } else if (profile.role === 'admin' && college_id) {
      const { data: u } = await supabase.auth.getUser();
      const emailAddr = u.user?.email || 'admin';
      id = emailAddr.split('@')[0].toUpperCase();
      displayName = `College Admin · ${id}`;
    } else if (profile.role === 'super') {
      const { data: u } = await supabase.auth.getUser();
      const emailAddr = u.user?.email || 'super';
      id = emailAddr.split('@')[0].toUpperCase();
      displayName = `Super Admin · ${id}`;
    }

    if (ticket !== generation.current) return;
    persist(
      {
        authUid: uid,
        role: profile.role,
        id,
        college_id,
        displayName,
        photo,
        email,
        emergencyContact,
        passwordChanged,
        student,
      },
      !sessionStorage.getItem(STORAGE_KEY),
    );
  }

  // Bind role and tenant to the authenticated profile before mounting protected pages.
  async function authenticate(
    email: string,
    password: string,
    role: Role,
    college?: string,
  ) {
    if (signingIn.current) return null;
    signingIn.current = true;
    try {
      const { data, error } = await supabase!.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.user) return null;
      const profile = await fetchMyProfile().catch(() => null);
      if (currentUid.current !== data.user.id) return null;
      if (
        !profile ||
        profile.id !== data.user.id ||
        profile.role !== role ||
        (college && profile.college_id !== college)
      ) {
        await supabase!.auth.signOut({ scope: 'local' });
        return null;
      }
      return data;
    } catch {
      return null;
    } finally {
      signingIn.current = false;
    }
  }

  /* ==========================================================
   *  STUDENT LOGIN — shadow email pattern from migration 009d
   * ========================================================== */
  const loginStudent: AuthState['loginStudent'] = async ({
    collegeId,
    regNo,
    dobISO,
    remember: rem,
  }) => {
    if (!HAS_SUPABASE || !supabase)
      return { ok: false, error: 'Supabase is not configured.' };
    const dbStudent = await fetchStudentByReg(collegeId, regNo).catch(
      () => null,
    );
    if (!dbStudent)
      return {
        ok: false,
        error: 'Registration number not found in this college.',
      };
    const email = `${dbStudent.reg_no.toLowerCase()}@${collegeId}.student.local`;
    const loginData = await authenticate(email, dobISO, 'student', collegeId);
    if (!loginData) return { ok: false, error: 'Incorrect password.' };

    if (currentUid.current !== loginData.user.id)
      return { ok: false, error: 'Session changed. Sign in again.' };
    persist(
      {
        authUid: loginData.user?.id,
        role: 'student',
        id: dbStudent.reg_no,
        college_id: collegeId,
        displayName: dbStudent.name,
        student: dbToStudent(dbStudent),
        passwordChanged: dbStudent.password_changed,
        photo: dbStudent.photo_url || undefined,
        email: dbStudent.personal_email || undefined,
        emergencyContact: dbStudent.emergency_contact || undefined,
      },
      rem,
    );
    return { ok: true, firstLogin: !dbStudent.password_changed };
  };

  /* ==========================================================
   *  TEACHER LOGIN — username-based (shadow email)
   * ========================================================== */
  const loginTeacher: AuthState['loginTeacher'] = async ({
    collegeId,
    empId,
    password,
    remember: rem,
  }) => {
    if (!HAS_SUPABASE || !supabase)
      return { ok: false, error: 'Supabase is not configured.' };
    const username = empId.trim().toLowerCase().replace(/\s+/g, '');
    const email = username.includes('@')
      ? username
      : `${username}@${collegeId}.teacher.local`;
    const loginData = await authenticate(email, password, 'teacher', collegeId);
    if (!loginData)
      return { ok: false, error: 'Incorrect username or password.' };

    const { data: row } = await supabase
      .from('teachers')
      .select(
        'id, username, name, photo_url, password_changed, college_id, status',
      )
      .eq('college_id', collegeId)
      .ilike('username', username)
      .maybeSingle();

    if (row?.status === 'inactive' || row?.status === 'archived') {
      await supabase.auth.signOut();
      return {
        ok: false,
        error: 'Your account has been deactivated by the admin.',
      };
    }

    if (currentUid.current !== loginData.user.id)
      return { ok: false, error: 'Session changed. Sign in again.' };
    persist(
      {
        authUid: loginData.user?.id,
        role: 'teacher',
        id: username,
        college_id: collegeId,
        displayName: row?.name || `Faculty · ${username}`,
        passwordChanged: row?.password_changed ?? true,
        photo: row?.photo_url || undefined,
      },
      rem,
    );
    return { ok: true };
  };

  /* ==========================================================
   *  ADMIN LOGIN — email as-is
   * ========================================================== */
  const loginAdmin: AuthState['loginAdmin'] = async ({
    collegeId,
    adminId,
    password,
    remember: rem,
  }) => {
    if (!HAS_SUPABASE || !supabase)
      return { ok: false, error: 'Supabase is not configured.' };
    const email = adminId.includes('@') ? adminId : adminId.toLowerCase();
    const loginData = await authenticate(email, password, 'admin', collegeId);
    if (!loginData) return { ok: false, error: 'Incorrect password.' };

    if (currentUid.current !== loginData.user.id)
      return { ok: false, error: 'Session changed. Sign in again.' };
    persist(
      {
        authUid: loginData.user?.id,
        role: 'admin',
        id: adminId.toUpperCase(),
        college_id: collegeId,
        displayName: `College Admin · ${adminId}`,
        passwordChanged: true,
      },
      rem,
    );
    return { ok: true };
  };

  /* ==========================================================
   *  PARENT LOGIN — parent-<reg>@<college>.parent.local
   * ========================================================== */
  const loginParent: AuthState['loginParent'] = async ({
    collegeId,
    regNo,
    password,
    remember: rem,
  }) => {
    if (!HAS_SUPABASE || !supabase)
      return { ok: false, error: 'Supabase is not configured.' };
    const email = `parent-${regNo.toLowerCase()}@${collegeId}.parent.local`;
    const loginData = await authenticate(email, password, 'parent', collegeId);
    if (!loginData) return { ok: false, error: 'Incorrect parent password.' };

    // Fetch linked student for display
    const s = await fetchStudentByReg(collegeId, regNo).catch(() => null);
    if (currentUid.current !== loginData.user.id)
      return { ok: false, error: 'Session changed. Sign in again.' };
    persist(
      {
        authUid: loginData.user?.id,
        role: 'parent',
        id: regNo,
        college_id: collegeId,
        displayName: s ? `Parent of ${s.name}` : 'Parent',
        student: s ? dbToStudent(s) : undefined,
        passwordChanged: true,
        photo: s?.photo_url || undefined,
      },
      rem,
    );
    return { ok: true };
  };

  /* ==========================================================
   *  SUPER ADMIN LOGIN
   * ========================================================== */
  const loginSuper: AuthState['loginSuper'] = async (id, password, rem) => {
    if (!HAS_SUPABASE || !supabase)
      return { ok: false, error: 'Supabase is not configured.' };
    const email = id.includes('@') ? id : id.toLowerCase();
    const loginData = await authenticate(email, password, 'super');
    if (!loginData) return { ok: false, error: 'Incorrect password.' };

    if (currentUid.current !== loginData.user.id)
      return { ok: false, error: 'Session changed. Sign in again.' };
    persist(
      {
        authUid: loginData.user?.id,
        role: 'super',
        id: id.toUpperCase(),
        displayName: `Super Admin · ${id}`,
        passwordChanged: true,
      },
      rem,
    );
    return { ok: true };
  };

  /* ==========================================================
   *  Password change (students + teachers)
   * ========================================================== */
  const changePassword: AuthState['changePassword'] = async (
    _current,
    next,
  ) => {
    if (next.length < 6)
      return {
        ok: false,
        error: 'New password must be at least 6 characters.',
      };
    if (!HAS_SUPABASE || !supabase)
      return { ok: false, error: 'Supabase is not configured.' };
    const { data: authData, error } = await supabase.auth.updateUser({
      password: next,
    });
    if (error) return { ok: false, error: error.message };

    // Flip the DB flag so the next login skips First-Login.
    // If the update silently no-ops (e.g. missing RLS policy) we STILL
    // mark the session as changed so the user isn't looped forever.
    const authUid = authData?.user?.id;
    if (user?.role === 'student' && user?.student) {
      const { error: e2 } = await supabase
        .from('students')
        .update({ password_changed: true })
        .eq('reg_no', user.student.reg_no)
        .eq('college_id', user.college_id!);
      if (e2)
        console.warn(
          '[auth] student password_changed flag not persisted:',
          e2.message,
        );
    } else if (user?.role === 'teacher' && user?.college_id) {
      // Prefer auth_user_id (works with the new self-update RLS policy).
      // Fall back to username filter for older seeded rows.
      let e2: any = null;
      if (authUid) {
        const r = await supabase
          .from('teachers')
          .update({ password_changed: true })
          .eq('auth_user_id', authUid);
        e2 = r.error;
      }
      if (e2 || !authUid) {
        const r = await supabase
          .from('teachers')
          .update({ password_changed: true })
          .eq('college_id', user.college_id)
          .ilike('username', user.id);
        if (r.error)
          console.warn(
            '[auth] teacher password_changed flag not persisted:',
            r.error.message,
          );
      }
    }
    persist({ ...user!, passwordChanged: true }, remember);
    return { ok: true };
  };

  const updateProfile: AuthState['updateProfile'] = async (patch) => {
    if (!user || !supabase) return;
    if (user.student) {
      await supabase
        .from('students')
        .update({
          photo_url: patch.photo ?? undefined,
          personal_email: patch.email ?? undefined,
          emergency_contact: patch.emergencyContact ?? undefined,
        })
        .eq('reg_no', user.student.reg_no)
        .eq('college_id', user.college_id!);
    }
    persist({ ...user, ...patch }, remember);
  };

  const logout: AuthState['logout'] = async () => {
    generation.current++;
    currentUid.current = undefined;
    persist(null, false);
    if (supabase) {
      const { error } = await supabase.auth
        .signOut()
        .catch((error) => ({ error }));
      if (error)
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
  };

  const setSection: AuthState['setSection'] = (section) => {
    if (!user?.student) return;
    const nextStudent = { ...user.student, section };
    persist({ ...user, student: nextStudent }, remember);
  };

  const value = useMemo<AuthState>(
    () => ({
      user,
      remember,
      loading,
      isRemote: HAS_SUPABASE,
      loginStudent,
      loginTeacher,
      loginAdmin,
      loginParent,
      loginSuper,
      changePassword,
      updateProfile,
      setSection,
      logout,
    }),
    [user, remember, loading],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
