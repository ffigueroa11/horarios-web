import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isStale, needsBackup, useCurrent, useProjects } from './store/projects';
import { stepsDone, validate, type Issue, type Step } from './domain/validate';
import { ProyectosPage } from './pages/ProyectosPage';
import { JornadaPage } from './pages/JornadaPage';
import { CursosPage } from './pages/CursosPage';
import { AsignaturasPage } from './pages/AsignaturasPage';
import { ProfesoresPage } from './pages/ProfesoresPage';
import { CargaPage } from './pages/CargaPage';
import { ElectivosPage } from './pages/ElectivosPage';
import { ReglasPage } from './pages/ReglasPage';
import { GenerarPage } from './pages/GenerarPage';
import { HorarioPage } from './pages/HorarioPage';
import { LibresPage } from './pages/LibresPage';
import { AcercaPage } from './pages/AcercaPage';
import { HealthNotices } from './ui/HealthNotices';
import { ImportReportCard } from './ui/ImportReportCard';
import { AppFooter } from './ui/AppFooter';
import { downloadBackup } from './ui/backup';
import { SyncStatus } from './ui/SyncStatus';
import { UndoControls } from './ui/UndoControls';
import { SidebarAccount } from './ui/AccountCard';

export type Route = Step | 'generar' | 'horario' | 'libres' | 'proyectos' | 'acerca';

const STEPS: { phase: string; items: { id: Route; label: string }[] }[] = [
  { phase: 'Datos del colegio', items: [
    { id: 'jornada', label: 'Jornada' },
    { id: 'cursos', label: 'Cursos' },
    { id: 'asignaturas', label: 'Asignaturas y salas' },
    { id: 'profesores', label: 'Profesores' },
    { id: 'carga', label: 'Carga académica' },
    { id: 'electivos', label: 'Electivos' },
  ] },
  { phase: 'Reglas', items: [{ id: 'reglas', label: 'Preferencias' }] },
  { phase: 'Horario', items: [{ id: 'generar', label: 'Generar' }, { id: 'horario', label: 'Ver y ajustar' }] },
];
const ALL = STEPS.flatMap((s) => s.items.map((i) => i.id));
/** Consultas para usar durante el año. No son pasos: no llevan número ni cuentan en "5/9". */
const DAILY: { id: Route; label: string }[] = [{ id: 'libres', label: 'Profesores libres' }];
const TITLES: Partial<Record<Route, string>> = {
  ...Object.fromEntries([...STEPS.flatMap((s) => s.items), ...DAILY].map((i) => [i.id, i.label])),
  salas: 'Asignaturas y salas', acerca: 'Acerca de',
};

function useHashRoute(): [Route, (r: Route) => void] {
  const read = () => {
    const h = location.hash.slice(1) as Route;
    return ALL.includes(h) || DAILY.some((i) => i.id === h) || h === 'proyectos' || h === 'acerca' || h === 'salas' ? h : 'jornada';
  };
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return [route, (r) => { location.hash = r; }];
}

export default function App() {
  const hydrated = useProjects((s) => s.hydrated);
  const project = useCurrent();
  const select = useProjects((s) => s.select);
  const [route, go] = useHashRoute();
  // Un error aquí no debe impedir abrir la app: corre antes de elegir la pantalla y el horario actual queda guardado.
  const issues = useMemo<Issue[]>(() => {
    if (!project) return [];
    try {
      return validate(project);
    } catch (e) {
      console.error('Horarios Web:', e);
      return [{ level: 'error', step: 'jornada', message: `No se pudieron revisar los datos de este horario (${(e as Error).message}). Descarga un respaldo y avisa del problema.` }];
    }
  }, [project]);

  const [menuOpen, setMenuOpen] = useState(false);
  // Al cambiar de pantalla, el foco pasa al contenido: con teclado o lector de pantalla se sigue desde ahí y no desde el
  // menú, que además puede haberse cerrado. Al abrir la app no se mueve.
  const mainRef = useRef<HTMLElement>(null);
  const shownRoute = useRef(route);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (shownRoute.current !== route) mainRef.current?.focus({ preventScroll: true });
    shownRoute.current = route;
  }, [route]);
  const title = project && route !== 'proyectos' ? TITLES[route] : undefined;
  useEffect(() => { document.title = title ? `${title} · Horarios Web` : 'Horarios Web'; }, [title]);

  if (!hydrated) return <div className="welcome"><p className="muted">Cargando…</p></div>;
  if (route === 'acerca') return <><HealthNotices /><AcercaPage back={() => history.length > 1 ? history.back() : go(project ? 'jornada' : 'proyectos')} /></>;
  if (!project || route === 'proyectos') return <><HealthNotices /><ProyectosPage onOpen={() => go('jornada')} /></>;

  const count = (step: Route) => issues.filter((i) => i.step === step);
  const badge = (step: Route): ReactNode => {
    const list = count(step);
    if (list.some((i) => i.level === 'error')) return <span className="badge bad">{list.filter((i) => i.level === 'error').length}</span>;
    if (list.length) return <span className="badge warn">{list.length}</span>;
    if (step === 'cursos') return <span className="badge">{project.courses.length}</span>;
    if (step === 'profesores') return <span className="badge">{project.teachers.length}</span>;
    return null;
  };
  // Estado de cada paso en el menú: ✓ si ya tiene lo necesario, en rojo si tiene errores. Electivos y Preferencias son
  // opcionales: no quedan "pendientes".
  const done: Partial<Record<Route, boolean>> = {
    ...stepsDone(project),
    generar: !!project.timetable && !isStale(project),
    horario: !!project.timetable,
  };
  const stepState = (step: Route) => (count(step).some((i) => i.level === 'error') ? 'error' : done[step] ? 'done' : '');
  const next = ALL[ALL.indexOf(route === 'salas' ? 'asignaturas' : route) + 1];
  const nextLabel = STEPS.flatMap((ph) => ph.items).find((it) => it.id === next)?.label;

  let page: ReactNode;
  switch (route) {
    case 'jornada': page = <JornadaPage />; break;
    case 'cursos': page = <CursosPage />; break;
    case 'asignaturas': case 'salas': page = <AsignaturasPage />; break;
    case 'profesores': page = <ProfesoresPage />; break;
    case 'carga': page = <CargaPage />; break;
    case 'electivos': page = <ElectivosPage />; break;
    case 'reglas': page = <ReglasPage />; break;
    case 'generar': page = <GenerarPage issues={issues} go={go} />; break;
    case 'horario': page = <HorarioPage go={go} />; break;
    case 'libres': page = <LibresPage go={go} />; break;
  }

  let n = 0;
  const stepIndex = ALL.indexOf(route === 'salas' ? 'asignaturas' : route);
  const stepLabel = STEPS.flatMap((ph) => ph.items).find((it) => it.id === ALL[stepIndex])?.label;
  return (
    <div className="app">
      {/* Un botón y no un enlace: el hash de la URL elige la pantalla. */}
      <button type="button" className="btn skip-link no-print" onClick={() => mainRef.current?.focus()}>Saltar al contenido</button>
      <aside className={`side no-print${menuOpen ? ' open' : ''}`}>
        <div className="side-top">
          <a className="brand" href="#proyectos" title="Ir al inicio" onClick={() => select(null)}><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />Horarios Web</a>
          {/* Solo en pantallas angostas: el menú completo ocupaba toda la primera pantalla del teléfono. */}
          <button type="button" className="btn small menu-toggle" aria-expanded={menuOpen} aria-controls="side-menu" onClick={() => setMenuOpen((o) => !o)}>
            {stepIndex >= 0 ? `${stepIndex + 1}/${ALL.length} · ${stepLabel}` : TITLES[route] ?? 'Menú'} <span aria-hidden="true">{menuOpen ? '▴' : '▾'}</span>
          </button>
        </div>
        {/* Elegir un paso cierra el menú desplegado (en el teléfono). */}
        <div className="side-menu" id="side-menu" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setMenuOpen(false); }}>
        <div className="project-switch">
          <span className="small muted">Horario {project.year}</span>
          <span className="name">{project.name}</span>
          <UndoControls />
          <SyncStatus />
        </div>
        <nav aria-label="Pasos">
          <ul className="steps">
            <li className="home">
              <a href="#proyectos" title="Tus horarios y tu cuenta" onClick={() => select(null)}>
                <span className="num" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></svg>
                </span>Inicio
              </a>
            </li>
            {STEPS.map((ph) => [
              <li key={ph.phase} className="phase">{ph.phase}</li>,
              ...ph.items.map((it) => (
                <li key={it.id}>
                  <a href={`#${it.id}`} aria-current={route === it.id || (route === 'salas' && it.id === 'asignaturas') ? 'page' : undefined}>
                    {(() => {
                      const num = ++n, state = stepState(it.id);
                      return <span className={`num ${state}`} aria-hidden="true">{state === 'done' ? '✓' : num}</span>;
                    })()}
                    {it.label}
                    {stepState(it.id) === 'done' && <span className="sr-only"> (listo)</span>}
                    {badge(it.id === 'asignaturas' ? 'asignaturas' : it.id)}
                  </a>
                </li>
              )),
            ])}
            <li className="phase">Uso diario</li>
            {DAILY.map((it) => (
              <li key={it.id}>
                <a href={`#${it.id}`} aria-current={route === it.id ? 'page' : undefined}><span className="num" aria-hidden="true">?</span>{it.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="foot">
          <SidebarAccount />
          <button type="button" className={`btn small ${needsBackup(project) ? 'warn' : 'ghost'}`} onClick={() => downloadBackup([project])}
            title={project.backupAt ? `Último respaldo: ${new Date(project.backupAt).toLocaleString('es-CL')}` : 'Aún no hay respaldos de este horario'}>
            {needsBackup(project) ? 'Descargar respaldo (pendiente)' : 'Descargar respaldo'}
          </button>
          <AppFooter compact />
        </div>
        </div>
      </aside>
      <main className="main" ref={mainRef} tabIndex={-1}>
        <HealthNotices /><ImportReportCard />
        {page}
        {/* Paso siguiente al terminar la pantalla. En Generar el siguiente paso ya lo ofrece el resultado. */}
        {next && stepIndex >= 0 && route !== 'generar' && route !== 'horario' && (
          <div className="next-step no-print"><a className="btn primary" href={`#${next}`}>Siguiente: {nextLabel} →</a></div>
        )}
      </main>
    </div>
  );
}
