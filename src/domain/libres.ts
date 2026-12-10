// "¿Quién está libre?": situación de cada profesor en un día y bloque, para el uso diario (reemplazos, reuniones).
// Solo consulta el horario guardado: no llama al motor ni cambia el proyecto. Que un profesor esté libre no dice nada
// sobre si puede o debe hacer un reemplazo: eso lo decide el colegio, y la pantalla lo advierte.
import type { Id, Project, Teacher } from './types';
import { isStale, slotKey } from './types';
import { lessons, unplaced, type Lesson } from './manual';
import { describeUnit } from './fetResult';
import { teacherLimits } from './limits';
import { teacherLoad } from './validate';
import { units } from './units';

/**
 * - `libre`: sin clases a esa hora, disponible y sin reglas del colegio que lo impidan, según un horario completo.
 * - `en-clase`: el horario le asigna una clase a esa hora.
 * - `no-disponible`: marcó que no puede a esa hora.
 * - `restriccion`: una regla del colegio lo impide (tramo sin clases, consejo, máximo de días o de horas diarias).
 * - `sin-datos`: no aparece con clases, pero el horario no permite asegurarlo (no existe, le faltan bloques o quedó
 *   desactualizado).
 */
export type TeacherStatus = 'libre' | 'en-clase' | 'no-disponible' | 'restriccion' | 'sin-datos';

export interface TeacherInfo {
  teacher: Teacher;
  status: TeacherStatus;
  /** Por qué está en ese estado, en una o más frases. Vacío si está libre. */
  reasons: string[];
  /** Asignaturas que dicta según la carga y los electivos, sin repetir. */
  subjects: string[];
  /** Horas de clase ese día, según el horario. */
  hoursToday: number;
  /** Horas semanales asignadas en la carga y los electivos. */
  hoursWeek: number;
  /** Sus clases inmediatamente antes y después, ese día. */
  before: Lesson | null;
  after: Lesson | null;
}

export interface FreeTeachers {
  /** Sin horario, con bloques por ubicar, con datos cambiados después de generar, o utilizable sin reparos. */
  timetable: 'ninguno' | 'parcial' | 'desactualizado' | 'completo';
  /** Horas de la carga (de cualquier profesor, o sin profesor) que no están en el horario. */
  missingHours: number;
  /** El bloque está marcado como sin clases ese día. */
  closed: boolean;
  teachers: TeacherInfo[];
}

const hoursText = (n: number) => `${n} hora${n === 1 ? '' : 's'}`;

/** Situación de todos los profesores en un día y bloque. `null` si ese día o bloque de clase no existe. */
export function freeTeachers(p: Project, day: number, periodId: Id): FreeTeachers | null {
  const at = p.school.periods.findIndex((x) => x.id === periodId);
  if (at < 0 || p.school.periods[at].kind !== 'clase' || !(day >= 0 && day < p.school.days.length)) return null;

  const slot = slotKey(day, periodId);
  const closed = p.school.closed.includes(slot);
  const all = lessons(p);
  const list = units(p);
  const missing = new Map<Id | null, number>();
  for (const { unit, dur } of unplaced(p, all)) missing.set(unit.teacherId, (missing.get(unit.teacherId) ?? 0) + dur);
  const missingHours = [...missing.values()].reduce((a, b) => a + b, 0);
  const stale = isStale(p);

  const mine = new Map<Id, Lesson[]>();
  for (const l of all) if (l.unit.teacherId) mine.set(l.unit.teacherId, [...(mine.get(l.unit.teacherId) ?? []), l]);

  const teachers = p.teachers.map((t): TeacherInfo => {
    const own = mine.get(t.id) ?? [];
    const today = own.filter((l) => l.pl.day === day).sort((a, b) => a.startIdx - b.startIdx);
    const now = today.filter((l) => l.startIdx <= at && at < l.startIdx + l.dur);
    const hoursToday = today.reduce((n, l) => n + l.dur, 0);
    const info = (status: TeacherStatus, reasons: string[]): TeacherInfo => ({
      teacher: t, status, reasons, hoursToday,
      subjects: [...new Set(list.filter((u) => u.teacherId === t.id).map((u) => p.subjects.find((s) => s.id === u.subjectId)?.name ?? 'Asignatura'))]
        .sort((a, b) => a.localeCompare(b, 'es')),
      hoursWeek: teacherLoad(p, t.id, list),
      before: today.filter((l) => l.startIdx + l.dur <= at).at(-1) ?? null,
      after: today.find((l) => l.startIdx > at) ?? null,
    });

    // Una clase en el horario manda sobre todo lo demás: aunque contradiga la disponibilidad, a esa hora está ocupado.
    if (now.length > 0) return info('en-clase', now.map((l) => {
      const room = p.rooms.find((r) => r.id === l.pl.roomId)?.name;
      return `${describeUnit(p, { ...l.unit, teacherId: null })}${room ? ` · ${room}` : ''}`;
    }));
    if (t.unavailable.includes(slot)) return info('no-disponible', ['Marcado como no disponible a esa hora.']);

    const rules: string[] = [];
    if (closed) rules.push('El colegio no tiene clases a esa hora.');
    if (p.rules.teacherMeetingSlots.includes(slot)) rules.push('Hora reservada para el consejo de profesores.');
    const days = new Set(own.map((l) => l.pl.day));
    if (t.maxDays != null && !days.has(day) && days.size >= t.maxDays)
      rules.push(`Viene como máximo ${t.maxDays} día${t.maxDays === 1 ? '' : 's'} a la semana y ese día no tiene clases.`);
    const maxDaily = teacherLimits(p, t).hoursDaily;
    if (maxDaily != null && hoursToday >= maxDaily) rules.push(`Ese día ya tiene ${hoursText(hoursToday)} de clases (máximo ${maxDaily}).`);
    if (rules.length > 0) return info('restriccion', rules);

    const doubts: string[] = [];
    if (!p.timetable) doubts.push('Todavía no hay un horario generado.');
    else {
      const pending = missing.get(t.id) ?? 0;
      if (pending > 0) doubts.push(`${hoursText(pending)} de su carga no ${pending === 1 ? 'está' : 'están'} en el horario: podría${pending === 1 ? '' : 'n'} ir a esta hora.`);
      if (stale) doubts.push('Los datos cambiaron después de generar el horario.');
    }
    return doubts.length > 0 ? info('sin-datos', doubts) : info('libre', []);
  });

  // Primero quienes ya tienen clases ese día (es más probable que estén en el colegio) y luego por nombre.
  teachers.sort((a, b) => Number(b.hoursToday > 0) - Number(a.hoursToday > 0) || a.teacher.name.localeCompare(b.teacher.name, 'es'));
  return {
    timetable: !p.timetable ? 'ninguno' : missingHours > 0 ? 'parcial' : stale ? 'desactualizado' : 'completo',
    missingHours, closed, teachers,
  };
}
