import { Link } from 'react-router-dom';
import {
  GraduationCap,
  Presentation,
  ShieldCheck,
  Users,
  ArrowUpRight,
  Sun,
  Moon,
  ArrowDown,
  ArrowUp,
  Orbit,
  Crown,
} from 'lucide-react';
import { useTheme } from '../lib/theme';
import { Stage } from '../components/Stage';
const roles = [
  ['student', 'Student', 'Grades, classes and notes', GraduationCap],
  ['teacher', 'Teacher', 'Attendance and coursework', Presentation],
  ['admin', 'College Admin', 'People and operations', ShieldCheck],
  ['parent', 'Parent', 'Progress and notices', Users],
] as const;
const chapters = [
  [
    'Student profile',
    'One academic identity.',
    'Find your registration details, course, semester and section together on your profile.',
  ],
  [
    'Attendance',
    'Every class counts.',
    'Check your attendance by subject. Teachers can swipe through the roster, undo a mark and review the class before submitting.',
  ],
  [
    'Academics',
    'See your progress.',
    'Compare semester results, check individual marks and revisit the study materials shared by your teachers.',
  ],
  [
    'Timetable',
    'Plan your day.',
    'See which class is in session, what comes next and how the rest of your week looks.',
  ],
  [
    'Leaderboard',
    'Find your place.',
    'Compare your standing in your section and across your course and semester.',
  ],
  [
    'ERP AI',
    'Ask about your studies.',
    'Bring questions about attendance, grades and coursework to your academic assistant.',
  ],
];
export default function Welcome() {
  const { theme, toggle } = useTheme();
  return (
    <main className="orbit-home">
      <div className="stage-track">
        <Stage story />
      </div>
      <section className="intro" id="start">
        <header>
          <div className="wordmark">
            <span>
              <GraduationCap size={26} />
            </span>
            Campus ERP
          </div>
          <button aria-label="Toggle theme" onClick={toggle}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Link to="/login/super">
            <Crown size={16} /> Super Admin
          </Link>
        </header>
        <div className="headline">
          <div className="eyeline">
            <Orbit size={17} /> Academic portal
          </div>
          <h1>
            Your campus,
            <br />
            <span className="gradient-text__content">in orbit.</span>
          </h1>
          <p>
            From your first class to your final results, keep your academic life
            in one place.
          </p>
        </div>
        <div className="access">
          <h2>Choose your role</h2>
          <nav aria-label="Sign in by role">
            {roles.map(([path, name, description, Icon]) => (
              <Link key={path} to={'/login/' + path}>
                <span>
                  <Icon size={24} />
                </span>
                <ArrowUpRight size={18} />
                <strong>{name}</strong>
                <small>{description}</small>
              </Link>
            ))}
          </nav>
          <a className="explore" href="#profile">
            <ArrowDown size={15} /> Explore Campus ERP
          </a>
        </div>
      </section>
      {chapters.map(([name, title, description], i) => (
        <section
          id={i === 0 ? 'profile' : undefined}
          className="chapter"
          key={name}
        >
          <div>
            <div className="eyeline">
              0{i + 1} &nbsp; / &nbsp; {name}
            </div>
            <h2>{title}</h2>
            <p>{description}</p>
            <a className="explore" href="#start">
              <ArrowUp size={15} /> Choose your role
            </a>
          </div>
        </section>
      ))}
    </main>
  );
}
