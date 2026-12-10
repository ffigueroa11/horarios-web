// Destinos posibles de un bloque, ordenados por cuánto alteran el horario. Qué es válido lo decide `placeTargets`
// (manual.ts), igual que en la grilla; aquí se calcula qué cambiaría en cada caso. No modifica nada: aplicar un
// destino es una decisión del usuario.
import type { ActivityKey, Id, Placement, Project } from './types';
import { slotKey } from './types';
import { lessons, placeTargets, type Lesson, type PlaceCheck } from './manual';
import { unmetPreferences } from './preferences';

export interface RelocateOption {
  day: number;
  periodId: Id;
  /** Bloques con los que se intercambia. Sin esto, el lugar está libre. */
  swapWith?: ActivityKey[];
  /** Bloques fijados por el usuario que cambiarían de lugar, sin contar el seleccionado. */
  movesLocked: ActivityKey[];
  /** Reglas preferibles que hoy se cumplen y dejarían de cumplirse, y al revés. */
  breaks: PreferenceChange[];
  fixes: PreferenceChange[];
  /** Cambio en el total de ventanas semanales de los profesores involucrados (negativo: tendrían menos). */
  gaps: number;
  /** Profesores que tendrían que venir un día en que hoy no tienen clases. */
  newDays: { teacherId: Id; day: number }[];
  /** Profesores y cursos a los que les cambia el horario. */
  teacherIds: Id[];
  courseIds: Id[];
}

export interface PreferenceChange { kind: 'repartir' | 'bloques-permitidos'; subjectId: Id }

/** El proyecto con otras ubicaciones. Comparte todo lo demás: es solo para calcular. */
const withPlacements = (p: Project, placements: Placement[]): Project => ({ ...p, timetable: { ...p.timetable!, placements } });

/** Ventanas semanales de un profesor, sin contar los bloques en que no puede estar (igual que las reglas). */
function teacherGaps(p: Project, all: Lesson[], teacherId: Id): number {
  const t = p.teachers.find((x) => x.id === teacherId);
  const blocked = new Set([...(t?.unavailable ?? []), ...p.rules.teacherMeetingSlots, ...p.school.closed]);
  let gaps = 0;
  p.school.days.forEach((_, d) => {
    const busy = new Set<number>();
    for (const l of all) if (l.pl.day === d && l.unit.teacherId === teacherId) for (let k = 0; k < l.dur; k++) busy.add(l.startIdx + k);
    if (busy.size === 0) return;
    const first = Math.min(...busy), last = Math.max(...busy);
    p.school.periods.forEach((per, i) => {
      if (i > first && i < last && per.kind === 'clase' && !busy.has(i) && !blocked.has(slotKey(d, per.id))) gaps++;
    });
  });
  return gaps;
}

/** Preferencias no cumplidas, con una clave por cada una para comparar antes y después. */
function unmet(p: Project): Map<string, PreferenceChange> {
  const { spread, windows } = unmetPreferences(p);
  const out = new Map<string, PreferenceChange>();
  for (const { unit, days } of spread) for (const d of days) out.set(`repartir:${unit.id}:${d}`, { kind: 'repartir', subjectId: unit.subjectId });
  const bySubject = new Map(lessons(p).map((l) => [l.pl.key, l.unit.subjectId]));
  for (const w of windows) out.set(`bloques:${w.key}`, { kind: 'bloques-permitidos', subjectId: bySubject.get(w.key) ?? '' });
  return out;
}

/**
 * Orden, de menor a mayor impacto. Se compara criterio por criterio, sin sumar puntajes, para que el orden se pueda
 * explicar: no tocar lo fijado, no empeorar preferencias, no hacer venir a alguien un día más, afectar a menos personas
 * y no agregar ventanas.
 */
const impact = (o: RelocateOption) => [
  o.movesLocked.length, o.breaks.length - o.fixes.length, o.newDays.length, o.teacherIds.length + o.courseIds.length, o.gaps,
];

/**
 * Todos los destinos válidos de los bloques `keys` (un bloque con sus clases en paralelo), del que menos altera el
 * horario al que más. `targets` evita repetir el cálculo si la pantalla ya lo hizo para la misma selección.
 */
export function relocate(p: Project, keys: ActivityKey[], all: Lesson[] = lessons(p), targets: Map<string, PlaceCheck> = placeTargets(p, keys, all)): RelocateOption[] {
  const byKey = new Map(all.map((l) => [l.pl.key, l]));
  const origin = byKey.get(keys[0]);
  if (!p.timetable || !origin) return [];
  const unmetBefore = unmet(p);
  const gapsBefore = new Map<Id, number>();
  const out: (RelocateOption & { order: number })[] = [];

  p.school.days.forEach((_, day) => p.school.periods.forEach((per, order) => {
    const check = targets.get(slotKey(day, per.id));
    // Quedarse donde está no es un destino.
    if (!check?.ok || (day === origin.pl.day && per.id === origin.pl.periodId)) return;
    const swap = check.swapWith ?? [];
    const own = new Set(keys), other = new Set(swap);
    const placements = p.timetable!.placements.map((pl) =>
      own.has(pl.key) ? { ...pl, day, periodId: per.id } : other.has(pl.key) ? { ...pl, day: origin.pl.day, periodId: origin.pl.periodId } : pl);
    const next = withPlacements(p, placements);
    const after = lessons(next);
    const moved = [...keys, ...swap].map((k) => byKey.get(k)).filter((l): l is Lesson => !!l);
    const teacherIds = [...new Set(moved.map((l) => l.unit.teacherId).filter((x): x is Id => !!x))];
    const daysOf = (list: Lesson[], id: Id) => new Set(list.filter((l) => l.unit.teacherId === id).map((l) => l.pl.day));
    const unmetAfter = unmet(next);
    const missing = (a: Map<string, PreferenceChange>, b: Map<string, PreferenceChange>) => [...a].filter(([k]) => !b.has(k)).map(([, v]) => v);
    let gaps = 0;
    for (const id of teacherIds) {
      if (!gapsBefore.has(id)) gapsBefore.set(id, teacherGaps(p, all, id));
      gaps += teacherGaps(p, after, id) - gapsBefore.get(id)!;
    }
    out.push({
      day, periodId: per.id, swapWith: check.swapWith, order,
      movesLocked: swap.filter((k) => !!p.locks[k]),
      breaks: missing(unmetAfter, unmetBefore), fixes: missing(unmetBefore, unmetAfter), gaps,
      newDays: teacherIds.flatMap((teacherId) => {
        const before = daysOf(all, teacherId);
        return [...daysOf(after, teacherId)].filter((d) => !before.has(d)).map((d) => ({ teacherId, day: d }));
      }),
      teacherIds, courseIds: [...new Set(moved.flatMap((l) => l.unit.audience.map((a) => a.courseId)))],
    });
  }));

  return out.sort((a, b) => {
    const x = impact(a), y = impact(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
    // Igual impacto: primero el mismo día, y luego en el orden de la semana.
    return Number(a.day !== origin.pl.day) - Number(b.day !== origin.pl.day) || a.day - b.day || a.order - b.order;
  }).map(({ order: _order, ...o }) => o);
}

/** Qué cambiaría con un destino, en frases cortas. Vacío si solo cambia la hora de la clase. */
export function describeImpact(p: Project, o: RelocateOption): { text: string; kind: 'bad' | 'ok' | 'info' }[] {
  const out: { text: string; kind: 'bad' | 'ok' | 'info' }[] = [];
  const subject = (id: Id) => p.subjects.find((s) => s.id === id)?.name ?? 'la asignatura';
  const teacher = (id: Id) => p.teachers.find((t) => t.id === id)?.name ?? 'el profesor';
  const day = (d: number) => p.school.days[d]?.toLowerCase() ?? '';
  if (o.movesLocked.length > 0) out.push({ kind: 'bad', text: o.movesLocked.length === 1 ? 'Mueve un bloque fijado 📌' : `Mueve ${o.movesLocked.length} bloques fijados 📌` });
  for (const [changes, verb, kind] of [[o.breaks, 'Deja de cumplir', 'bad'], [o.fixes, 'Pasa a cumplir', 'ok']] as const)
    for (const text of new Set(changes.map((c) => (c.kind === 'repartir'
      ? `${verb} la preferencia de repartir ${subject(c.subjectId)} en días distintos`
      : `${verb} la preferencia de bloques permitidos de ${subject(c.subjectId)}`)))) out.push({ kind, text });
  for (const n of o.newDays) out.push({ kind: 'bad', text: `${teacher(n.teacherId)} tendría que venir el ${day(n.day)}` });
  if (o.gaps !== 0) {
    const n = Math.abs(o.gaps);
    out.push({ kind: o.gaps > 0 ? 'bad' : 'ok', text: `${n} ventana${n === 1 ? '' : 's'} ${o.gaps > 0 ? 'más' : 'menos'} para los profesores` });
  }
  return out;
}
