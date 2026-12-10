import { useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityKey, Project } from '../domain/types';
import { when, type Lesson, type PlaceCheck } from '../domain/manual';
import { describeImpact, relocate, type RelocateOption } from '../domain/relocate';
import { describeUnit } from '../domain/fetResult';
import { ConfirmButton } from './common';

const FIRST = 5;

/**
 * Lugares adonde puede ir el bloque seleccionado, del que menos altera el horario al que más. Es la alternativa a
 * arrastrar o a buscar en la grilla: se usa completa con teclado o lector de pantalla, y siempre pide confirmar.
 */
export function DestinationList({ project: p, keys, all, targets, onApply, onClose }: {
  project: Project; keys: ActivityKey[]; all: Lesson[]; targets: Map<string, PlaceCheck>;
  onApply: (o: RelocateOption) => void; onClose: () => void;
}) {
  const options = useMemo(() => relocate(p, keys, all, targets), [p, keys, all, targets]);
  const [showAll, setShowAll] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  // Al abrir la lista, el foco pasa a ella: el botón que la abre está más abajo.
  useEffect(() => { title.current?.focus(); }, []);

  const moving = all.find((l) => l.pl.key === keys[0]);
  if (!moving) return null;
  const locked = keys.some((k) => p.locks[k]);
  const shown = showAll ? options : options.slice(0, FIRST);
  return (
    <section className="destinations" aria-labelledby="destinos">
      <div className="row"><h3 id="destinos" ref={title} tabIndex={-1}>Destinos posibles para {describeUnit(p, moving.unit)}</h3><span className="spacer" />
        <button type="button" className="btn small ghost" onClick={onClose}>Cerrar la lista</button></div>
      <p className="small muted">
        Todos respetan los choques, la disponibilidad y las reglas obligatorias. Primero aparecen los que menos alteran el horario: sin mover
        bloques fijados, sin empeorar preferencias, sin sumar días a un profesor y con menos personas afectadas.
        {locked && ' Este bloque está fijado: si lo mueves, queda fijado en el lugar nuevo.'}
      </p>
      {options.length === 0 && <p>No hay otro lugar donde quepa sin choques ni incumplir reglas obligatorias.</p>}
      <ol>
        {shown.map((o) => {
          const start = p.school.periods.findIndex((x) => x.id === o.periodId);
          const other = o.swapWith && all.find((l) => l.pl.key === o.swapWith![0]);
          const impact = describeImpact(p, o);
          const place = when(p, o.day, start, moving.dur);
          return (
            <li key={`${o.day}:${o.periodId}`}>
              <div>
                <b>{place.charAt(0).toUpperCase() + place.slice(1)}</b>
                <span className="small">{other
                  ? <>⇄ Intercambio con {describeUnit(p, other.unit)}{o.swapWith!.length > 1 && ` y ${o.swapWith!.length - 1} en paralelo`}, que pasa al {when(p, moving.pl.day, moving.startIdx, moving.dur)}</>
                  : 'Lugar libre'}</span>
                {impact.length === 0
                  ? <span className="small muted">Sin efectos en preferencias ni en ventanas de profesores</span>
                  : impact.map((x) => <span key={x.text} className={`small ${x.kind}`}>{x.text}</span>)}
              </div>
              <ConfirmButton className="btn small" confirmClass="btn small primary" label={other ? 'Intercambiar…' : 'Mover aquí…'} ariaLabel={`${other ? 'Intercambiar' : 'Mover'}: ${place}`}
                confirmLabel={other ? 'Confirmar intercambio' : 'Confirmar movimiento'} onConfirm={() => onApply(o)} />
            </li>
          );
        })}
      </ol>
      {options.length > shown.length && (
        <div><button type="button" className="btn small" onClick={() => setShowAll(true)}>Ver los {options.length} destinos</button></div>
      )}
    </section>
  );
}
