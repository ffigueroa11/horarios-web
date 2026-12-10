// Calendario .ics (RFC 5545) del horario de un profesor o de un curso: un evento semanal por clase, dentro del período
// que indica el colegio. Todo se arma en el navegador: no se consulta ningún servicio y la app no propone fechas de
// inicio, término ni feriados, porque no las conoce.
import type { Id, Project, SchoolCalendar } from './types';
import { lessons, type Lesson } from './manual';
import { effectiveDivisions, findEffectiveGroup } from './units';

export const DEFAULT_TIME_ZONE = 'America/Santiago';
/** Un período más largo suele ser un año mal escrito. */
const MAX_DAYS = 730;
const DAY_MS = 86_400_000;

// ---------- Fechas ----------
// Las fechas son textos "2027-03-08" y se operan en UTC: así no dependen de la zona horaria del computador.

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Milisegundos UTC de una fecha "AAAA-MM-DD", o null si no existe (por ejemplo, 30 de febrero). */
export function parseDate(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(ms).toISOString().slice(0, 10) === s ? ms : null;
}
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const WEEKDAYS_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** Día de la semana (0 = domingo) según el nombre del día en la jornada, o null si no se reconoce. */
export function weekdayOf(name: string): number | null {
  const n = name.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  const i = Math.max(WEEKDAYS.indexOf(n), WEEKDAYS_EN.indexOf(n));
  return i >= 0 ? i : null;
}

const minutesOf = (time: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};

// ---------- Zona horaria ----------

/** Función que da la diferencia con UTC, en minutos, en un instante. Lanza RangeError si la zona no existe. */
function offsetIn(timeZone: string): (ms: number) => number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  });
  return (ms) => {
    const v: Record<string, number> = {};
    for (const part of fmt.formatToParts(ms)) if (part.type !== 'literal') v[part.type] = Number(part.value);
    return Math.round((Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - Math.floor(ms / 1000) * 1000) / 60_000);
  };
}

export function isTimeZone(timeZone: string): boolean {
  // Solo nombres como "America/Santiago": algunos navegadores aceptan también "+03:00", que no sirve como TZID.
  if (!/^[A-Za-z][\w+/-]*$/.test(timeZone)) return false;
  try { offsetIn(timeZone); return true; } catch { return false; }
}

/** "20270308T080000" de una hora local expresada como si fuera UTC. */
const stamp = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, '');
const offsetText = (min: number) => `${min < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(min) / 60))}${pad(Math.abs(min) % 60)}`;

/**
 * Definición de la zona horaria con los cambios de hora reales del período, tomados de los datos del navegador. Se
 * escribe cada cambio por separado y no una regla anual: las reglas de Chile han cambiado varias veces.
 */
function timeZoneLines(timeZone: string, from: number, to: number): string[] {
  const offset = offsetIn(timeZone);
  // Desde más de un año antes: debe existir un cambio de hora anterior al primer evento.
  const begin = from - 400 * DAY_MS, end = to + 2 * DAY_MS;
  const changes: { at: number; before: number; after: number }[] = [];
  let before = offset(begin);
  const first = before;
  for (let t = begin + DAY_MS; t <= end; t += DAY_MS) {
    const after = offset(t);
    if (after === before) continue;
    let lo = t - DAY_MS, hi = t; // el cambio está en (lo, hi]: se busca el minuto
    while (hi - lo > 60_000) {
      const mid = lo + Math.floor((hi - lo) / 120_000) * 60_000;
      if (offset(mid) === before) lo = mid; else hi = mid;
    }
    changes.push({ at: hi, before, after });
    before = after;
  }
  const part = (kind: 'STANDARD' | 'DAYLIGHT', start: string, a: number, b: number) =>
    [`BEGIN:${kind}`, `DTSTART:${start}`, `TZOFFSETFROM:${offsetText(a)}`, `TZOFFSETTO:${offsetText(b)}`, `TZNAME:${offsetText(b)}`, `END:${kind}`];
  return [
    'BEGIN:VTIMEZONE', `TZID:${timeZone}`,
    ...part(changes[0] && changes[0].after < first ? 'DAYLIGHT' : 'STANDARD', '19700101T000000', first, first),
    ...changes.flatMap((c) => part(c.after > c.before ? 'DAYLIGHT' : 'STANDARD', stamp(c.at + c.before * 60_000), c.before, c.after)),
    'END:VTIMEZONE',
  ];
}

// ---------- Formato ----------

/** Escapa un texto (RFC 5545, 3.3.11) y quita los caracteres de control, que no son válidos. */
export const escapeText = (s: string) =>
  // oxlint-disable-next-line no-control-regex
  s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');

/** Corta las líneas de más de 75 bytes sin partir un carácter; la continuación empieza con un espacio. */
export function foldLine(line: string): string {
  const size = (c: string) => new TextEncoder().encode(c).length;
  let out = '', used = 0;
  for (const c of line) {
    const n = size(c);
    if (used + n > 75) { out += '\r\n '; used = 1; }
    out += c;
    used += n;
  }
  return out;
}

// ---------- Calendario ----------

export interface CalendarOwner {
  kind: 'curso' | 'profesor';
  id: Id;
  /**
   * Solo cursos: grupo elegido en cada división o franja de electivos (id de la división → id del grupo). Lo que no se
   * elige incluye las clases de todos los grupos.
   */
  groups?: Record<Id, Id>;
}

/** Qué impide crear el calendario, con qué corregir. Vacío si se puede. */
export function calendarProblems(p: Project, cal: SchoolCalendar): string[] {
  const out: string[] = [];
  const start = parseDate(cal.start), end = parseDate(cal.end);
  if (start == null) out.push('Indica la fecha de inicio del período.');
  if (end == null) out.push('Indica la fecha de término del período.');
  if (start != null && end != null) {
    if (end < start) out.push('La fecha de término es anterior a la de inicio.');
    else if (end - start > MAX_DAYS * DAY_MS) out.push('El período dura más de dos años: revisa el año de las fechas.');
  }
  if (!isTimeZone(cal.timeZone)) out.push(`Este navegador no reconoce la zona horaria "${cal.timeZone}": elige otra.`);
  for (const name of p.school.days)
    if (weekdayOf(name) == null) out.push(`No se reconoce "${name}" como día de la semana. En Jornada, elige "Lunes a viernes" o "Lunes a sábado".`);
  const bad = p.school.periods.filter((x) => x.kind === 'clase' && !((minutesOf(x.start) ?? Infinity) < (minutesOf(x.end) ?? -1)));
  if (bad.length > 0) out.push(`Corrige en Jornada las horas de inicio y término de: ${bad.map((x) => x.label || 'bloque sin nombre').join(', ')}.`);
  return out;
}

/** Clases de un profesor o de un curso (con los grupos elegidos), en orden de la semana. */
export function ownerLessons(p: Project, owner: CalendarOwner): Lesson[] {
  const course = owner.kind === 'curso' ? p.courses.find((c) => c.id === owner.id) : undefined;
  const divisionOf = new Map((course ? effectiveDivisions(p, course) : []).flatMap((d) => d.groups.map((g) => [g.id, d.id] as const)));
  const attends = (groupId: Id | null) => {
    const chosen = groupId ? owner.groups?.[divisionOf.get(groupId) ?? ''] : undefined;
    return !chosen || chosen === groupId;
  };
  return lessons(p)
    .filter((l) => (owner.kind === 'profesor' ? l.unit.teacherId === owner.id
      : l.unit.audience.some((a) => a.courseId === owner.id && attends(a.groupId))))
    .sort((a, b) => a.pl.day - b.pl.day || a.startIdx - b.startIdx || a.pl.key.localeCompare(b.pl.key));
}

export interface IcsResult {
  text: string;
  /** Clases semanales incluidas. */
  events: number;
  /** Clases que no caen en ninguna fecha del período (por ejemplo, un período de tres días). */
  skipped: number;
}

/**
 * Crea el calendario. Los datos deben pasar antes por `calendarProblems`. El identificador de cada evento depende solo
 * del horario, de la persona o curso y de la clase: al volver a importar un horario corregido, las aplicaciones
 * actualizan los eventos en vez de duplicarlos.
 */
export function buildIcs(p: Project, owner: CalendarOwner, cal: SchoolCalendar, now: Date = new Date()): IcsResult {
  const problems = calendarProblems(p, cal);
  if (problems.length > 0) throw new Error(problems[0]);
  const start = parseDate(cal.start)!, end = parseDate(cal.end)!;
  const offset = offsetIn(cal.timeZone);
  const toUtc = (local: number) => {
    const guess = local - offset(local) * 60_000;
    return local - offset(guess) * 60_000;
  };
  const excluded = (date: string) => cal.excluded.some((x) => x.from <= date && date <= x.to);
  const course = p.courses.find((c) => c.id === owner.id);
  const name = owner.kind === 'curso' ? course?.name ?? 'Curso' : p.teachers.find((t) => t.id === owner.id)?.name ?? 'Profesor';

  const created = stamp(now.getTime());
  // Debe crecer en cada exportación para que las aplicaciones acepten la nueva versión de un evento.
  const sequence = Math.max(0, Math.floor((now.getTime() - Date.UTC(2026, 0, 1)) / 60_000));
  const body: string[] = [];
  let events = 0, skipped = 0;

  for (const l of ownerLessons(p, owner)) {
    const weekday = weekdayOf(p.school.days[l.pl.day])!;
    const first = start + ((weekday - new Date(start).getUTCDay() + 7) % 7) * DAY_MS;
    const dates: number[] = [];
    for (let t = first; t <= end; t += 7 * DAY_MS) dates.push(t);
    const held = dates.filter((t) => !excluded(isoDate(t)));
    if (held.length === 0) { skipped++; continue; }
    const last = held[held.length - 1];
    const from = minutesOf(p.school.periods[l.startIdx].start)!;
    const to = minutesOf((p.school.periods[l.startIdx + l.dur - 1] ?? p.school.periods[l.startIdx]).end)!;
    const at = (date: number, minutes: number) => date + minutes * 60_000;
    const zoned = (prop: string, date: number, minutes: number) => `${prop};TZID=${cal.timeZone}:${stamp(at(date, minutes))}`;

    const subject = p.subjects.find((s) => s.id === l.unit.subjectId)?.name ?? 'Clase';
    const audience = l.unit.audience.map((a) => {
      const c = p.courses.find((x) => x.id === a.courseId);
      const group = l.unit.kind === 'carga' ? findEffectiveGroup(p, c, a.groupId)?.group.name : undefined;
      return { id: a.courseId, text: `${c?.name ?? 'Curso'}${group ? ` (${group})` : ''}`, group };
    });
    const franja = l.unit.kind === 'electivo' ? p.electives.find((e) => e.id === l.unit.electiveId)?.name || 'Electivo' : undefined;
    const teacher = p.teachers.find((t) => t.id === l.unit.teacherId)?.name;
    const room = p.rooms.find((r) => r.id === l.pl.roomId)?.name;
    const group = audience.find((a) => a.id === owner.id)?.group ?? franja;
    const summary = owner.kind === 'curso' ? `${subject}${group ? ` (${group})` : ''}` : `${subject} · ${audience.map((a) => a.text).join(', ')}`;
    const details = [
      owner.kind === 'curso' ? `Profesor: ${teacher ?? 'sin asignar'}` : franja && `Electivo: ${franja}`,
      `${p.school.name || p.name} ${p.year}`,
    ].filter((x): x is string => !!x);

    body.push(
      'BEGIN:VEVENT',
      `UID:${p.id}-${owner.kind}-${owner.id}-${l.pl.key.replace(/[^\w-]/g, '.')}@horarios-web`,
      `DTSTAMP:${created}Z`,
      `SEQUENCE:${sequence}`,
      zoned('DTSTART', held[0], from),
      zoned('DTEND', held[0], to),
      ...(last > held[0] ? [`RRULE:FREQ=WEEKLY;UNTIL=${stamp(toUtc(at(last, from)))}Z`] : []),
      // Solo las fechas intermedias: la serie ya empieza y termina en un día con clases.
      ...dates.filter((t) => t > held[0] && t < last && excluded(isoDate(t))).map((t) => zoned('EXDATE', t, from)),
      `SUMMARY:${escapeText(summary)}`,
      ...(room ? [`LOCATION:${escapeText(room)}`] : []),
      `DESCRIPTION:${escapeText(details.join('\n'))}`,
      'END:VEVENT',
    );
    events++;
  }

  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Horarios Web//Horario escolar//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`${name} — ${p.school.name || p.name} ${p.year}`)}`, `X-WR-TIMEZONE:${cal.timeZone}`,
    ...timeZoneLines(cal.timeZone, start, end), ...body, 'END:VCALENDAR',
  ];
  return { text: lines.map(foldLine).join('\r\n') + '\r\n', events, skipped };
}
