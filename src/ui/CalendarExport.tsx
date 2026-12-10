import { useEffect, useMemo, useRef, useState } from 'react';
import { useProjects } from '../store/projects';
import type { Project, SchoolCalendar } from '../domain/types';
import { buildIcs, calendarProblems, DEFAULT_TIME_ZONE, ownerLessons, parseDate } from '../domain/ics';
import { unplaced } from '../domain/manual';
import { effectiveDivisions } from '../domain/units';
import { downloadText, fileSafe } from './download';

const CHILE: [string, string][] = [
  [DEFAULT_TIME_ZONE, 'Chile continental'], ['America/Punta_Arenas', 'Magallanes'], ['America/Coyhaique', 'Aysén'], ['Pacific/Easter', 'Isla de Pascua'],
];

/** Zonas que conoce este navegador. La lista completa es reciente: si falta, quedan las de Chile. */
function timeZones(current: string) {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const chile = CHILE.filter(([id]) => id === DEFAULT_TIME_ZONE || all.includes(id));
  const others = [...new Set([...all, current])].filter((id) => !chile.some(([c]) => c === id)).sort();
  return { chile, others };
}

const showDate = (iso: string) => iso.split('-').reverse().join('-');

/**
 * Descarga el horario que se está viendo como calendario .ics. Las fechas las escribe el usuario y se guardan con el
 * horario al descargar, para no repetirlas con cada profesor. No se envía nada a ningún servicio.
 */
export function CalendarExport({ project: p, kind, ownerId, ownerName, onClose }: {
  project: Project; kind: 'curso' | 'profesor'; ownerId: string; ownerName: string; onClose: () => void;
}) {
  const update = useProjects((s) => s.update);
  const [cal, setCal] = useState<SchoolCalendar>(() => p.calendar ?? { start: '', end: '', timeZone: DEFAULT_TIME_ZONE, excluded: [] });
  const [groups, setGroups] = useState<Record<string, string>>({});
  const [free, setFree] = useState({ from: '', to: '' });
  const [result, setResult] = useState<{ kind: 'ok' | 'bad'; lines: string[] } | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  // Un resultado anterior no corresponde a lo que se elija después.
  const change = (patch: Partial<SchoolCalendar>) => { setCal((c) => ({ ...c, ...patch })); setResult(null); };

  const course = kind === 'curso' ? p.courses.find((c) => c.id === ownerId) : undefined;
  const divisions = course ? effectiveDivisions(p, course).filter((d) => d.groups.length > 1) : [];
  const zones = useMemo(() => timeZones(cal.timeZone), [cal.timeZone]);
  // Lo elegido puede ser de otro curso: solo valen los grupos del que se está viendo.
  const owner = { kind, id: ownerId, groups: Object.fromEntries(divisions.filter((d) => d.groups.some((g) => g.id === groups[d.id])).map((d) => [d.id, groups[d.id]])) };
  const count = useMemo(() => ownerLessons(p, owner).length, [p, kind, ownerId, groups]); // oxlint-disable-line react-hooks/exhaustive-deps
  const pending = unplaced(p).filter(({ unit }) => (kind === 'profesor' ? unit.teacherId === ownerId : unit.audience.some((a) => a.courseId === ownerId)))
    .reduce((n, x) => n + x.dur, 0);

  const from = parseDate(free.from), to = free.to ? parseDate(free.to) : from;
  const canAdd = from != null && to != null && to >= from;
  const addFree = () => {
    if (!canAdd) return;
    const item = { from: free.from, to: free.to || free.from };
    if (!cal.excluded.some((x) => x.from === item.from && x.to === item.to))
      change({ excluded: [...cal.excluded, item].sort((a, b) => a.from.localeCompare(b.from)) });
    setFree({ from: '', to: '' });
  };

  const download = () => {
    const problems = calendarProblems(p, cal);
    if (problems.length > 0) { setResult({ kind: 'bad', lines: problems }); return; }
    try {
      const { text, events, skipped } = buildIcs(p, owner, cal);
      if (events === 0) { setResult({ kind: 'bad', lines: [count === 0 ? `${ownerName} no tiene clases en el horario.` : 'Ninguna clase cae dentro del período indicado.'] }); return; }
      if (JSON.stringify(cal) !== JSON.stringify(p.calendar)) update((d) => { d.calendar = cal; }, { touch: false });
      downloadText(`horario-${fileSafe(ownerName)}.ics`, text, 'text/calendar');
      setResult({ kind: 'ok', lines: [
        `Se descargó el calendario de ${ownerName}: ${events} clase${events === 1 ? '' : 's'} por semana, del ${showDate(cal.start)} al ${showDate(cal.end)}.`,
        ...(skipped > 0 ? [`${skipped} clase${skipped === 1 ? ' no cae' : 's no caen'} en ningún día del período y no se incluy${skipped === 1 ? 'ó' : 'eron'}.`] : []),
      ] });
    } catch (e) {
      setResult({ kind: 'bad', lines: [`No se pudo crear el calendario: ${(e as Error).message}`] });
    }
  };

  return (
    <section className="card no-print" aria-labelledby="calendario">
      <div className="row"><h2 id="calendario" ref={title} tabIndex={-1}>Calendario de {ownerName}</h2><span className="spacer" />
        <button type="button" className="btn small ghost" onClick={onClose}>Cerrar</button></div>
      <p className="small muted">
        Crea un archivo .ics con {count} clase{count === 1 ? '' : 's'} semanal{count === 1 ? '' : 'es'}, que se abre en Google Calendar, Outlook o el calendario del
        teléfono. Se arma en este equipo y no se envía a ningún servicio. Para otra persona o curso, elígelo abajo, sobre la grilla.
      </p>
      {pending > 0 && <div className="notice warn">{pending === 1 ? 'Falta 1 hora' : `Faltan ${pending} horas`} de su carga en el horario: el calendario saldrá incompleto.</div>}

      <div className="row">
        <label className="field"><span>Primer día de clases</span>
          <input className="input" type="date" value={cal.start} onChange={(e) => change({ start: e.target.value })} /></label>
        <label className="field"><span>Último día de clases</span>
          <input className="input" type="date" value={cal.end} onChange={(e) => change({ end: e.target.value })} /></label>
        <label className="field"><span>Zona horaria</span>
          <select className="input" value={cal.timeZone} onChange={(e) => change({ timeZone: e.target.value })}>
            <optgroup label="Chile">{zones.chile.map(([id, name]) => <option key={id} value={id}>{name} ({id})</option>)}</optgroup>
            <optgroup label="Otras">{zones.others.map((id) => <option key={id} value={id}>{id}</option>)}</optgroup>
          </select></label>
      </div>

      {divisions.length > 0 && (
        <div className="row" role="group" aria-label="Grupos del curso">
          {divisions.map((d) => (
            <label key={d.id} className="field"><span>{d.name || 'Electivo'}</span>
              <select className="input" value={owner.groups[d.id] ?? ''} onChange={(e) => { setGroups((g) => ({ ...g, [d.id]: e.target.value })); setResult(null); }}>
                <option value="">Todos los grupos</option>
                {d.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select></label>
          ))}
        </div>
      )}

      <div className="field" role="group" aria-labelledby="sin-clases">
        <span id="sin-clases">Días sin clases (opcional)</span>
        <p className="small">La app no conoce los feriados ni las vacaciones: agrega los de tu colegio. Para un solo día, deja vacío “Hasta”.</p>
        <div className="row">
          <label className="row small">Desde <input className="input" type="date" value={free.from} onChange={(e) => setFree((f) => ({ ...f, from: e.target.value }))} /></label>
          <label className="row small">Hasta <input className="input" type="date" value={free.to} onChange={(e) => setFree((f) => ({ ...f, to: e.target.value }))} /></label>
          <button type="button" className="btn small" disabled={!canAdd} onClick={addFree}>Agregar</button>
        </div>
        {cal.excluded.length > 0 && (
          <ul className="chips" aria-label="Días sin clases agregados">
            {cal.excluded.map((x) => {
              const text = x.from === x.to ? showDate(x.from) : `${showDate(x.from)} al ${showDate(x.to)}`;
              return <li key={`${x.from}/${x.to}`}>{text}
                <button type="button" className="icon-btn" aria-label={`Quitar ${text}`} onClick={() => change({ excluded: cal.excluded.filter((y) => y !== x) })}>✕</button></li>;
            })}
          </ul>
        )}
      </div>

      <div className="row"><button type="button" className="btn primary" onClick={download}>Descargar calendario (.ics)</button>
        <span className="small muted">Si el horario cambia, descárgalo e impórtalo de nuevo: cada clase conserva su identificador.</span></div>
      {result && <div className={`notice ${result.kind}`} role={result.kind === 'bad' ? 'alert' : 'status'}>{result.lines.map((x) => <span key={x}>{x}</span>)}</div>}
    </section>
  );
}
