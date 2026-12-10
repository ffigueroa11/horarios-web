# Plan de implementación

Fecha de referencia: 10 de diciembre de 2026. Base: `b34c874` (27 de noviembre).
Este archivo centraliza la planificación futura; [mejoras.md](mejoras.md), [revision-arquitectura.md](revision-arquitectura.md)
e [ia.md](ia.md) mantienen sus hallazgos, resultados y diseños históricos.

## Principios

- Mantener FET, WebAssembly, arquitectura local-first, AGPL y funcionamiento sin servidor de cálculo.
- No romper los proyectos existentes ni sus respaldos. Las migraciones se prueban cuando cambia el esquema.
- Validación y operaciones deterministas en el dominio; la IA, si se incorpora, solo interpreta o explica.
- No enviar datos académicos sin autorización explícita. Las pruebas no usan datos reales identificables.
- Una rama y PR por entrega; no integrar si CI falla. Cualquier cambio de configuración externa se revisa por separado.

## Pendientes de fases anteriores

- **Fase 1 y hotfix:** completar a mano en el alojamiento el inicio de sesión con Google y con correo, y la sincronización
  entre dos navegadores. El 10 de diciembre se comprobó en producción, sin cuenta y en Chromium, Firefox y WebKit, que
  con Firebase 13.4.0 y la CSP actual se abre la ventana de Google y que el acceso con correo llega a Firebase (rechaza
  una clave falsa con el mensaje correcto). Falta entrar con una cuenta real y sincronizar.
- **Accesibilidad (T9):** probar a mano con un lector de pantalla (NVDA o VoiceOver).
- **Fase 3:** importar un `.ics` en Google Calendar, Outlook y un teléfono, y volver a importarlo corregido. El contenido
  se contrastó con un lector ajeno al proyecto (ical.js): 256 calendarios en cuatro zonas horarias, con las horas
  correctas antes y después del cambio de hora y sin clases en los días excluidos.

La medición de los 15 s por alternativa (fase 2) se hizo el 10 de diciembre: [resultados](mejoras.md#mediciones-con-archivos-reales).

## Fases

| Fase | Entrega | Estado |
|---|---|---|
| 0 | Saneamiento técnico y documentación | Completada (PR #13) |
| 1 | Seguridad y persistencia | Integrada (PR #14); pendiente la validación en el alojamiento |
| 2 | Diagnóstico avanzado de generación (F3) | Integrada (PR #17), con la CI aprobada; medida con los `.fet` reales |
| — | Hotfix: Firebase 13.4.0 con dependencias coherentes | Integrado (PR #15) |
| 3 | Herramientas de uso diario (F13, F14) | Integrada (PR #19), con la CI aprobada y publicada; pendiente importar el `.ics` en aplicaciones reales |
| 4 | Ampliación del modelo académico | En curso: F8 implementada en `fase-4/reglas-individuales`; las demás, según demanda |
| 5 | Asistencia opcional con IA | Pendiente, según resultados |

### Fase 0: saneamiento

- Actualizar documentación de CSP, precaché, deshacer y hoja de ruta.
- Centralizar la interpretación de claves de actividad en `parseActivityKey`.
- Generar nuevos IDs de 128 bits, sin cambiar los antiguos ni la versión del respaldo.
- Cierre: CI completa en verde y revisión del PR.

### Fase 1: seguridad y persistencia

- Configurar protección de main y comprobaciones obligatorias en GitHub.
- Reglas y adaptador de Firebase cubiertos por `npm run test:firestore`, incluido en CI con el emulador local.
- Guardado entre pestañas e historial con transacciones IndexedDB. Las pruebas cubren concurrencia, fallos de
  escritura y recuperación. Playwright abre dos pestañas y comprueba los horarios después de recargar.
- CSP compartida entre Vercel, vista previa y el build alternativo. Playwright verifica la generación.
  Pendiente en el alojamiento de validación: inicio de sesión con Google y correo, y sincronización entre dos navegadores.
- Cierre: pruebas de concurrencia, reglas y compatibilidad, CI en verde, revisión de configuración externa.

Verificación local del 26 de noviembre: lint, tipos y build correctos, 148 pruebas aprobadas en la suite general
y 3 con Auth y Firestore. Playwright pasó 48 casos en los cuatro perfiles. El cierre sigue pendiente de la CI remota,
la revisión de protección de rama y la validación en el alojamiento.

### Fase 2: diagnóstico avanzado (F3)

- `domain/diagnose.ts`: hallazgos deterministas sobre disponibilidad, carga, restricciones y fijados.
- `domain/relax.ts` y `store/relax.ts`: variantes independientes, cancelables, con presupuesto acotado y semilla fija.
- Mostrar solución encontrada, imposible según FET o intento sin resolver; nunca presentar timeout como demostración de imposibilidad.
- No alterar ni guardar el proyecto original al experimentar. El usuario confirma cualquier cambio.
- Cierre: pruebas unitarias, integración con FET, fixture difícil y E2E.

Implementado el 26 de noviembre:

- `domain/diagnose.ts` cuenta horas, bloques seguidos (⌊L/k⌋ por tramo libre), días con máximo de días y fijados,
  repartir en días (condición de Hall por duración), bloques permitidos, salas y el horario común de clases en
  paralelo y electivos. Lo demostrado es una condición necesaria incumplida; lo demás es hipótesis. Las pruebas
  comprueban que no hay hallazgos demostrados en el ejemplo, en el colegio sintético ni en los dos reales anonimizados.
- `domain/relax.ts` define 12 tipos de cambio cerrados; `store/relax.ts` los evalúa uno a la vez con la semilla
  20261126, 15 s por defecto (hasta 120 s al reintentar), máximo 12 variantes, un Worker por variante y `engineLock`
  compartido con la generación. Nada se guarda; aplicar pasa por `update()` tras confirmar y genera con la misma semilla.
- Con el motor: el colegio difícil, que agota el tiempo sin cambios, se resuelve en menos de 2 s al liberar sus 293
  fijados. Una franja sin horario común, que el motor solo agota, se demuestra imposible antes de generar.
- Verificación local: lint, tipos y build correctos; 173 pruebas aprobadas (7 omitidas); Playwright 53 aprobadas en
  los cuatro perfiles. `npm run test:firestore` no se ejecutó en local por falta de Java 21; queda a cargo de CI.

Estado al 26 de noviembre: la rama incorpora `main` con el hotfix de Firebase (PR #15), sin conflictos. Verificación
después de incorporarlo: lint, tipos y build correctos; 174 pruebas aprobadas (7 omitidas), incluida la de versiones de
Firebase; Playwright 53 aprobadas en los cuatro perfiles.

Integrada en `main` el 27 de noviembre con el PR #17 (`b34c874`). Los cinco trabajos de CI pasaron, incluido
`test:firestore`, y Vercel publicó la versión.

### Hotfix de Firebase

El PR #12 de Dependabot (firebase 13.2.0 → 13.4.0 y otras ocho actualizaciones) no compila en Vercel:
`"_setTrustedScriptSrc" is not exported by "@firebase/app"`. `main` no está afectado. firebase 13.4.0 fija
`@firebase/app` 0.16.7, pero los demás módulos lo piden como dependencia par `0.x` y npm deja la 0.16.5 en la raíz.

- `hotfix/firebase-build` (desde `main`): firebase `^13.4.0` con `npm dedupe` (una sola `@firebase/app` 0.16.7) y
  `src/cloud/firebaseVersions.test.ts`, que falla si un lockfile vuelve a mezclar versiones.
- Verificación local: lint, tipos y build correctos; 149 pruebas aprobadas (7 omitidas); Playwright 48 aprobadas en los
  cuatro perfiles; `npm audit --omit=dev` sin vulnerabilidades. La vista previa de Vercel de la rama compila.
- Integrado en `main` con el PR #15 e incorporado a la fase 2. Dependabot reemplazó el PR #12 por el #16, sin Firebase.
  Queda probar a mano el inicio de sesión y la sincronización en el alojamiento.

### Fase 3: uso diario

- F13: consulta de profesores libres y búsqueda de movimientos válidos (relocate).
- F14: exportación individual y calendario ICS; definir fechas y zona horaria antes de implementar.
- Revisar navegación por teclado y lector de pantalla, además de axe.
- Cierre: casos reales anonimizados, pruebas de reglas y navegación accesible.

Implementado el 10 de diciembre:

- **F13**, `domain/libres.ts` y la pantalla "Profesores libres": separa libre, en clases, no disponible, con restricciones
  del colegio y por confirmar. Con el horario incompleto o desactualizado no afirma que alguien esté libre, y advierte
  que libre no es autorización para reemplazar.
- **Destinos**, `domain/relocate.ts` y "Ver destinos" en Ver y ajustar: los mismos lugares válidos de la grilla, ordenados
  por impacto y con confirmación.
- **F14**, `domain/ics.ts`: calendario por profesor o curso, con período, zona horaria y días sin clases que escribe el
  usuario. El PDF usa la impresión del navegador, con el nombre de la persona y la fecha del horario. Se agregó
  `Project.calendar`, opcional, sin cambiar la versión de los respaldos.
- **Accesibilidad:** grillas con flechas, foco al cambiar de pantalla, confirmaciones y menús con teclado, y axe en las
  pantallas nuevas (claro, oscuro y angosta).
- Sin dependencias nuevas ni cambios en el motor, la CSP, las reglas de Firestore o `cloud/`.
- Verificación local: lint, tipos y build correctos; 202 pruebas aprobadas (7 omitidas); Playwright 78 aprobadas en los cuatro
  perfiles. `npm run test:firestore` no se ejecutó en local por falta de Java 21; queda a cargo de CI.

Integrada en `main` el 10 de diciembre con el PR #19 (`47a4008`). Los cinco trabajos de CI pasaron, incluido
`test:firestore`, y Vercel publicó la versión.

Fuera de esta fase: descargar los calendarios de todos los profesores de una vez, registrar reemplazos y liberar a un
docente en un horario completo (IA4 en [ia.md](ia.md)).

### Fase 4: modelo académico

- F8: reglas individuales; F12: emparejamiento explícito de paralelos.
- F7: codocencia; F9: actividades sin curso; F10: salas avanzadas; F11: continuidad de clases.
- Priorizar según demanda de colegios; cada cambio de esquema requiere migración, respaldos, importación/exportación FET, validación y ajuste manual.
- Cierre por funcionalidad: pruebas de migración, generación, ajuste manual e importación.

**F8, implementada el 10 de diciembre:**

- Profesores: ventanas por día y por semana, y horas diarias. Cursos: sin horas libres, primer bloque y horas diarias.
  El valor propio reemplaza al general y siempre es obligatorio ([reglas](arquitectura.md#límites-propios-de-un-profesor-o-curso)).
- Lo usan la exportación, la importación, la revisión previa, el ajuste manual, los profesores libres, el diagnóstico y
  las alternativas, que pueden cambiar solo el límite de una persona o curso.
- Campos opcionales, sin cambiar la versión de los datos ni de los respaldos.
- De paso se corrigió el diagnóstico: con bloques permitidos obligatorios, sumaba las clases sin profesor de distintos
  cursos como si no pudieran ir a la misma hora, y podía dar por demostrada una imposibilidad falsa.
- Verificación local: lint, tipos y build correctos; 223 pruebas aprobadas (7 omitidas); Playwright 86 aprobadas en los cuatro
  perfiles. `npm run test:firestore` no se ejecutó en local por falta de Java 21; queda a cargo de CI.
- Fuera de esta entrega: límites por grupo o división, disponibilidad propia de un curso y aplicar un límite a varios
  profesores a la vez.

### Fase 5: asistencia con IA

- Reutilizar las funciones deterministas de fases 2 y 3.
- Implementar primero Puente con anonimización, vista previa y respuestas estructuradas validadas.
- Luego parches de lenguaje natural y recetas de planillas; evaluar claves propias y modelos locales solo si hay demanda.
- Confirmar condiciones, costos y privacidad de proveedores antes de activarlos; nunca prometer disponibilidad gratuita permanente.
- Cierre: pruebas de anonimización y operaciones, proveedores simulados en CI, consentimiento y funcionamiento sin IA.

## Verificación de cada entrega

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run test:firestore  # requiere Java 21
npm run build
npx playwright install
npm run e2e
```

El workflow de CI realiza lint, pruebas de dominio y persistencia, integración con los emuladores de Auth y Firestore,
build y Playwright en Chromium, Firefox, WebKit y móvil.
La fase 0 no requiere cambios en el esquema. F4 (múltiples semillas) permanece diferida hasta tener evidencia de beneficio.
Las estimaciones se revisan al comenzar cada fase; no son compromisos de calendario.
