import papers from './bca2026.json';
import model from './paperModel.json';
import type { AiSnapshot } from './erpAi';

export function progress(
  att: number | null,
  results: { semester: number; sgpa: number | null }[],
) {
  const entries = results
    .filter((r) => r.sgpa != null && Number.isFinite(+r.sgpa))
    .sort((a, b) => a.semester - b.semester);
  const last = entries.at(-1),
    prev = entries.at(-2);
  const diff =
    last && prev ? +(Number(last.sgpa) - Number(prev.sgpa)).toFixed(2) : null;
  const state =
    att != null && att < 75
      ? 'attendance'
      : diff != null && diff < 0
        ? 'review'
        : diff != null && diff > 0
          ? 'rising'
          : diff === 0
            ? 'steady'
            : 'start';
  const title = {
    attendance: 'Focus on attendance',
    review: 'Review your last term',
    rising: 'SGPA is rising',
    steady: 'Holding steady',
    start: 'Your progress',
  }[state];
  const summary = last
    ? 'Sem ' +
      last.semester +
      ' SGPA ' +
      Number(last.sgpa).toFixed(2) +
      (prev
        ? ' · ' +
          (diff! > 0 ? '+' : '') +
          diff!.toFixed(2) +
          ' vs Sem ' +
          prev.semester
        : '')
    : 'Waiting for a recorded SGPA';
  return { state, title, summary, diff };
}

export function curriculumAnswer(
  question: string,
  current?: number,
  snap?: AiSnapshot,
) {
  const q = question.toLowerCase().replace(/\berp\s*ai\b/g, '').replace(/\b5th semester\b/g,'semester 5').replace(/\b6th semester\b/g,'semester 6');
  const explicit = q.match(
    /\b(?:semester|sem)\s*([56])\b|\b([56])(?:th)?\s*(?:sem|semester)\b/,
  );
  const term = explicit ? Number(explicit[1] || explicit[2]) : current;
  if (/\b(?:sem(?:ester)?\s*[1-47-9]|[1-47-9](?:st|nd|rd|th)?\s*sem(?:ester)?)\b/.test(q))return;
  const words = [...new Set(q.match(/[a-z0-9]+/g) || [])].filter((w) =>
    Object.hasOwn(model.weights, w),
  );
  const direct = papers.find((p) => words.includes(p.code.toLowerCase()));
  const ranked = model.codes
    .map((code, i) => ({
      code,
      score: words.reduce((s, t) => s + model.weights[t][i], 0),
    }))
    .sort((a, b) => b.score - a.score);
  const best = direct || papers.find((p) => p.code === ranked[0].code);
  const subject =
    direct ||
    (ranked[0].score > 1.4 &&
    ranked[0].score - ranked[1].score > 0.45 &&
    words.some(
      (w) =>
        ![
          'and',
          'with',
          'lab',
          'theory',
          'practical',
          'using',
          'of',
          'applications',
          'development',
          'framework',
          'work',
        ].includes(w),
    )
      ? best
      : undefined);
  if (subject) {
    const p = subject;
    const record = snap?.subjects.find(
      (s) => s.code === p.code && s.semester === p.semester,
    );
    const a = record?.attendance;
    const lines = [
      p.name +
        ' · Semester ' +
        p.semester +
        ' · ' +
        p.code +
        (p.code === 'COM4' ? ' (local ID)' : ''),
      p.credits +
        ' credits · ' +
        p.ia +
        ' internal + ' +
        p.see +
        ' exam = ' +
        (p.ia + p.see) +
        ' maximum marks · ' +
        p.exam +
        ' hr exam',
      p.lecture +
        ' lecture and ' +
        p.practical +
        ' practical hours per week. Open BCA curriculum for the full syllabus.',
    ];
    if (snap && (p.semester === current || /my|attend|score/.test(q))) {
      lines.push(
        a?.total
          ? 'Your attendance · ' + a.present + '/' + a.total + ' present'
          : 'No attendance recorded for this paper.',
      );
      if (record?.percent != null)
        lines.push(
          'Your recorded marks · ' + record.total + '/' + record.total_max,
        );
      else if (/marks|score|grade/.test(q))
        lines.push('No personal marks recorded for this paper.');
    }
    return lines.join('\n\n');
  }
  if (
    !/\b(syllabus|curriculum|papers?|credits?|subjects?|labs?|courses?)\b/.test(
      q,
    ) ||
    /weak|lowest|focus|study plan|backlog|attendance|strong|improve|failed/.test(
      q,
    )
  )
    return;
  const terms = /\b5(?:th)?\b.*\b6(?:th)?\b|both semesters/.test(q)
    ? [5, 6]
    : [term];
  if (terms.some((n) => n !== 5 && n !== 6))
    return 'Which BCA semester would you like to see, 5 or 6?';
  return terms
    .map((n) => {
      const list = papers.filter(
        (p) =>
          p.semester === n && (!/\blabs?\b/.test(q) || p.name.endsWith(' Lab')),
      );
      return [
        'BCA semester ' +
          n +
          ' · ' +
          list.reduce((a, p) => a + p.credits, 0) +
          ' credits · ' +
          list.reduce((a, p) => a + p.ia + p.see, 0) +
          ' marks',
        ...list.map((p) => '- ' + p.name + ' · ' + p.credits + ' credits'),
      ].join('\n');
    })
    .join('\n\n');
}

export function learningAnswer(snap: AiSnapshot, q: string) {
  if (
    /my progress|how am i doing|how am i performing|show progress|progress report|what should i (improve|focus)|focus on this week|analy[sz]e my (academic )?performance/i.test(
      q,
    )
  ) {
    const a = snap.overall_attendance;
    const p = progress(a?.total ? a.pct : null, snap.semesters);
    const lowest = snap.subjects
      .filter(
        (s) => s.semester === snap.student.semester && s.attendance?.total,
      )
      .sort((a, b) => a.attendance!.pct - b.attendance!.pct)[0];
    const out = [p.title, p.summary];
    if (a?.total) {
      out.push(
        'Overall attendance · ' +
          a.present +
          '/' +
          a.total +
          ' present (' +
          a.pct +
          '%).',
      );
      const count = Math.max(0, 3 * a.total - 4 * a.present);
      if (count)
        out.push(
          'For a 75% planning target, attend the next ' +
            count +
            ' consecutive classes. This estimate counts only present periods.',
        );
    }
    if (lowest)
      out.push(
        'Lowest recorded attendance this term · ' +
          lowest.name +
          ' (' +
          lowest.attendance!.pct +
          '%). Review the last lesson before your next class.',
      );
    if (p.diff != null && p.diff < 0)
      out.push(
        'Compare the last two sets of results and schedule one practice session for a subject that declined.',
      );
    return out.join('\n\n');
  }
  if (/bca/i.test(snap.student.course) || /\bbca\b/i.test(q))
    return curriculumAnswer(q, snap.student.semester, snap);
}
