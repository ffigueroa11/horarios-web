import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { useDraft } from './useDraft';
import type { Period, School } from '../domain/types';

export function PageHead({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head no-print">
      <div className="row"><h1>{title}</h1><span className="spacer" />{actions}</div>
      {children && <p>{children}</p>}
    </header>
  );
}

/** Número opcional: vacío = null. Se confirma al salir del campo para no perder lo que se está escribiendo. */
export function NullableNumber({ value, onChange, min = 0, max, placeholder, id, className = 'input narrow', ariaLabel }: {
  value: number | null; onChange: (v: number | null) => void; min?: number; max?: number; placeholder?: string; id?: string; className?: string; ariaLabel?: string;
}) {
  const [text, setText] = useDraft(value == null ? '' : String(value));
  const commit = () => {
    if (text.trim() === '') return onChange(null);
    const n = Math.round(Number(text));
    if (Number.isFinite(n)) onChange(Math.max(min, max != null ? Math.min(max, n) : n));
    else setText(value == null ? '' : String(value));
  };
  return (
    <input id={id} className={className} inputMode="numeric" value={text} placeholder={placeholder} aria-label={ariaLabel}
      onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
  );
}

/**
 * Número con "Sin límite" como opción explícita. Antes, "Sin límite" era el texto de ejemplo de un campo vacío y parecía
 * un valor ya escrito. Desmarcar la casilla pone `fallback`; vaciar el número vuelve a "Sin límite".
 */
export function LimitField({ label, value, onChange, max, fallback }: {
  label: string; value: number | null; onChange: (v: number | null) => void; max: number; fallback: number;
}) {
  return (
    <div className="field limit-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="row">
        <NullableNumber value={value} max={max} placeholder="—" onChange={onChange} />
        <label className="check small"><input type="checkbox" checked={value == null}
          onChange={(e) => onChange(e.target.checked ? null : fallback)} />Sin límite</label>
      </div>
    </div>
  );
}

/** Texto que se guarda al salir del campo (evita guardar en IndexedDB a cada tecla). */
export function TextInput({ value, onChange, placeholder, id, className = 'input', ariaLabel }: {
  value: string; onChange: (v: string) => void; placeholder?: string; id?: string; className?: string; ariaLabel?: string;
}) {
  const [text, setText] = useDraft(value);
  return (
    <input id={id} className={className} value={text} placeholder={placeholder} aria-label={ariaLabel}
      onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onChange(text)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
  );
}

export interface CellSpec {
  className?: string;
  content?: ReactNode;
  title?: string;
  onClick?: () => void;
  rowSpan?: number;
  /** La celda está cubierta por un bloque que empezó arriba (rowSpan). */
  skip?: boolean;
  /** Arrastrar y soltar (ajuste manual del horario). */
  draggable?: boolean;
  onDragStart?: (e: DragEvent) => void;
  onDragEnd?: (e: DragEvent) => void;
  onDragOver?: (e: DragEvent) => void;
  onDragLeave?: (e: DragEvent) => void;
  onMouseMove?: (e: MouseEvent) => void;
  onMouseLeave?: () => void;
  onFocus?: () => void;
  onDrop?: (e: DragEvent) => void;
  /** Bloque seleccionado (se anuncia en los lectores de pantalla). Solo en grillas interactivas. */
  selected?: boolean;
}

/**
 * Teclado de una grilla interactiva: Tab entra y sale, y las flechas, Inicio y Fin recorren los días y los bloques. Una
 * sola celda recibe el Tab (la última usada); si no, había que pasar por unas 40 para llegar a lo que sigue. El
 * `tabindex` se ajusta en el DOM después de cada dibujo, para no volver a dibujar la grilla al moverse.
 */
function useGridKeys(active: boolean) {
  const table = useRef<HTMLTableElement>(null);
  const last = useRef<HTMLElement | null>(null);
  const FOCUSABLE = 'td[data-act], td[data-col] button:not(:disabled)';
  const tabStop = () => {
    const items = [...(table.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const stop = items.find((x) => x === document.activeElement) ?? items.find((x) => x === last.current) ?? items[0];
    for (const x of items) x.tabIndex = x === stop ? 0 : -1;
  };
  useLayoutEffect(() => { if (active) tabStop(); });

  const onKeyDown = (e: ReactKeyboardEvent<HTMLTableElement>) => {
    const here = (e.target as HTMLElement).closest<HTMLElement>(FOCUSABLE);
    const cell = here?.closest<HTMLTableCellElement>('td[data-col]');
    if (!here || !cell || e.altKey || e.ctrlKey || e.metaKey) return;
    const inCell = (td: Element) => (td.matches('[data-act]') ? [td as HTMLElement] : [...td.querySelectorAll<HTMLElement>('button:not(:disabled)')]);
    const cells = [...table.current!.querySelectorAll<HTMLTableCellElement>('td[data-col]')].filter((td) => inCell(td).length > 0);
    const col = (td: HTMLElement) => Number(td.dataset.col), row = (td: HTMLElement) => Number(td.dataset.row);
    const column = (c: number) => cells.filter((td) => col(td) === c).sort((a, b) => row(a) - row(b));
    /** La celda de otro día a la misma hora o, si esa no se puede usar, la más cercana. */
    const beside = (c: number) => column(c).sort((a, b) => distance(a) - distance(b))[0];
    const distance = (td: HTMLTableCellElement) => Math.max(row(td) - row(cell), row(cell) - (row(td) + td.rowSpan - 1), 0);
    const cols = [...new Set(cells.map(col))].sort((a, b) => a - b);
    let target: HTMLElement | undefined;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const list = column(col(cell)).flatMap(inCell);
      target = list[list.indexOf(here) + (e.key === 'ArrowDown' ? 1 : -1)];
    } else {
      const c = e.key === 'ArrowRight' ? cols.find((x) => x > col(cell)) : e.key === 'ArrowLeft' ? cols.findLast((x) => x < col(cell))
        : e.key === 'Home' ? cols[0] : e.key === 'End' ? cols.at(-1) : undefined;
      if (c == null && !e.key.startsWith('Arrow')) return;
      const td = c != null ? beside(c) : undefined;
      target = td && inCell(td)[0];
    }
    e.preventDefault(); // las flechas no desplazan la página aunque se llegue al borde
    target?.focus();
  };
  const onFocus = (e: { target: EventTarget }) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>(FOCUSABLE);
    if (item) { last.current = item; tabStop(); }
  };
  return active ? { ref: table, onKeyDown, onFocus, role: 'grid' } : {};
}

/** Grilla semanal: días en columnas, tramos de la jornada en filas; recreos como franjas delgadas. */
export function WeekGrid({ school, cell, dayHeader, days, label, interactive = false }: {
  school: School;
  cell: (day: number, period: Period) => CellSpec;
  dayHeader?: (day: number) => ReactNode;
  /** Qué días mostrar (índices). Por defecto, todos. En el teléfono se muestra uno a la vez. */
  days?: number[];
  /** Nombre de la grilla para los lectores de pantalla. */
  label?: string;
  /** Sus celdas se pueden elegir: se recorre con las flechas. */
  interactive?: boolean;
}) {
  const shown = days ?? school.days.map((_, i) => i);
  const keys = useGridKeys(interactive);
  return (
    <div className="table-wrap">
      <table className={`week${shown.length === 1 ? ' single' : ''}`} aria-label={label} {...keys}>
        <thead>
          <tr>
            <th className="time" scope="col"><span className="sr-only">Hora</span></th>
            {/* En pantallas angostas, el día abreviado: los nombres completos se montaban. */}
            {shown.map((i) => <th key={i} scope="col">{dayHeader ? dayHeader(i) : <><span className="day-full">{school.days[i]}</span><span className="day-short" aria-hidden="true">{school.days[i].slice(0, 3)}</span></>}</th>)}
          </tr>
        </thead>
        <tbody>
          {school.periods.map((p, row) =>
            p.kind !== 'clase' ? (
              <tr key={p.id} className="break">
                <th className="time small" scope="row">{p.start}</th>
                <td colSpan={shown.length}>{p.label}</td>
              </tr>
            ) : (
              <tr key={p.id}>
                <th className="time" scope="row"><b>{p.label}</b>{p.start}–{p.end}</th>
                {shown.map((d, col) => {
                  const c = cell(d, p);
                  if (c.skip) return null;
                  return (
                    <td key={d} className={c.className} title={c.title} rowSpan={c.rowSpan}
                      data-col={col} data-row={row} data-act={c.onClick ? '' : undefined} aria-selected={interactive ? c.selected : undefined}
                      onClick={c.onClick} tabIndex={c.onClick ? 0 : undefined}
                      draggable={c.draggable || undefined} onDragStart={c.onDragStart} onDragEnd={c.onDragEnd}
                      onDragOver={c.onDragOver} onDragLeave={c.onDragLeave} onDrop={c.onDrop}
                      onMouseMove={c.onMouseMove} onMouseLeave={c.onMouseLeave} onFocus={c.onFocus}
                      onKeyDown={c.onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), c.onClick!()) : undefined}>
                      {c.content}
                    </td>
                  );
                })}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Menú desplegable con acciones. Se cierra al elegir una opción, al hacer clic fuera o con Esc. */
export function MenuButton({ label, items, ariaLabel, summaryClass = 'btn' }: {
  label: ReactNode;
  items: { label: string; onClick: () => void; title?: string; danger?: boolean }[];
  ariaLabel?: string;
  summaryClass?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent ? e.key !== 'Escape' : d.contains(e.target as Node)) return;
      // Con Esc, el foco vuelve al botón: si no, se perdería al ocultarse la opción.
      if (e instanceof KeyboardEvent && d.contains(document.activeElement)) d.querySelector('summary')?.focus();
      d.open = false;
    };
    addEventListener('click', close);
    addEventListener('keydown', close);
    return () => { removeEventListener('click', close); removeEventListener('keydown', close); };
  }, []);
  const onKeyDown = (e: ReactKeyboardEvent) => {
    const d = ref.current!;
    if (e.key === 'Tab') { d.open = false; return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    d.open = true;
    const list = [...d.querySelectorAll<HTMLElement>('[role=menuitem]')];
    const i = list.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1
      : e.key === 'ArrowDown' ? (i + 1) % list.length : (i < 0 ? list.length : i + list.length - 1) % list.length;
    list[Math.min(next, list.length - 1)]?.focus();
  };
  return (
    <details className="menu" ref={ref} onKeyDown={onKeyDown}>
      <summary className={summaryClass} aria-label={ariaLabel}>{label}{summaryClass === 'btn' && <> <span aria-hidden="true">▾</span></>}</summary>
      <div className="menu-list" role="menu">
        {items.map((it) => (
          <button key={it.label} type="button" role="menuitem" title={it.title} className={it.danger ? 'danger' : undefined}
            onClick={() => { if (ref.current) ref.current.open = false; it.onClick(); }}>{it.label}</button>
        ))}
      </div>
    </details>
  );
}

/** Confirmación dentro de la página (sin diálogos del navegador). */
export function ConfirmButton({ label, confirmLabel, onConfirm, className = 'btn small danger', confirmClass = 'btn small danger', ariaLabel }: {
  label: string; confirmLabel: string; onConfirm: () => void; className?: string; confirmClass?: string; ariaLabel?: string;
}) {
  const [asking, setAsking] = useState(false);
  const ask = useRef<HTMLButtonElement>(null), answer = useRef<HTMLSpanElement>(null);
  const wasAsking = useRef(false);
  // El botón pulsado desaparece: sin esto, con teclado el foco vuelve al inicio de la página. Al preguntar pasa al grupo
  // y no a "Confirmar", para que mantener Enter no confirme por accidente.
  useEffect(() => {
    if (asking) answer.current?.focus(); else if (wasAsking.current) ask.current?.focus();
    wasAsking.current = asking;
  }, [asking]);
  if (!asking) return <button ref={ask} type="button" className={className} aria-label={ariaLabel} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="row" ref={answer} tabIndex={-1} role="group" aria-label={`¿Confirmar? ${ariaLabel ?? label}`}>
      <button type="button" className={confirmClass} onClick={() => { setAsking(false); onConfirm(); }}>{confirmLabel}</button>
      <button type="button" className="btn small ghost" onClick={() => setAsking(false)}>Cancelar</button>
    </span>
  );
}
