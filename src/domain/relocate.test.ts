import { describe, expect, it } from 'vitest';
import { classPeriods, reference } from './cases.testutil';
import { emptyProject } from './defaults';
import { applyMove, applySwap, companions, lessons, placeTargets, shareStudents } from './manual';
import { unmetPreferences } from './preferences';
import { describeImpact, relocate } from './relocate';
import { slotKey, type Project } from './types';

/** Choques del horario, comparando todos los pares: no usa las funciones que deciden los destinos. */
function clashes(p: Project): number {
  const all = lessons(p);
  let n = 0;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.pl.day !== b.pl.day || a.startIdx >= b.startIdx + b.dur || b.startIdx >= a.startIdx + a.dur) continue;
    if (shareStudents(p, a.unit, b.unit) || (a.unit.teacherId && a.unit.teacherId === b.unit.teacherId) || (a.pl.roomId && a.pl.roomId === b.pl.roomId)) n++;
  }
  return n;
}
/** Clases en recreos, tramos cerrados, horas en que el profesor no puede o reservadas para el consejo. */
const misplaced = (p: Project) => lessons(p).filter((l) => Array.from({ length: l.dur }, (_, k) => p.school.periods[l.startIdx + k]).some((per) => {
  const k = per && slotKey(l.pl.day, per.id);
  return !per || per.kind !== 'clase' || p.school.closed.includes(k) || p.rules.teacherMeetingSlots.includes(k)
    || !!p.teachers.find((t) => t.id === l.unit.teacherId)?.unavailable.includes(k);
})).length;

/** Dos cursos y tres profesores en tres bloques diarios, sin reglas activas. `at` ubica cada fila: "día:bloque". */
function tiny(rows: { course: number; subject: string; teacher: string; at: string[] }[]): Project {
  const p = emptyProject();
  p.school.periods = p.school.periods.filter((x) => x.kind === 'clase').slice(0, 3).map((x, i) => ({ ...x, id: `b${i}` }));
  p.rules.coursesNoGaps = p.rules.coursesStartFirstBlock = p.rules.spreadSubjectDays = false;
  p.courses = [0, 1].map((i) => ({ id: `c${i}`, name: `Curso ${i}`, level: '', divisions: [] }));
  p.subjects = [...new Set(rows.map((r) => r.subject))].map((id) => ({ id, name: id, short: '', color: '#4f7cac', roomId: null }));
  p.teachers = [...new Set(rows.map((r) => r.teacher))].map((id) => ({ id, name: id, maxHours: null, maxDays: null, unavailable: [] }));
  p.assignments = rows.map((r, i) => ({ id: `a${i}`, courseId: `c${r.course}`, groupId: null, subjectId: r.subject, teacherId: r.teacher, blocks: r.at.map(() => 1) }));
  p.timetable = { generatedAt: '9999', seconds: 1, placements: rows.flatMap((r, i) => r.at.map((at, k) => ({ key: `a${i}#${k}`, day: Number(at.split(':')[0]), periodId: at.split(':')[1], roomId: null }))) };
  return p;
}

describe('destinos de un bloque', () => {
  it('en un colegio real, todos los destinos dejan el horario sin choques ni clases fuera de lugar', () => {
    const p = reference('generada');
    // Reglas que la referencia no trae, para que haya algo que respetar.
    p.teachers.forEach((t, i) => {
      const busy = new Set(lessons(p).filter((l) => l.unit.teacherId === t.id).flatMap((l) => Array.from({ length: l.dur }, (_, k) => slotKey(l.pl.day, p.school.periods[l.startIdx + k].id))));
      t.unavailable = p.school.days.flatMap((_, d) => classPeriods(p).map((x) => slotKey(d, x.id))).filter((k, n) => (n + i) % 4 === 0 && !busy.has(k));
    });
    expect(clashes(p)).toBe(0);
    expect(misplaced(p)).toBe(0);
    const all = lessons(p);
    const original = JSON.stringify(p);
    let moves = 0, swaps = 0;
    for (let i = 0; i < all.length; i += 10) {
      const keys = companions(p, all[i].pl.key);
      for (const o of relocate(p, keys, all)) {
        const copy = structuredClone(p);
        if (o.swapWith) { applySwap(copy, keys, o.swapWith); swaps++; } else { applyMove(copy, keys, o.day, o.periodId); moves++; }
        expect(clashes(copy)).toBe(0);
        expect(misplaced(copy)).toBe(0);
        // El impacto anunciado es el que resulta al aplicarlo.
        const unmet = (x: Project) => { const u = unmetPreferences(x); return u.spread.reduce((n, s) => n + s.days.length, 0) + u.windows.length; };
        expect(unmet(copy) - unmet(p)).toBe(o.breaks.length - o.fixes.length);
      }
    }
    expect(moves).toBeGreaterThan(20);
    expect(swaps).toBeGreaterThan(20);
    expect(JSON.stringify(p)).toBe(original); // buscar destinos no cambia nada
  }, 120_000);

  it('ofrece los mismos lugares que la grilla, menos el actual', () => {
    const p = reference('generada');
    const all = lessons(p);
    for (const l of [all[0], all[100], all[300]]) {
      const keys = companions(p, l.pl.key);
      const valid = [...placeTargets(p, keys, all)].filter(([k, t]) => t.ok && k !== slotKey(l.pl.day, l.pl.periodId)).map(([k]) => k);
      expect(relocate(p, keys, all).map((o) => slotKey(o.day, o.periodId)).sort()).toEqual(valid.sort());
    }
  });

  it('primero los lugares libres, y al final los que mueven algo fijado', () => {
    const p = tiny([{ course: 0, subject: 'Mat', teacher: 'Soto', at: ['0:b0'] }, { course: 0, subject: 'Len', teacher: 'Vega', at: ['0:b1'] }, { course: 0, subject: 'His', teacher: 'Rojas', at: ['0:b2'] }]);
    p.locks['a1#0'] = { day: 0, periodId: 'b1' };
    const options = relocate(p, ['a0#0']);
    const len = options.findIndex((o) => o.swapWith?.includes('a1#0')), his = options.findIndex((o) => o.swapWith?.includes('a2#0'));
    expect(his).toBeGreaterThan(-1);
    expect(len).toBe(options.length - 1);
    expect(options[len].movesLocked).toEqual(['a1#0']);
    expect(describeImpact(p, options[len]).map((x) => x.text)).toContain('Mueve un bloque fijado 📌');
  });

  it('avisa y deja atrás lo que haría venir a un profesor otro día', () => {
    const p = tiny([{ course: 0, subject: 'Mat', teacher: 'Soto', at: ['0:b0', '1:b0'] }]);
    const options = relocate(p, ['a0#0']);
    expect(options.filter((o) => o.newDays.length === 0).map((o) => o.day)).toEqual([0, 0, 1, 1]); // los días que ya viene
    const wed = options.find((o) => o.day === 2)!;
    expect(wed.newDays).toEqual([{ teacherId: 'Soto', day: 2 }]);
    expect(describeImpact(p, wed).map((x) => x.text)).toContain('Soto tendría que venir el miércoles');
    expect(options.findIndex((o) => o.newDays.length > 0)).toBeGreaterThan(options.findLastIndex((o) => o.newDays.length === 0));
  });

  it('informa las preferencias que se dejan de cumplir y las que se recuperan', () => {
    const p = tiny([{ course: 0, subject: 'Mat', teacher: 'Soto', at: ['0:b0', '1:b0'] }]);
    p.rules.spreadSubjectDays = true; // preferible
    const same = relocate(p, ['a0#0']).find((o) => o.day === 1)!;
    expect(same.breaks).toEqual([{ kind: 'repartir', subjectId: 'Mat' }]);
    expect(describeImpact(p, same)[0]).toEqual({ kind: 'bad', text: 'Deja de cumplir la preferencia de repartir Mat en días distintos' });

    p.timetable!.placements[1].day = 0; p.timetable!.placements[1].periodId = 'b1';
    p.rules.subjectWindows = [{ id: 'w', subjectId: 'Mat', periodIds: ['b0', 'b1'], strength: 'preferible' }];
    const options = relocate(p, ['a0#0']);
    expect(options.find((o) => o.day === 1 && o.periodId === 'b0')).toMatchObject({ breaks: [], fixes: [{ kind: 'repartir', subjectId: 'Mat' }] });
    expect(options.find((o) => o.day === 1 && o.periodId === 'b2')!.breaks).toEqual([{ kind: 'bloques-permitidos', subjectId: 'Mat' }]);
  });

  it('una regla obligatoria no se ofrece como destino, aunque la preferible sí', () => {
    const p = tiny([{ course: 0, subject: 'Mat', teacher: 'Soto', at: ['0:b0', '1:b0'] }]);
    p.rules.spreadSubjectDays = true;
    p.rules.spreadStrength = 'obligatoria';
    p.teachers[0].unavailable = [slotKey(2, 'b0')];
    p.rules.subjectWindows = [{ id: 'w', subjectId: 'Mat', periodIds: ['b0', 'b1'], strength: 'obligatoria' }];
    const places = relocate(p, ['a0#0']).map((o) => slotKey(o.day, o.periodId));
    expect(places.length).toBeGreaterThan(0);
    expect(places.some((k) => k.startsWith('1:'))).toBe(false);
    expect(places.some((k) => k.endsWith(':b2'))).toBe(false);
    expect(places).not.toContain('2:b0');
  });

  it('cuenta las ventanas que se agregan o se quitan', () => {
    const p = tiny([{ course: 0, subject: 'Mat', teacher: 'Soto', at: ['0:b0'] }, { course: 1, subject: 'Mat', teacher: 'Soto', at: ['0:b1'] }]);
    const gap = relocate(p, ['a0#0']).find((o) => o.day === 0 && o.periodId === 'b2')!;
    expect(gap.gaps).toBe(0);
    const p2 = tiny([{ course: 0, subject: 'Mat', teacher: 'Soto', at: ['0:b0'] }, { course: 1, subject: 'Mat', teacher: 'Soto', at: ['0:b2'] }]);
    const closer = relocate(p2, ['a0#0']);
    expect(closer[0]).toMatchObject({ day: 0, periodId: 'b1', gaps: -1 });
    expect(describeImpact(p2, closer[0])).toEqual([{ kind: 'ok', text: '1 ventana menos para los profesores' }]);
  });

  it('las clases en paralelo se mueven juntas, y sin horario no hay destinos', () => {
    const p = tiny([{ course: 0, subject: 'Mat', teacher: 'Soto', at: ['0:b0'] }]);
    p.assignments = [];
    p.subjects.push({ ...p.subjects[0], id: 'Art', name: 'Art' });
    p.teachers.push({ ...p.teachers[0], id: 'Vega', name: 'Vega', unavailable: [0, 1, 2].map((i) => slotKey(1, `b${i}`)) });
    p.electives = [{ id: 'e', name: 'Electivo', courseIds: ['c0', 'c1'], blocks: [1], options: [{ id: 'x', subjectId: 'Mat', teacherId: 'Soto' }, { id: 'y', subjectId: 'Art', teacherId: 'Vega' }] }];
    p.timetable!.placements = ['x', 'y'].map((o) => ({ key: `e:${o}#0`, day: 0, periodId: 'b0', roomId: null }));
    const keys = companions(p, 'e:x#0');
    expect(keys).toEqual(['e:x#0', 'e:y#0']);
    const options = relocate(p, keys);
    expect(options.length).toBeGreaterThan(0);
    expect(options.some((o) => o.day === 1)).toBe(false); // Vega no puede el martes, así que la franja tampoco
    expect(options[0]).toMatchObject({ teacherIds: ['Soto', 'Vega'], courseIds: ['c0', 'c1'] });
    expect(relocate({ ...p, timetable: null }, keys)).toEqual([]);
  });
});
