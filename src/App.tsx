import { Suspense, lazy } from 'react';
import { Route, Routes, Navigate } from 'react-router-dom';
import Shell from './components/Shell';
import { RequireAuth, OnlyWhenLoggedOut } from './components/Protected';

const Progression=lazy(()=>import('./pages/Progression'))
const Faculty=lazy(()=>import('./pages/Faculty'))
const Welcome       = lazy(() => import('./pages/Welcome'));
const StudentLogin  = lazy(() => import('./pages/StudentLogin'));
const TeacherLogin  = lazy(() => import('./pages/TeacherLogin'));
const AdminLogin    = lazy(() => import('./pages/AdminLogin'));
const ParentLogin   = lazy(() => import('./pages/ParentLogin'));
const SuperLogin    = lazy(() => import('./pages/SuperLogin'));
const FirstLogin    = lazy(() => import('./pages/FirstLogin'));
const SectionPicker = lazy(() => import('./pages/SectionPicker'));
const StudentProfile= lazy(() => import('./pages/StudentProfile'));

const Dashboard   = lazy(() => import('./pages/Dashboard'));
const Attendance  = lazy(() => import('./pages/Attendance'));
const Curriculum = lazy(() => import('./pages/Curriculum'));
const Timetable   = lazy(() => import('./pages/Timetable'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const Directory   = lazy(() => import('./pages/Directory'));
const Academics   = lazy(() => import('./pages/Academics'));
const Leave       = lazy(() => import('./pages/Leave'));
const Profile     = lazy(() => import('./pages/Profile'));
const ImportCenter= lazy(() => import('./pages/ImportCenter'));
const SuperAdmin  = lazy(() => import('./pages/SuperAdmin'));
const AdminStudents = lazy(() => import('./pages/AdminStudents'));
const AdminTeachers = lazy(() => import('./pages/AdminTeachers'));
const AdminTimetable = lazy(() => import('./pages/AdminTimetable'));
const Notices      = lazy(() => import('./pages/Notices'));
const Notes        = lazy(() => import('./pages/Library'));
const ErpAI        = lazy(() => import('./pages/ErpAI'));

export default function App() {
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        {/* Public */}
        <Route path="/welcome"       element={<OnlyWhenLoggedOut><Welcome /></OnlyWhenLoggedOut>} />
        <Route path="/login/student" element={<OnlyWhenLoggedOut><StudentLogin /></OnlyWhenLoggedOut>} />
        <Route path="/login/teacher" element={<OnlyWhenLoggedOut><TeacherLogin /></OnlyWhenLoggedOut>} />
        <Route path="/login/admin"   element={<OnlyWhenLoggedOut><AdminLogin /></OnlyWhenLoggedOut>} />
        <Route path="/login/parent"  element={<OnlyWhenLoggedOut><ParentLogin /></OnlyWhenLoggedOut>} />
        <Route path="/login/super"   element={<OnlyWhenLoggedOut><SuperLogin /></OnlyWhenLoggedOut>} />
        <Route path="/login"         element={<Navigate to="/welcome" replace />} />

        {/* Super admin */}
        <Route path="/super" element={<RequireAuth roles={['super']}><SuperAdmin /></RequireAuth>} />

        {/* First-login guard (students AND teachers) */}
        <Route path="/first-login" element={<RequireAuth roles={['student','teacher']}><FirstLogin /></RequireAuth>} />
        <Route path="/pick-section" element={<RequireAuth roles={['student']}><SectionPicker /></RequireAuth>} />

        {/* Protected app shell */}
        <Route element={<RequireAuth roles={['student','teacher','admin','parent']}><Shell /></RequireAuth>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard"   element={<Dashboard />} />
          <Route path="/attendance"  element={
            <RequireAuth roles={['teacher','admin']}><Attendance /></RequireAuth>
          } />
          <Route path="/curriculum" element={<Curriculum />} />
          <Route path="/timetable"    element={<Timetable />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/directory"   element={<Directory />} />
          <Route path="/academics"   element={<Academics />} />
          <Route path="/leave"       element={<Leave />} />
          <Route path="/notices"     element={<Notices />} />
          <Route path="/question-bank" element={<RequireAuth roles={['teacher','student']}><Notes key="bank" questions/></RequireAuth>}/>
          <Route path="/notes"        element={<Notes />} />
          <Route path="/erp-ai" element={
            <RequireAuth roles={['student']}><ErpAI /></RequireAuth>
          } />
          <Route path="/faculty/analysis" element={<RequireAuth roles={['teacher']}><Faculty/></RequireAuth>}/>
          <Route path="/admin/semester" element={<RequireAuth roles={['admin']}><Progression/></RequireAuth>}/>
          <Route path="/import"       element={<RequireAuth roles={['admin']}><ImportCenter /></RequireAuth>} />
          <Route path="/admin/students"  element={<RequireAuth roles={['admin']}><AdminStudents /></RequireAuth>} />
          <Route path="/admin/teachers"  element={<RequireAuth roles={['admin']}><AdminTeachers /></RequireAuth>} />
          <Route path="/admin/timetable" element={<RequireAuth roles={['admin']}><AdminTimetable /></RequireAuth>} />
          <Route path="/profile"         element={<Profile />} />
          <Route path="/students/:regNo" element={<StudentProfile />} />
        </Route>

        <Route path="*" element={<Navigate to="/welcome" replace />} />
      </Routes>
    </Suspense>
  );
}

function Fallback() {
  return (
    <div className="min-h-dvh grid place-items-center">
      <div role="status" className="w-64 space-y-3"><span className="sr-only">Loading page</span><div className="shimmer h-8 rounded-xl"/><div className="shimmer h-24 rounded-xl"/></div>
    </div>
  );
}
