// Límites propios por profesor y por curso (F8): reemplazan a los generales en todo lo que los usa, también en el motor.
import { describe, expect, it } from 'vitest';
import { BackupError, checkProject, makeBackup, parseBackup } from './backup';
import { classPeriods, reference, teacherNamed } from './cases.testutil';
import { emptyProject, exampleProject } from './defaults';
import { diagnose } from './diagnose';
import { exportFet } from './fetExport';
import { parseFet } from './fetImport';
import { parseActivitiesXml, parseResult } from './fetResult';
import { freeTeachers } from './libres';
import { courseLimits, hasOwnLimit, setOwnLimit, teacherLimits } from './limits';
import { checkMove, lessons, ruleProblem } from './manual';
import { hasEngine, runEngine } from './nodeEngine.testutil';
import { applyChange, describeChange, isApplicable, relaxPlan, variantProject } from './relax';
import { migrateProject, slotKey, type Project } from './types';
import { courseStudentSets, units } from './units';
import { validate } from './validate';
import { fetArgs } from '../engine/args';

const errors = (p: Project) => validate(p).filter((i) => i.level === 'error');
const count = (xml: string, tag: string) => xml.split(`<${tag}>`).length - 1;

/** Un curso con Matemática el lunes (bloques 1 y 3, con ventana) y Lenguaje el martes, cada una con su profesor. */
function small() {
  const p = emptyProject();
  p.rules = { ...p.rules, coursesNoGaps: false, coursesStartFirstBlock: false, spreadSubjectDays: false };
  p.courses = [{ id: 'c', name: '1° A', level: '1°', divisions: [] }, { id: 'c2', name: '1° B', level: '1°', divisions: [] }];
  p.subjects = ['mat', 'len'].map((id) => ({ id, name: id, short: id, color: '#333333', roomId: null }));
  p.teachers = ['ana', 'luis'].map((id) => ({ id, name: id, maxHours: null, maxDays: null, unavailable: [] }));
  p.assignments = [
    { id: 'm', courseId: 'c', groupId: null, subjectId: 'mat', teacherId: 'ana', blocks: [1, 1] },
    { id: 'l', courseId: 'c2', groupId: null, subjectId: 'len', teacherId: 'luis', blocks: [1, 1] },
  ];
  const b = classPeriods(p);
  const at = (key: string, day: number, i: number) => ({ key, day, periodId: b[i].id, roomId: null });
  p.timetable = { generatedAt: '9999', seconds: 0, placements: [at('m#0', 0, 0), at('m#1', 1, 2), at('l#0', 0, 0), at('l#1', 1, 2)] };
  return { p, b };
}

describe('límites propios: valor vigente', () => {
  it('lo propio reemplaza a lo general; null es "sin límite" y la ausencia, el general', () => {
    const p = exampleProject();
    const [t, c] = [p.teachers[0], p.courses[0]];
    p.rules.teacherMaxGapsPerDay = 2;
    expect(teacherLimits(p, t)).toEqual({ gapsPerDay: 2, gapsPerWeek: null, hoursDaily: null });
    t.limits = { gapsPerDay: null, hoursDaily: 5 };
    expect(teacherLimits(p, t)).toEqual({ gapsPerDay: null, gapsPerWeek: null, hoursDaily: 5 });
    c.limits = { noGaps: false };
    expect(courseLimits(p, c)).toEqual({ noGaps: false, startFirstBlock: p.rules.coursesStartFirstBlock, hoursDaily: null });
    expect(courseLimits(p, p.courses[1]).noGaps).toBe(p.rules.coursesNoGaps);
  });

  it('al quitar el último límite propio desaparece el campo', () => {
    const t = exampleProject().teachers[0];
    setOwnLimit(t, 'gapsPerDay', null);
    expect(hasOwnLimit(t)).toBe(true);
    expect(hasOwnLimit(t, 'hoursDaily')).toBe(false);
    setOwnLimit(t, 'gapsPerDay', undefined);
    expect('limits' in t).toBe(false);
    const p = exampleProject();
    p.courses[0].limits = {};
    expect('limits' in migrateProject(p).courses[0]).toBe(false);
  });
});

describe('límites propios: respaldo', () => {
  it('se conservan, incluido "sin límite"; un respaldo anterior no los trae', () => {
    const p = exampleProject();
    p.teachers[0].limits = { gapsPerDay: null, gapsPerWeek: 3 };
    p.courses[0].limits = { noGaps: false, hoursDaily: 6 };
    const [q] = parseBackup(makeBackup([p]));
    expect(q.teachers[0].limits).toEqual({ gapsPerDay: null, gapsPerWeek: 3 });
    expect(q.courses[0].limits).toEqual({ noGaps: false, hoursDaily: 6 });
    expect(q.teachers[1].limits).toBeUndefined();
  });

  it('rechaza valores que el motor no entendería', () => {
    for (const limits of [{ gapsPerDay: -1 }, { hoursDaily: 0 }, { gapsPerWeek: 1.5 }, { hoursDaily: '4' }, 'x']) {
      const p = JSON.parse(JSON.stringify(exampleProject()));
      p.teachers[0].limits = limits;
      expect(() => checkProject(p)).toThrow(BackupError);
    }
    const p = JSON.parse(JSON.stringify(exampleProject()));
    p.courses[0].limits = { noGaps: 'sí' };
    expect(() => checkProject(p)).toThrow('las reglas propias de un curso no son válidas');
  });
});

describe('límites propios: .fet', () => {
  it('sin excepciones se exporta la regla general; con una, cada profesor o curso lleva la suya', () => {
    const p = exampleProject();
    p.rules.teacherMaxGapsPerDay = 2;
    expect(count(exportFet(p).xml, 'ConstraintTeachersMaxGapsPerDay')).toBe(1);
    p.teachers[0].limits = { gapsPerDay: null };
    p.courses[0].limits = { noGaps: false };
    const { xml } = exportFet(p);
    expect(count(xml, 'ConstraintTeachersMaxGapsPerDay')).toBe(0);
    expect(count(xml, 'ConstraintTeacherMaxGapsPerDay')).toBe(p.teachers.length - 1);
    expect(count(xml, 'ConstraintStudentsMaxGapsPerWeek')).toBe(0);
    expect(count(xml, 'ConstraintStudentsSetMaxGapsPerWeek')).toBe(p.courses.length - 1);
    // Las reglas sin excepciones siguen siendo generales.
    expect(count(xml, 'ConstraintStudentsEarlyMaxBeginningsAtSecondHour')).toBe(1);
  });

  it('ida y vuelta: exportar e importar conserva lo vigente para cada uno', () => {
    const p = exampleProject();
    Object.assign(p.rules, { teacherMaxGapsPerDay: 2, teacherMaxHoursDaily: null, courseMaxHoursDaily: 9 });
    p.teachers[0].limits = { gapsPerDay: null, hoursDaily: 6 };
    p.teachers[1].limits = { gapsPerDay: 4, gapsPerWeek: 5 };
    p.courses[0].limits = { noGaps: false, hoursDaily: 8 };
    p.courses[1].limits = { startFirstBlock: false, hoursDaily: null };
    const { project: q, report } = parseFet(exportFet(p).xml, 'x.fet');
    expect(q.teachers.map((t) => teacherLimits(q, t))).toEqual(p.teachers.map((t) => teacherLimits(p, t)));
    expect(q.courses.map((c) => courseLimits(q, c))).toEqual(p.courses.map((c) => courseLimits(p, c)));
    // Lo que comparte la mayoría vuelve a ser la regla general, no una copia en cada profesor.
    expect(q.rules.teacherMaxGapsPerDay).toBe(2);
    expect(q.teachers.filter((t) => hasOwnLimit(t))).toHaveLength(2);
    expect(report.lost.join(' ')).not.toMatch(/Ventanas|Horas diarias|Horas libres|primer bloque/);
    expect(report.kept.join(' ')).toContain('2 profesores con límites propios');
  });

  it('con una restricción general y una individual vale la más estricta, como en FET', () => {
    const p = exampleProject();
    p.rules.teacherMaxGapsPerDay = 2;
    const [a, b] = p.teachers;
    const own = (name: string, n: number) => `<ConstraintTeacherMaxGapsPerDay><Weight_Percentage>100</Weight_Percentage><Teacher_Name>${name}</Teacher_Name><Max_Gaps>${n}</Max_Gaps><Active>true</Active></ConstraintTeacherMaxGapsPerDay>`;
    const { project: q } = parseFet(exportFet(p).xml.replace('</Time_Constraints_List>', `${own(a.name, 1)}${own(b.name, 5)}</Time_Constraints_List>`));
    expect(teacherNamed(q, a.name).limits).toEqual({ gapsPerDay: 1 });
    expect(teacherNamed(q, b.name).limits).toBeUndefined();
  });

  it('informa lo que no puede traspasar: peso menor a 100 %, o un grupo en vez de un curso', () => {
    const p = exampleProject();
    const set = (who: string, w: number) => `<ConstraintStudentsSetMaxHoursDaily><Weight_Percentage>${w}</Weight_Percentage><Maximum_Hours_Daily>6</Maximum_Hours_Daily><Students>${who}</Students><Active>true</Active></ConstraintStudentsSetMaxHoursDaily>`;
    const { project: q, report } = parseFet(exportFet(p).xml.replace('</Time_Constraints_List>', `${set(p.courses[0].name, 95)}${set('Un grupo', 100)}</Time_Constraints_List>`));
    expect(q.courses.some((c) => hasOwnLimit(c))).toBe(false);
    expect(report.lost.filter((x) => x.startsWith('Horas diarias de un curso'))).toHaveLength(2);
  });
});

describe('límites propios: revisión previa', () => {
  it('la carga que no cabe se detecta con el límite de cada uno', () => {
    const p = exampleProject();
    const t = p.teachers[0];
    t.limits = { hoursDaily: 2 };
    expect(errors(p).some((i) => i.step === 'profesores' && i.message.includes(t.name) && i.message.includes('máximo de 2 horas diarias'))).toBe(true);
    delete t.limits;
    const c = p.courses[0];
    c.limits = { hoursDaily: 3 };
    expect(errors(p).filter((i) => i.message.startsWith(`${c.name} tiene`) && i.step === 'cursos').length).toBeGreaterThan(0);
  });

  it('una excepción más amplia quita el error del límite general solo para ese profesor', () => {
    const { p } = small();
    p.assignments[0].blocks = p.assignments[1].blocks = [2];
    p.timetable = null;
    p.rules.teacherMaxHoursDaily = 1;
    expect(errors(p).some((i) => /máximo diario de los profesores es 1/.test(i.message))).toBe(true);
    p.teachers[0].limits = { hoursDaily: null };
    expect(errors(p).some((i) => /máximo diario de los profesores es 1/.test(i.message))).toBe(true); // falta luis
    p.teachers[1].limits = { hoursDaily: 2 };
    expect(errors(p)).toEqual([]);
    p.teachers[1].limits = { hoursDaily: 1 };
    expect(errors(p).map((i) => i.message)).toContain('luis tiene clases de 2 horas seguidas, pero su máximo diario es 1.');
  });
});

describe('límites propios: ajuste manual y profesores libres', () => {
  it('ventanas: rechaza solo al profesor con el límite propio', () => {
    const { p, b } = small();
    p.teachers[0].limits = { gapsPerDay: 0 };
    const r = checkMove(p, ['m#1'], 0, b[2].id);
    expect(r).toEqual({ ok: false, reason: 'ana quedaría con 1 ventanas el lunes (máximo 0).' });
    expect(checkMove(p, ['l#1'], 0, b[2].id).ok).toBe(true);
  });

  it('ventanas por semana y horas diarias: la excepción más amplia permite lo que el general rechaza', () => {
    const { p, b } = small();
    p.rules.teacherMaxGapsPerWeek = 0;
    p.rules.teacherMaxHoursDaily = 1;
    expect(checkMove(p, ['m#1'], 0, b[2].id).ok).toBe(false);
    p.teachers[0].limits = { gapsPerWeek: null, hoursDaily: 2 };
    expect(checkMove(p, ['m#1'], 0, b[2].id).ok).toBe(true);
    expect(checkMove(p, ['l#1'], 0, b[2].id).ok).toBe(false);
  });

  it('cursos: horas libres, primer bloque y horas diarias propias', () => {
    const { p, b } = small();
    const reason = (key: string) => { const r = checkMove(p, [key], 0, b[2].id); return r.ok ? null : r.reason; };
    p.courses[0].limits = { noGaps: true };
    expect(reason('m#1')).toContain('sin horas libres entre clases');
    expect(reason('l#1')).toBeNull();
    p.courses[0].limits = { hoursDaily: 1 };
    expect(reason('m#1')).toBe('Los alumnos quedarían con más de 1 horas ese día.');
    p.courses[0].limits = { startFirstBlock: true };
    const all = lessons(p), moved = all.filter((l) => l.pl.key === 'm#0');
    const after = all.map((l) => (l === moved[0] ? { ...l, pl: { ...l.pl, periodId: b[1].id }, startIdx: p.school.periods.indexOf(b[1]) } : l));
    expect(ruleProblem(p, all, after, [moved[0].unit])).toContain('empiezan en el primer bloque');
    p.rules.coursesStartFirstBlock = true;
    p.courses[0].limits = { startFirstBlock: false };
    expect(ruleProblem(p, all, after, [moved[0].unit])).toBeNull();
  });

  it('un profesor que completó sus horas propias no aparece como libre', () => {
    const { p, b } = small();
    p.teachers[0].limits = { hoursDaily: 1 };
    const state = (id: string) => freeTeachers(p, 0, b[3].id).teachers.find((x) => x.teacher.id === id)!.status;
    expect([state('ana'), state('luis')]).toEqual(['restriccion', 'libre']);
  });
});

describe('límites propios: diagnóstico y alternativas', () => {
  const outcome = { kind: 'timeout', activity: null, placedMax: null } as const;

  it('el límite que demuestra la falta de espacio es el propio, y la alternativa solo lo cambia a él', () => {
    const p = exampleProject();
    const t = p.teachers[0];
    t.limits = { hoursDaily: 2 };
    const f = diagnose(p).findings.find((x) => x.certainty === 'demostrado' && x.entities.teachers.includes(t.id))!;
    const change = f.changes.find((c) => c.kind === 'teacher-own-limit')!;
    expect(change).toMatchObject({ teacherId: t.id, limit: 'hoursDaily', value: 3 });
    expect(f.changes.some((c) => c.kind === 'teacher-max-hours-daily')).toBe(false);
    expect(describeChange(p, change).title).toBe(`Subir el máximo de horas diarias de ${t.name} a 3`);
    const v = variantProject(p, change);
    expect(v.teachers[0].limits).toEqual({ hoursDaily: 3 });
    expect(v.rules).toEqual(p.rules);
    expect(p.teachers[0].limits).toEqual({ hoursDaily: 2 });
  });

  it('los límites propios más exigentes son hipótesis y se pueden probar; los más amplios no se mencionan', () => {
    const p = exampleProject();
    p.rules.teacherMaxGapsPerDay = 2;
    p.rules.coursesNoGaps = false;
    const [strict, wide] = p.teachers;
    strict.limits = { gapsPerDay: 0 };
    wide.limits = { gapsPerDay: 4 };
    p.courses[0].limits = { noGaps: true };
    const own = diagnose(p, { outcome }).findings.filter((f) => f.kind === 'limites-propios');
    expect(own.map((f) => f.id).sort()).toEqual([`limites-propios:${strict.id}`, `limites-propios:${p.courses[0].id}`].sort());
    expect(own.every((f) => f.certainty === 'hipotesis')).toBe(true);
    expect(diagnose(p).findings.some((f) => f.kind === 'limites-propios')).toBe(false); // solo tras una falla
    const plan = relaxPlan(p, diagnose(p, { outcome }), 50);
    const rule = plan.find((c) => c.kind === 'course-own-rule-off')!;
    expect(plan.some((c) => c.kind === 'teacher-own-limit')).toBe(true);
    applyChange(p, rule);
    expect(p.courses[0].limits).toEqual({ noGaps: false });
    expect(isApplicable(p, rule)).toBe(false);
  });

  it('las clases sin profesor de varios cursos pueden ir a la misma hora: no se suman como imposibilidad', () => {
    const p = exampleProject();
    const w = p.rules.subjectWindows[0];
    w.strength = 'obligatoria';
    w.periodIds = w.periodIds.slice(0, 2);
    p.subjects.find((s) => s.id === w.subjectId)!.roomId = null;
    const mine = p.assignments.filter((a) => a.subjectId === w.subjectId);
    for (const a of mine) a.teacherId = null;
    expect(mine.reduce((n, a) => n + a.blocks.reduce((x, y) => x + y, 0), 0)).toBeGreaterThan(10); // no cabrían una tras otra
    expect(diagnose(p).findings.filter((f) => f.certainty === 'demostrado')).toEqual([]);
  });

  it('no demuestra nada en un colegio real con límites propios que su horario ya cumple', () => {
    const p = reference('generada');
    for (const t of p.teachers) {
      const perDay = p.school.days.map((_, d) => lessons(p).filter((l) => l.unit.teacherId === t.id && l.pl.day === d).reduce((n, l) => n + l.dur, 0));
      t.limits = { hoursDaily: Math.max(1, ...perDay) };
    }
    expect(diagnose(p).findings.filter((f) => f.certainty === 'demostrado')).toEqual([]);
    expect(errors(p)).toEqual([]);
  });
});

describe.runIf(hasEngine)('límites propios con el motor', () => {
  async function generate(p: Project, seed: number) {
    const ex = exportFet(p);
    const out = await runEngine(ex.xml, fetArgs(60, seed));
    const outcome = parseResult(out.result, ex, out.lines, out.errors, out.difficult);
    expect(outcome, JSON.stringify(outcome)).toEqual({ kind: 'ok' });
    return parseActivitiesXml(out.activities, ex);
  }
  /** Ventanas y horas de cada día, para un profesor o para cada combinación de alumnos de un curso. */
  function week(p: Project, placed: Awaited<ReturnType<typeof generate>>) {
    const q: Project = { ...p, timetable: { generatedAt: '', seconds: 0, placements: placed } };
    const all = lessons(q);
    const days = (applies: (l: (typeof all)[number]) => boolean, blocked: Set<string>) => p.school.days.map((_, d) => {
      const open = p.school.periods.map((x, i) => ({ x, i })).filter(({ x }) => x.kind === 'clase' && !p.school.closed.includes(slotKey(d, x.id)) && !blocked.has(slotKey(d, x.id))).map(({ i }) => i);
      const busy = new Set(all.filter((l) => l.pl.day === d && applies(l)).flatMap((l) => Array.from({ length: l.dur }, (_, k) => l.startIdx + k)));
      const used = open.filter((i) => busy.has(i));
      return { hours: busy.size, gaps: used.length ? open.filter((i) => i > used[0] && i < used[used.length - 1] && !busy.has(i)).length : 0, late: used.length > 0 && used[0] !== open[0] };
    });
    return {
      teacher: (id: string) => days((l) => l.unit.teacherId === id, new Set([...p.teachers.find((t) => t.id === id)!.unavailable, ...p.rules.teacherMeetingSlots])),
      course: (id: string) => courseStudentSets(p, p.courses.find((c) => c.id === id)!).flatMap((combo) => {
        const ids = new Set(combo.map((g) => g.id));
        return days((l) => l.unit.audience.some((a) => a.courseId === id && (!a.groupId || ids.has(a.groupId))), new Set());
      }),
    };
  }
  function checkAll(p: Project, placed: Awaited<ReturnType<typeof generate>>) {
    const w = week(p, placed);
    for (const t of p.teachers) {
      const l = teacherLimits(p, t), d = w.teacher(t.id);
      expect(Math.max(...d.map((x) => x.hours)), `${t.name}: horas`).toBeLessThanOrEqual(l.hoursDaily ?? Infinity);
      expect(Math.max(...d.map((x) => x.gaps)), `${t.name}: ventanas por día`).toBeLessThanOrEqual(l.gapsPerDay ?? Infinity);
      expect(d.reduce((n, x) => n + x.gaps, 0), `${t.name}: ventanas por semana`).toBeLessThanOrEqual(l.gapsPerWeek ?? Infinity);
    }
    for (const c of p.courses) {
      const l = courseLimits(p, c), d = w.course(c.id);
      expect(Math.max(...d.map((x) => x.hours)), `${c.name}: horas`).toBeLessThanOrEqual(l.hoursDaily ?? Infinity);
      if (l.noGaps) expect(d.every((x) => x.gaps === 0), `${c.name}: horas libres`).toBe(true);
      if (l.startFirstBlock) expect(d.every((x) => !x.late), `${c.name}: primer bloque`).toBe(true);
    }
    return w;
  }

  it('cada restricción individual se cumple, y sin ella el mismo profesor o curso la incumplía', async () => {
    const p = exampleProject();
    Object.assign(p.rules, { teacherMaxGapsPerDay: null, teacherMaxGapsPerWeek: null, teacherMaxHoursDaily: null, coursesNoGaps: false, coursesStartFirstBlock: false, courseMaxHoursDaily: null });
    const before = checkAll(p, await generate(p, 7));
    const sum = (d: { gaps: number }[]) => d.reduce((n, x) => n + x.gaps, 0);
    const load = (id: string) => units(p).filter((u) => u.teacherId === id).flatMap((u) => u.blocks).reduce((a, b) => a + b, 0);
    // Se eligen los que incumplen, para que la prueba falle si el motor ignorara la restricción.
    const byGaps = p.teachers.filter((t) => load(t.id) <= 20).sort((a, b) => sum(before.teacher(b.id)) - sum(before.teacher(a.id)));
    const [week1, day0] = byGaps;
    expect(sum(before.teacher(week1.id))).toBeGreaterThan(1);
    expect(Math.max(...before.teacher(day0.id).map((x) => x.gaps))).toBeGreaterThan(0);
    const most = (id: string) => Math.max(...before.teacher(id).map((x) => x.hours));
    const daily = byGaps.slice(2).sort((a, b) => most(b.id) - most(a.id))[0];
    const gapCourse = p.courses.find((c) => before.course(c.id).some((x) => x.gaps > 0))!;
    expect({ daily: most(daily.id) > 2, gapCourse: !!gapCourse }).toEqual({ daily: true, gapCourse: true });
    week1.limits = { gapsPerWeek: 1 };
    day0.limits = { gapsPerDay: 0 };
    daily.limits = { hoursDaily: most(daily.id) - 1 };
    gapCourse.limits = { noGaps: true };
    expect(errors(p)).toEqual([]);
    checkAll(p, await generate(p, 7));
  }, 180_000);

  it('empezar en el primer bloque solo en un curso, y solo en el otro', async () => {
    // Pocas horas para la semana: sin la regla, el motor deja días que empiezan tarde.
    const { p } = small();
    p.timetable = null;
    for (const a of p.assignments) a.blocks = [1, 1, 1, 1, 1];
    const late = async () => { const w = checkAll(p, await generate(p, 5)); return p.courses.map((c) => w.course(c.id).some((x) => x.late)); };
    expect(await late()).toEqual([true, true]);
    p.courses[0].limits = { startFirstBlock: true };
    expect(await late()).toEqual([false, true]);
    p.rules.coursesStartFirstBlock = true;
    p.courses[0].limits = { startFirstBlock: false };
    expect(await late()).toEqual([true, false]);
  }, 60_000);

  it('una excepción más amplia sirve de verdad: el general solo sería imposible', async () => {
    const p = exampleProject();
    const loads = p.teachers.map((t) => ({ t, h: units(p).filter((u) => u.teacherId === t.id).flatMap((u) => u.blocks).reduce((a, b) => a + b, 0) }));
    const busy = loads.reduce((a, b) => (b.h > a.h ? b : a)).t;
    p.rules.teacherMaxHoursDaily = 4;
    p.rules.courseMaxHoursDaily = 7;
    expect(errors(p).length).toBeGreaterThan(0);
    for (const { t, h } of loads) if (h > 12 || t.unavailable.length || t.maxDays) t.limits = { hoursDaily: null };
    for (const c of p.courses) if (errors(p).some((i) => i.message.startsWith(c.name))) c.limits = { hoursDaily: null };
    expect(busy.limits).toEqual({ hoursDaily: null });
    expect(p.teachers.some((t) => !t.limits)).toBe(true);
    expect(errors(p)).toEqual([]);
    const w = checkAll(p, await generate(p, 11));
    expect(Math.max(...w.teacher(busy.id).map((x) => x.hours))).toBeGreaterThan(4);
  }, 180_000);
});
