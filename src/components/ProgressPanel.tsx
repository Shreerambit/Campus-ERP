import { useEffect } from 'react';
import { progress } from '../lib/learning';
import './progress.css';

export default function ProgressPanel({
  attendance,
  results,
  ask,
}: {
  attendance: number | null;
  results: { semester: number; sgpa: number | null }[];
  ask?: () => void;
}) {
  const { state, title, summary, diff } = progress(attendance, results);
  const value =
    attendance == null ? null : Math.min(100, Math.max(0, attendance));
  useEffect(() => {
    document.documentElement.dataset.progress = state;
    return () => {
      delete document.documentElement.dataset.progress;
    };
  }, [state]);
  const guide =
    state === 'attendance'
      ? 'Attendance is below the 75% planning target. Check your next classes.'
      : state === 'review'
        ? 'Compare your last two semester results to choose a topic for review.'
        : state === 'rising'
          ? 'Keep the study habits that helped your latest result.'
          : state === 'steady'
            ? 'Choose one topic to strengthen this week.'
            : 'Your trend will appear after two semester results.';
  return (
    <section className="learning-panel" data-phase={state}>
      <svg
        className="flow-field"
        aria-hidden="true"
        viewBox="0 0 780 230"
        preserveAspectRatio="none"
      >
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            d={
              'M-40 ' +
              (165 + i * 6) +
              ' Q 140 ' +
              (55 + i * 10) +
              ' 350 ' +
              (175 + i * 3) +
              ' T 850 ' +
              (diff != null && diff > 0 ? 10 + i * 9 : 115 + i * 6)
            }
          />
        ))}
      </svg>
      <div className="learning-dial">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="51" stroke="#ffffff26" />
          <circle
            key={value}
            className="study-arc"
            cx="60"
            cy="60"
            r="51"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={100 - (value ?? 0)}
            strokeLinecap="round"
          />
          {value != null && (
            <circle
              cx="60"
              cy="9"
              r="5"
              fill="white"
              stroke="none"
              transform={'rotate(' + value * 3.6 + ' 60 60)'}
            />
          )}
        </svg>
        <strong>{value == null ? '—' : value + '%'}</strong>
        <small>Attendance</small>
      </div>
      <div className="learning-copy">
        <span>Student progress</span>
        <h2>{title}</h2>
        <b>{summary}</b>
        <p>{guide}</p>
        {ask && <button onClick={ask}>Ask ERP AI about my progress ↗</button>}
      </div>
    </section>
  );
}
