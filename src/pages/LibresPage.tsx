import { useState } from 'react';
import { useCurrent } from '../store/projects';
import type { Project } from '../domain/types';
import { slotKey } from '../domain/types';
import { freeTeachers, type TeacherInfo, type TeacherStatus } from '../domain/libres';
import { weekdayOf } from '../domain/ics';
import type { Lesson } from '../domain/manual';
import type { Route } from '../App';
import { PageHead } from '../ui/common';

const GROUPS: { status: TeacherStatus; title: string; help: string }[] = [
  { status: 'libre', title: 'Libres y disponibles', help: 'Sin clases a esa hora y sin nada registrado que lo impida.' },
  { status: 'sin-datos', title: 'Por confirmar', help: 'No aparecen con clases a esa hora, pero el horario no permite asegurarlo.' },
  { status: 'restriccion', title: 'Con restricciones del colegio', help: 'Sin clases a esa hora, pero una regla del colegio lo impide.' },
  { status: 'no-disponible', title: 'No disponibles', help: 'Marcaron que no pueden a esa hora.' },
  { status: 'en-clase', title: 'Realizando clases', help: 'Según el horario, están en clases a esa hora.' },
];

/** El día y bloque de clase en curso (o el próximo del día); si hoy no hay clases, el primero de la semana. */
function currentSlot(p: Project): { day: number; periodId: string } {
  const classes = p.school.periods.filter((x) => x.kind === 'clase');
  const now = new Date();
  const day = p.school.days.findIndex((name) => weekdayOf(name) === now.getDay());
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const next = day >= 0
    ? classes.find((x) => x.end > time && !p.school.closed.includes(slotKey(day, x.id))) : undefined;
  return next ? { day, periodId: next.id } : { day: 0, periodId: classes[0]?.id ?? '' };
}

const hoursText = (n: number) => `${n} h`;

/** "Clase antes, hasta las 09:30 · Clase después, desde las 11:30": si ya está en el colegio alrededor de esa hora. */
function around(p: Project, x: TeacherInfo) {
  const end = (l: Lesson) => p.school.periods[l.startIdx + l.dur - 1]?.end;
  const parts = [
    x.before && `clase antes, hasta las ${end(x.before)}`,
    x.after && `clase después, desde las ${p.school.periods[x.after.startIdx]?.start}`,
  ].filter(Boolean).join('; ');
  return parts ? parts.charAt(0).toUpperCase() + parts.slice(1) : 'Ese día no tiene otras clases';
}

export function LibresPage({ go }: { go: (r: Route) => void }) {
  const p = useCurrent()!;
  const [chosen, setChosen] = useState(() => currentSlot(p));
  const classes = p.school.periods.filter((x) => x.kind === 'clase');
  // El día o el bloque elegido pueden dejar de existir (deshacer, otra pestaña): se vuelve al primero.
  const day = chosen.day < p.school.days.length ? chosen.day : 0;
  const period = classes.find((x) => x.id === chosen.periodId) ?? classes[0];
  const result = period ? freeTeachers(p, day, period.id) : null;
  const count = (s: TeacherStatus) => result?.teachers.filter((x) => x.status === s).length ?? 0;

  return (
    <>
      <PageHead title="Profesores libres">
        Elige un día y un bloque para ver quién está libre, quién está en clases y quién no puede. Es solo una consulta: no cambia el horario.
      </PageHead>

      {!result || p.teachers.length === 0 ? (
        <div className="empty">{p.teachers.length === 0 ? 'Aún no hay profesores registrados.' : 'La jornada no tiene bloques de clase.'}
          <button type="button" className="btn primary" onClick={() => go(p.teachers.length === 0 ? 'profesores' : 'jornada')}>
            {p.teachers.length === 0 ? 'Ir a Profesores' : 'Ir a Jornada'}</button></div>
      ) : <>
        <section className="card" aria-label="Consulta">
          <div className="row">
            <label className="field"><span>Día</span>
              <select className="input" value={day} onChange={(e) => setChosen({ day: Number(e.target.value), periodId: period.id })}>
                {p.school.days.map((name, i) => <option key={i} value={i}>{name}</option>)}
              </select></label>
            <label className="field"><span>Bloque</span>
              <select className="input" value={period.id} onChange={(e) => setChosen({ day, periodId: e.target.value })}>
                {classes.map((x) => <option key={x.id} value={x.id}>{x.label}{x.start && ` (${x.start}–${x.end})`}</option>)}
              </select></label>
          </div>
          <p role="status">
            <b>{p.school.days[day]}, {period.label}:</b> {count('libre')} {count('libre') === 1 ? 'libre' : 'libres'}
            {count('sin-datos') > 0 && `, ${count('sin-datos')} por confirmar`}, {count('en-clase')} en clases,{' '}
            {count('no-disponible') + count('restriccion')} que no {count('no-disponible') + count('restriccion') === 1 ? 'puede' : 'pueden'}.
          </p>
          <p className="small muted">
            <b>Libre no significa autorizado para reemplazar.</b> La app no sabe si la persona está en el colegio, si puede dictar esa asignatura
            ni cuántas horas permite su contrato. Confírmalo antes de asignar un reemplazo.
          </p>
        </section>

        {result.closed && <div className="notice warn">El colegio no tiene clases ese bloque el {p.school.days[day].toLowerCase()}, según la Jornada.</div>}
        {result.timetable === 'ninguno' && (
          <div className="notice warn">
            <b>Todavía no hay un horario generado.</b>
            <span>Solo se sabe quién marcó que no puede. Para ver quién está libre, <a href="#generar">genera el horario</a>.</span>
          </div>
        )}
        {result.timetable === 'parcial' && (
          <div className="notice warn">
            <b>El horario está incompleto: {result.missingHours === 1 ? 'falta 1 hora' : `faltan ${result.missingHours} horas`} de la carga.</b>
            <span>Quienes tienen horas sin ubicar aparecen por confirmar. <a href="#generar">Generar de nuevo</a></span>
          </div>
        )}
        {result.timetable === 'desactualizado' && (
          <div className="notice warn">
            <b>Los datos cambiaron después de generar este horario.</b>
            <span>Quienes no tienen clases a esa hora aparecen por confirmar, porque puede no reflejar la carga actual. <a href="#generar">Generar de nuevo</a></span>
          </div>
        )}

        {GROUPS.map(({ status, title, help }) => {
          const list = result.teachers.filter((x) => x.status === status);
          if (list.length === 0 && status !== 'libre') return null;
          const main = status === 'libre' || status === 'sin-datos';
          return (
            <section key={status} className="card" aria-labelledby={`libres-${status}`}>
              <div className="row"><h2 id={`libres-${status}`}>{title}</h2><span className={`badge${status === 'libre' ? ' ok' : ''}`}>{list.length}</span></div>
              <p className="small muted">{help}</p>
              {list.length === 0 ? <p className="small">Nadie está libre con seguridad a esa hora.</p> : (
                <div className="table-wrap">
                  <table className="data free-list" aria-labelledby={`libres-${status}`}>
                    <thead><tr>
                      <th scope="col">Profesor</th><th scope="col">Asignaturas</th><th scope="col">Ese día</th><th scope="col">Semana</th>
                      <th scope="col">{main ? 'Alrededor de esa hora' : status === 'en-clase' ? 'Clase' : 'Motivo'}</th>
                    </tr></thead>
                    <tbody>
                      {list.map((x) => (
                        <tr key={x.teacher.id}>
                          <th scope="row">{x.teacher.name}</th>
                          <td>{x.subjects.join(', ') || <span className="muted">Sin carga asignada</span>}</td>
                          <td><span className="cell-label">Ese día: </span>{hoursText(x.hoursToday)}</td>
                          <td><span className="cell-label">Semana: </span>{hoursText(x.hoursWeek)}{x.teacher.maxHours != null && <span className="muted"> de {x.teacher.maxHours} de contrato</span>}</td>
                          <td>
                            {main && around(p, x)}
                            {x.reasons.map((r) => <div key={r} className={main ? 'small muted' : undefined}>{r}</div>)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </>}
    </>
  );
}
