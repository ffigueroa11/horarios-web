import { describe, expect, it } from 'vitest';
import { classPeriods, reference } from './cases.testutil';
import { exampleProject } from './defaults';
import { freeTeachers, type TeacherStatus } from './libres';
import { lessons } from './manual';
import { slotKey, type Project } from './types';

const school = () => reference('generada');
const statusOf = (p: Project, day: number, periodId: string) =>
  new Map(freeTeachers(p, day, periodId)!.teachers.map((x) => [x.teacher.id, x]));
/** Profesor libre en un día en que tiene clases, para probar un cambio a la vez. */
function someFree(p: Project) {
  for (let day = 0; day < p.school.days.length; day++) for (const per of classPeriods(p)) {
    const x = freeTeachers(p, day, per.id)!.teachers.find((t) => t.status === 'libre' && t.hoursToday > 0);
    if (x) return { day, per, id: x.teacher.id, slot: slotKey(day, per.id), info: x };
  }
  throw new Error('La referencia no tiene profesores libres');
}

describe('profesores libres', () => {
  it('en un colegio real, libre significa sin clases y disponible en todos los bloques de la semana', () => {
    const p = school();
    p.teachers.forEach((t, i) => { if (i % 3 === 0) t.unavailable = [...new Set([...t.unavailable, slotKey(i % 5, classPeriods(p)[2].id)])]; });
    const all = lessons(p);
    const seen: Record<TeacherStatus, number> = { libre: 0, 'en-clase': 0, 'no-disponible': 0, restriccion: 0, 'sin-datos': 0 };
    p.school.days.forEach((_, day) => classPeriods(p).forEach((per) => {
      const at = p.school.periods.indexOf(per);
      const r = freeTeachers(p, day, per.id)!;
      expect(r.timetable).toBe('completo');
      expect(r.teachers).toHaveLength(p.teachers.length);
      for (const x of r.teachers) {
        seen[x.status]++;
        // Se comprueba contra las ubicaciones, sin usar los índices del módulo.
        const busy = all.some((l) => l.unit.teacherId === x.teacher.id && l.pl.day === day && l.startIdx <= at && at < l.startIdx + l.dur);
        const off = x.teacher.unavailable.includes(slotKey(day, per.id));
        expect(x.status).toBe(busy ? 'en-clase' : off ? 'no-disponible' : 'libre');
      }
    }));
    expect(seen.libre).toBeGreaterThan(100);
    expect(seen['en-clase']).toBeGreaterThan(400);
    expect(seen['no-disponible']).toBeGreaterThan(5);
  });

  it('informa asignaturas, horas del día y de la semana, y las clases alrededor', () => {
    const p = school();
    const { day, per, id, info } = someFree(p);
    const own = lessons(p).filter((l) => l.unit.teacherId === id);
    expect(info.hoursToday).toBe(own.filter((l) => l.pl.day === day).reduce((n, l) => n + l.dur, 0));
    expect(info.hoursWeek).toBe(own.reduce((n, l) => n + l.dur, 0));
    expect(info.subjects).toEqual([...new Set(own.map((l) => p.subjects.find((s) => s.id === l.unit.subjectId)!.name))].sort((a, b) => a.localeCompare(b, 'es')));
    const at = p.school.periods.indexOf(per);
    expect(info.before || info.after).toBeTruthy();
    if (info.before) expect(info.before.startIdx + info.before.dur).toBeLessThanOrEqual(at);
    if (info.after) expect(info.after.startIdx).toBeGreaterThan(at);
  });

  it('distingue la disponibilidad del profesor de las restricciones del colegio', () => {
    const p = school();
    const { day, per, id, slot, info } = someFree(p);
    const teacher = p.teachers.find((t) => t.id === id)!;
    const status = () => statusOf(p, day, per.id).get(id)!;

    p.rules.teacherMeetingSlots = [slot];
    expect(status()).toMatchObject({ status: 'restriccion', reasons: [expect.stringContaining('consejo')] });
    teacher.unavailable = [slot];
    expect(status().status).toBe('no-disponible');
    teacher.unavailable = [];
    p.rules.teacherMeetingSlots = [];

    p.rules.teacherMaxHoursDaily = info.hoursToday;
    expect(status()).toMatchObject({ status: 'restriccion', reasons: [expect.stringContaining('máximo')] });
    p.rules.teacherMaxHoursDaily = info.hoursToday + 1;
    expect(status().status).toBe('libre');
    p.rules.teacherMaxHoursDaily = null;

    p.school.closed = [slot];
    expect(freeTeachers(p, day, per.id)!.closed).toBe(true);
    expect(status().status).toBe('restriccion');
  });

  it('el máximo de días solo impide los días en que no viene', () => {
    const p = school();
    const week = (id: string) => new Set(lessons(p).filter((l) => l.unit.teacherId === id).map((l) => l.pl.day));
    const t = p.teachers.find((x) => week(x.id).size > 0 && week(x.id).size < p.school.days.length)!;
    const days = week(t.id);
    t.maxDays = days.size;
    t.unavailable = []; // la referencia trae horas no disponibles, que se informan antes que esta regla
    p.school.days.forEach((_, day) => classPeriods(p).forEach((per) => {
      const s = statusOf(p, day, per.id).get(t.id)!.status;
      if (days.has(day)) expect(['libre', 'en-clase']).toContain(s); else expect(s).toBe('restriccion');
    }));
  });

  it('con el horario incompleto, solo deja por confirmar a quien le faltan clases', () => {
    const p = school();
    const { day, per, id } = someFree(p);
    const row = p.assignments.find((a) => a.teacherId === id)!;
    row.blocks = [...row.blocks, 2];
    const r = freeTeachers(p, day, per.id)!;
    expect(r).toMatchObject({ timetable: 'parcial', missingHours: 2 });
    expect(r.teachers.find((x) => x.teacher.id === id)).toMatchObject({ status: 'sin-datos', reasons: [expect.stringContaining('2 horas')] });
    expect(r.teachers.some((x) => x.status === 'libre')).toBe(true);
  });

  it('con el horario desactualizado nadie aparece libre con seguridad, pero se sigue viendo quién está en clases', () => {
    const p = school();
    const { day, per } = someFree(p);
    const before = freeTeachers(p, day, per.id)!;
    p.updatedAt = '2027-01-01T00:00:00.000Z';
    const r = freeTeachers(p, day, per.id)!;
    const n = (x: typeof r, s: TeacherStatus) => x.teachers.filter((t) => t.status === s).length;
    expect(r.timetable).toBe('desactualizado');
    expect(n(r, 'libre')).toBe(0);
    expect(n(r, 'sin-datos')).toBe(n(before, 'libre'));
    expect(n(r, 'en-clase')).toBe(n(before, 'en-clase'));
  });

  it('sin horario no afirma que alguien esté libre; la indisponibilidad sí se conoce', () => {
    const p = exampleProject();
    const per = classPeriods(p)[0];
    p.teachers[0].unavailable = [slotKey(0, per.id)];
    const r = freeTeachers(p, 0, per.id)!;
    expect(r.timetable).toBe('ninguno');
    expect(r.teachers.find((x) => x.teacher.id === p.teachers[0].id)!.status).toBe('no-disponible');
    for (const x of r.teachers) expect(x.status).toBe(x.teacher.unavailable.includes(slotKey(0, per.id)) ? 'no-disponible' : 'sin-datos');
  });

  it('no modifica el proyecto, y un recreo o un día inexistente no se consulta', () => {
    const p = school();
    const before = JSON.stringify(p);
    freeTeachers(p, 0, classPeriods(p)[0].id);
    expect(JSON.stringify(p)).toBe(before);
    expect(freeTeachers(p, 0, p.school.periods.find((x) => x.kind !== 'clase')!.id)).toBeNull();
    expect(freeTeachers(p, 9, classPeriods(p)[0].id)).toBeNull();
  });
});
