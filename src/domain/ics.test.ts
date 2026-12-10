import { describe, expect, it } from 'vitest';
import { checkProject, makeBackup, parseBackup } from './backup';
import { reference } from './cases.testutil';
import { emptyProject } from './defaults';
import { buildIcs, calendarProblems, escapeText, foldLine, ownerLessons, parseDate, weekdayOf } from './ics';
import type { Project, SchoolCalendar } from './types';

const cal = (patch: Partial<SchoolCalendar> = {}): SchoolCalendar =>
  ({ start: '2027-03-01', end: '2027-12-03', timeZone: 'America/Santiago', excluded: [], ...patch });

/** Un curso dividido en dos grupos, con una clase común el lunes, inglés por grupo el martes y un electivo el viernes. */
function small(): Project {
  const p = emptyProject('Prueba');
  p.id = 'proyecto'; p.year = 2027; p.school.name = 'Liceo';
  const [b1, b2] = p.school.periods;
  p.courses = [{ id: 'c1', name: '1° A', level: '1°', divisions: [{ id: 'div', name: 'Inglés', parallel: true, groups: [{ id: 'g1', name: 'Básico' }, { id: 'g2', name: 'Avanzado' }] }] }];
  p.subjects = [['mat', 'Matemática'], ['ing', 'Inglés'], ['art', 'Artes; taller, 1']].map(([id, name]) => ({ id, name, short: '', color: '#4f7cac', roomId: null }));
  p.teachers = [['t1', 'Ana Soto'], ['t2', 'Luis Vega']].map(([id, name]) => ({ id, name, maxHours: null, maxDays: null, unavailable: [] }));
  p.rooms = [{ id: 'r1', name: 'Sala, 2' }];
  p.assignments = [
    { id: 'a1', courseId: 'c1', groupId: null, subjectId: 'mat', teacherId: 't1', blocks: [2] },
    { id: 'a2', courseId: 'c1', groupId: 'g1', subjectId: 'ing', teacherId: 't1', blocks: [1] },
    { id: 'a3', courseId: 'c1', groupId: 'g2', subjectId: 'ing', teacherId: 't2', blocks: [1] },
  ];
  p.electives = [{ id: 'e1', name: 'Electivo', courseIds: ['c1'], blocks: [1], options: [{ id: 'o1', subjectId: 'art', teacherId: 't2' }, { id: 'o2', subjectId: 'mat', teacherId: 't1' }] }];
  p.timetable = { generatedAt: '9999', seconds: 1, placements: [
    { key: 'a1#0', day: 0, periodId: b1.id, roomId: 'r1' },
    { key: 'a2#0', day: 1, periodId: b2.id, roomId: null }, { key: 'a3#0', day: 1, periodId: b2.id, roomId: null },
    { key: 'e1:o1#0', day: 4, periodId: b1.id, roomId: null }, { key: 'e1:o2#0', day: 4, periodId: b1.id, roomId: null },
  ] };
  return p;
}

// ---------- Lector independiente ----------
// Expande las repeticiones con las definiciones de zona horaria del propio archivo, como haría una aplicación que no
// conoce "America/Santiago".
interface Event { uid: string; summary: string; location?: string; description: string; starts: string[]; utc: number[]; end: string; raw: Record<string, string> }
const local = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13), +s.slice(13, 15));
const text = (ms: number) => new Date(ms).toISOString().slice(0, 16);

function parse(ics: string): { events: Event[]; lines: string[] } {
  expect(ics.endsWith('\r\n')).toBe(true);
  const physical = ics.slice(0, -2).split('\r\n');
  for (const l of physical) {
    expect(l).not.toMatch(/[\r\n]/);
    expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  }
  const lines = ics.replace(/\r\n /g, '').trimEnd().split('\r\n');
  const zone: { at: number; offset: number }[] = [];
  const events: Event[] = [];
  let part: Record<string, string> = {}, exdates: string[] = [];
  const minutes = (s: string) => (s[0] === '-' ? -1 : 1) * (+s.slice(1, 3) * 60 + +s.slice(3, 5));
  for (const line of lines) {
    const i = line.indexOf(':');
    const name = line.slice(0, i).split(';')[0], value = line.slice(i + 1);
    if (name === 'BEGIN') { part = {}; exdates = []; }
    else if (name === 'EXDATE') exdates.push(value);
    else if (name !== 'END') part[name] = value;
    else if (value === 'STANDARD' || value === 'DAYLIGHT')
      zone.push({ at: local(part.DTSTART), offset: minutes(part.TZOFFSETTO) });
    else if (value === 'VEVENT') {
      const first = local(part.DTSTART);
      const toUtc = (ms: number) => ms - zone.filter((z) => z.at <= ms).at(-1)!.offset * 60_000;
      const until = /UNTIL=(\w+)/.exec(part.RRULE ?? '')?.[1];
      const starts: number[] = [];
      for (let t = first; t === first || (until && toUtc(t) <= local(until)); t += 7 * 86_400_000) if (!exdates.map(local).includes(t)) starts.push(t);
      events.push({ uid: part.UID, summary: part.SUMMARY, location: part.LOCATION, description: part.DESCRIPTION, starts: starts.map(text), utc: starts.map(toUtc), end: part.DTEND, raw: part });
    }
  }
  return { events, lines };
}
const build = (p: Project, owner: Parameters<typeof buildIcs>[1], c = cal(), now?: Date) => parse(buildIcs(p, owner, c, now).text);
const ana = { kind: 'profesor', id: 't1' } as const, curso = { kind: 'curso', id: 'c1' } as const;

describe('calendario .ics', () => {
  it('un profesor: solo sus clases, con curso, grupo, sala y horas reales', () => {
    const { events, lines } = build(small(), ana);
    expect(events.map((e) => e.summary)).toEqual(['Matemática · 1° A', 'Inglés · 1° A (Básico)', 'Matemática · 1° A']);
    expect(events[0].starts[0]).toBe('2027-03-01T08:00');
    expect(events[0].end).toBe('20270301T093000'); // dos bloques seguidos
    expect(events[0].location).toBe('Sala\\, 2');
    expect(events[1].starts[0]).toBe('2027-03-02T08:45');
    expect(lines.slice(0, 3)).toEqual(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Horarios Web//Horario escolar//ES']);
    expect(lines.at(-1)).toBe('END:VCALENDAR');
  });

  it('un curso: todas las clases, o solo las de los grupos elegidos', () => {
    const p = small();
    expect(build(p, curso).events.map((e) => e.summary)).toEqual([
      'Matemática', 'Inglés (Básico)', 'Inglés (Avanzado)', 'Artes\\; taller\\, 1 (Electivo)', 'Matemática (Electivo)']);
    expect(build(p, { ...curso, groups: { div: 'g2', e1: 'e1:o1' } }).events.map((e) => e.summary))
      .toEqual(['Matemática', 'Inglés (Avanzado)', 'Artes\\; taller\\, 1 (Electivo)']);
    expect(build(p, curso).events[0].description).toBe('Profesor: Ana Soto\\nLiceo 2027');
  });

  it('se repite cada semana, desde el primer día que corresponde hasta el último incluido', () => {
    // Miércoles 10 a lunes 22: la clase del lunes cae el 15 y el 22.
    const { events } = build(small(), ana, cal({ start: '2027-03-10', end: '2027-03-22' }));
    expect(events[0].starts).toEqual(['2027-03-15T08:00', '2027-03-22T08:00']);
    expect(events[1].starts).toEqual(['2027-03-16T08:45']);
    expect(events[1].raw.RRULE).toBeUndefined();
  });

  it('mantiene la hora local al cambiar la hora en Chile, y el término queda en UTC', () => {
    const { events, lines } = build(small(), ana);
    expect(new Set(events[0].starts.map((s) => s.slice(11)))).toEqual(new Set(['08:00']));
    // Marzo con horario de verano (UTC−3), julio con horario de invierno (UTC−4) y octubre otra vez UTC−3.
    const hourUtc = (prefix: string) => new Date(events[0].utc[events[0].starts.findIndex((s) => s.startsWith(prefix))]).getUTCHours();
    expect([hourUtc('2027-03-'), hourUtc('2027-07-'), hourUtc('2027-10-')]).toEqual([11, 12, 11]);
    expect(events[0].starts.at(-1)).toBe('2027-11-29T08:00');
    expect(events[0].raw.RRULE).toBe('FREQ=WEEKLY;UNTIL=20271129T110000Z');
    expect(lines).toContain('TZID:America/Santiago');
    // Cada hora coincide con la que da el navegador para esa zona, no solo con las definiciones del archivo.
    for (const e of events) e.utc.forEach((ms, i) => {
      const there = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' }).format(ms);
      expect(there.replace(' ', 'T')).toBe(e.starts[i]);
    });
  });

  it('funciona con otras zonas, con y sin cambio de hora', () => {
    for (const timeZone of ['America/Punta_Arenas', 'Pacific/Easter', 'UTC', 'Asia/Kolkata', 'Europe/Madrid']) {
      const { events } = build(small(), ana, cal({ timeZone }));
      for (const e of events) e.utc.forEach((ms, i) => {
        const there = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(ms);
        expect(there.replace(' ', 'T'), timeZone).toBe(e.starts[i]);
      });
    }
  });

  it('excluye días sueltos y rangos, también en los extremos del período', () => {
    const { events } = build(small(), ana, cal({ start: '2027-03-01', end: '2027-04-05', excluded: [
      { from: '2027-03-01', to: '2027-03-01' }, { from: '2027-03-13', to: '2027-03-23' }, { from: '2027-04-05', to: '2027-04-05' }] }));
    expect(events[0].starts).toEqual(['2027-03-08T08:00', '2027-03-29T08:00']);
    expect(events[0].raw.DTSTART).toBe('20270308T080000');
    // Un período sin ningún día de esa clase: se omite y se informa.
    const r = buildIcs(small(), ana, cal({ start: '2027-03-01', end: '2027-03-02' }));
    expect(r).toMatchObject({ events: 2, skipped: 1 });
  });

  it('los identificadores no cambian al mover clases ni al cambiar las fechas, y no se repiten entre personas', () => {
    const p = small();
    const a = build(p, ana, cal(), new Date('2027-01-10T00:00:00Z')).events;
    p.timetable!.placements[0].day = 2;
    p.teachers[0].name = 'Ana Soto Díaz';
    const b = build(p, ana, cal({ start: '2027-06-01' }), new Date('2027-02-10T00:00:00Z')).events;
    expect(new Set(b.map((e) => e.uid))).toEqual(new Set(a.map((e) => e.uid)));
    expect(new Set(a.map((e) => e.uid)).size).toBe(a.length);
    expect(Number(b[0].raw.SEQUENCE)).toBeGreaterThan(Number(a[0].raw.SEQUENCE));
    const course = build(p, curso).events.map((e) => e.uid);
    expect(course.some((uid) => a.some((e) => e.uid === uid))).toBe(false);
  });

  it('escapa los textos y corta líneas largas sin partir caracteres', () => {
    expect(escapeText('a\\b;c,d\r\ne\u0007f')).toBe('a\\\\b\\;c\\,d\\ne f');
    const p = small();
    p.subjects[0].name = 'Ñandú 🎓, '.repeat(20) + 'FIN\nBEGIN:VEVENT';
    const { events } = build(p, ana);
    expect(events).toHaveLength(3); // el salto de línea no crea otro evento
    expect(events[0].summary).toContain('Ñandú 🎓\\, '.repeat(20));
    expect(foldLine('x'.repeat(75))).toBe('x'.repeat(75));
  });

  it('pide corregir lo que falta en vez de inventarlo', () => {
    const p = small();
    expect(calendarProblems(p, cal())).toEqual([]);
    expect(calendarProblems(p, cal({ start: '', end: '' }))).toHaveLength(2);
    expect(calendarProblems(p, cal({ start: '2027-02-30' }))[0]).toContain('inicio');
    expect(calendarProblems(p, cal({ end: '2027-01-01' }))[0]).toContain('anterior');
    expect(calendarProblems(p, cal({ end: '2037-01-01' }))[0]).toContain('dos años');
    for (const timeZone of ['Marte/Base', '+03:00', '']) expect(calendarProblems(p, cal({ timeZone }))[0]).toContain('zona horaria');
    p.school.days[0] = 'Día 1';
    p.school.periods[0].end = '';
    expect(calendarProblems(p, cal())).toEqual([expect.stringContaining('"Día 1"'), expect.stringContaining('1° bloque')]);
    expect(() => buildIcs(p, ana, cal())).toThrow();
  });

  it('reconoce los días con o sin tilde y en inglés', () => {
    expect(['Lunes', 'MIERCOLES', 'Miércoles', 'sábado', 'Friday', 'Día 1'].map(weekdayOf)).toEqual([1, 3, 3, 6, 5, null]);
    expect(parseDate('2028-02-29')).not.toBeNull();
    expect(parseDate('2027-02-29')).toBeNull();
  });

  it('en un colegio real, cada profesor y cada curso recibe exactamente sus clases', () => {
    const p = reference('generada');
    const c = cal({ start: '2027-03-01', end: '2027-03-05' }); // una semana completa, de lunes a viernes
    let total = 0;
    for (const t of p.teachers) {
      const { events } = build(p, { kind: 'profesor', id: t.id }, c);
      const expected = p.timetable!.placements.filter((pl) => p.assignments.find((a) => a.id === pl.key.split('#')[0])!.teacherId === t.id)
        .map((pl) => `2027-03-0${pl.day + 1}T${p.school.periods.find((x) => x.id === pl.periodId)!.start}`).sort();
      expect(events.flatMap((e) => e.starts).sort()).toEqual(expected);
      total += events.length;
    }
    expect(total).toBe(p.timetable!.placements.filter((pl) => p.assignments.find((a) => a.id === pl.key.split('#')[0])!.teacherId).length);
    for (const x of p.courses)
      expect(ownerLessons(p, { kind: 'curso', id: x.id })).toHaveLength(p.assignments.filter((a) => a.courseId === x.id).reduce((n, a) => n + a.blocks.length, 0));
  });

  it('el período viaja en el respaldo, y uno dañado se descarta sin perder el horario', () => {
    const p = small();
    p.calendar = cal({ excluded: [{ from: '2027-05-21', to: '2027-05-21' }] });
    expect(parseBackup(makeBackup([p]))[0].calendar).toEqual(p.calendar);
    for (const bad of ['x', { start: '2027-03-01' }, { ...cal(), excluded: [null] }])
      expect(checkProject({ ...small(), calendar: bad }).calendar).toBeUndefined();
    expect(checkProject(small())).not.toHaveProperty('calendar'); // los respaldos anteriores siguen igual
  });
});
