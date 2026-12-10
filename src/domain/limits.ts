// Límites que valen para cada profesor y cada curso. Las preferencias generales (Rules) se aplican a todos, salvo a quien
// tiene un valor propio, que las REEMPLAZA: puede ser más estricto o más amplio. En los límites propios, la ausencia del
// campo significa "usa el general" y null, "sin límite". Todo lo que respeta estas reglas (exportar, revisar, mover,
// diagnosticar) debe leerlas desde aquí, nunca directamente de `rules`.
import type { Course, CourseLimits, Project, Teacher, TeacherLimits } from './types';

export interface EffectiveTeacherLimits { gapsPerDay: number | null; gapsPerWeek: number | null; hoursDaily: number | null }
export interface EffectiveCourseLimits { noGaps: boolean; startFirstBlock: boolean; hoursDaily: number | null }

const pick = <T>(own: T | undefined, general: T): T => (own === undefined ? general : own);

export function teacherLimits(p: Project, t: Teacher | undefined): EffectiveTeacherLimits {
  const r = p.rules, own = t?.limits;
  return {
    gapsPerDay: pick(own?.gapsPerDay, r.teacherMaxGapsPerDay),
    gapsPerWeek: pick(own?.gapsPerWeek, r.teacherMaxGapsPerWeek),
    hoursDaily: pick(own?.hoursDaily, r.teacherMaxHoursDaily),
  };
}

export function courseLimits(p: Project, c: Course | undefined): EffectiveCourseLimits {
  const r = p.rules, own = c?.limits;
  return {
    noGaps: pick(own?.noGaps, r.coursesNoGaps),
    startFirstBlock: pick(own?.startFirstBlock, r.coursesStartFirstBlock),
    hoursDaily: pick(own?.hoursDaily, r.courseMaxHoursDaily),
  };
}

/** ¿Tiene al menos un límite propio (o el indicado)? */
export const hasOwnLimit = (x: Teacher | Course, key?: keyof TeacherLimits | keyof CourseLimits) =>
  Object.entries(x.limits ?? {}).some(([k, v]) => v !== undefined && (key === undefined || k === key));

/** Guarda un límite propio; undefined vuelve al general. `x` debe ser parte de un borrador de update(). */
export function setOwnLimit<L extends object, K extends keyof L>(x: { limits?: L }, key: K, value: L[K] | undefined): void {
  const limits = { ...x.limits } as L;
  if (value === undefined) delete limits[key]; else limits[key] = value;
  if (Object.keys(limits).length > 0) x.limits = limits; else delete x.limits;
}
