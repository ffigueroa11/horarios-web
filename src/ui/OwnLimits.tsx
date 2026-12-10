// Límites propios de un profesor o reglas propias de un curso: reemplazan a los generales de Preferencias (ver
// domain/limits.ts). Cada campo parte en "General", que muestra el valor vigente para no tener que ir a buscarlo.
import type { Course, CourseLimits, Project, Teacher, TeacherLimits } from '../domain/types';
import { hasOwnLimit, setOwnLimit } from '../domain/limits';
import { useProjects } from '../store/projects';
import { NullableNumber } from './common';

const limitText = (v: number | null) => (v == null ? 'sin límite' : String(v));

function OwnNumber({ label, general, value, onChange, min = 0, max, fallback }: {
  label: string; general: number | null; value: number | null | undefined; onChange: (v: number | null | undefined) => void;
  min?: number; max: number; fallback: number;
}) {
  const mode = value === undefined ? 'general' : value === null ? 'ninguno' : 'propio';
  return (
    <div className="field limit-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="row">
        <select className="input" value={mode} aria-label={label}
          onChange={(e) => onChange(e.target.value === 'general' ? undefined : e.target.value === 'ninguno' ? null : general ?? fallback)}>
          <option value="general">General ({limitText(general)})</option>
          <option value="propio">Propio</option>
          <option value="ninguno">Sin límite</option>
        </select>
        {value != null && <NullableNumber value={value} min={min} max={max} ariaLabel={`${label}: valor propio`} onChange={onChange} />}
      </div>
    </div>
  );
}

function OwnRule({ label, general, value, onChange }: {
  label: string; general: boolean; value: boolean | undefined; onChange: (v: boolean | undefined) => void;
}) {
  return (
    <label className="field"><span>{label}</span>
      <select className="input" value={value === undefined ? 'general' : value ? 'si' : 'no'}
        onChange={(e) => onChange(e.target.value === 'general' ? undefined : e.target.value === 'si')}>
        <option value="general">General ({general ? 'sí' : 'no'})</option>
        <option value="si">Sí</option>
        <option value="no">No</option>
      </select>
    </label>
  );
}

export function TeacherOwnLimits({ p, teacher }: { p: Project; teacher: Teacher }) {
  const update = useProjects((s) => s.update);
  const own = teacher.limits ?? {};
  const set = (key: keyof TeacherLimits) => (v: number | null | undefined) =>
    update((d) => setOwnLimit(d.teachers.find((t) => t.id === teacher.id)!, key, v));
  return (
    <>
      <div className="row limits">
        <OwnNumber label="Máximo de ventanas por día" general={p.rules.teacherMaxGapsPerDay} value={own.gapsPerDay} max={10} fallback={2} onChange={set('gapsPerDay')} />
        <OwnNumber label="Máximo de ventanas por semana" general={p.rules.teacherMaxGapsPerWeek} value={own.gapsPerWeek} max={50} fallback={6} onChange={set('gapsPerWeek')} />
        <OwnNumber label="Máximo de horas de clase por día" general={p.rules.teacherMaxHoursDaily} value={own.hoursDaily} min={1} max={16} fallback={8} onChange={set('hoursDaily')} />
      </div>
      <p className="small muted">“General” usa lo que dice <a href="#reglas">Preferencias</a>. Un límite propio lo reemplaza solo para {teacher.name}, y siempre es obligatorio.</p>
    </>
  );
}

export function CourseOwnLimits({ p, course }: { p: Project; course: Course }) {
  const update = useProjects((s) => s.update);
  const own = course.limits ?? {};
  const set = <K extends keyof CourseLimits>(key: K) => (v: CourseLimits[K]) =>
    update((d) => setOwnLimit<CourseLimits, K>(d.courses.find((c) => c.id === course.id)!, key, v));
  return (
    <div className="card" role="group" aria-label={`Reglas propias de ${course.name}`} style={{ background: 'var(--surface-2)' }}>
      <div className="row limits">
        <OwnRule label="Sin horas libres entre clases" general={p.rules.coursesNoGaps} value={own.noGaps} onChange={set('noGaps')} />
        <OwnRule label="Empezar en el primer bloque" general={p.rules.coursesStartFirstBlock} value={own.startFirstBlock} onChange={set('startFirstBlock')} />
        <OwnNumber label="Máximo de horas de clase por día" general={p.rules.courseMaxHoursDaily} value={own.hoursDaily} min={1} max={16} fallback={8} onChange={set('hoursDaily')} />
      </div>
      <p className="small muted">“General” usa lo que dice <a href="#reglas">Preferencias</a>. Una regla propia la reemplaza solo para {course.name}, y siempre es obligatoria.</p>
    </div>
  );
}

/** En Preferencias: a quiénes no se les aplica alguna regla general, y dónde cambiarlo. */
export function OwnLimitsNote({ owners, href, page }: { owners: (Teacher | Course)[]; href: string; page: string }) {
  const own = owners.filter((x) => hasOwnLimit(x));
  if (own.length === 0) return null;
  const names = own.length > 5 ? `${own.slice(0, 5).map((x) => x.name).join(', ')} y ${own.length - 5} más` : own.map((x) => x.name).join(', ');
  return <p className="small"><b>Con valores propios</b>, que reemplazan a estos: {names}. Se cambian en <a href={href}>{page}</a>.</p>;
}
