# Guía de uso

Para quienes arman el horario de un colegio. No necesitas conocimientos técnicos ni instalar nada: basta un navegador
actualizado en un computador.

> **Importante:** sin una cuenta, tus datos se guardan solo en el navegador que estás usando. Si borras los datos de
> navegación o cambias de computador, no estarán ahí. **Descarga un respaldo cada vez que avances bastante**, o usa una
> [cuenta](#cuenta-opcional), si este sitio la ofrece.

## Antes de empezar

Conviene tener a mano:

- El horario de la jornada: bloques, recreos y almuerzo.
- La lista de cursos y sus divisiones, si las hay (por ejemplo, Inglés por nivel).
- Qué profesor dicta cada asignatura en cada curso, y cuántas horas tiene.
- Cuándo no puede venir cada profesor.

Para conocer la aplicación sin ingresar nada, elige **Probar con un liceo de ejemplo**.

En un horario nuevo, la Jornada muestra una lista de **primeros pasos** con lo que falta para generar. En el menú, cada paso que ya tiene lo necesario se marca con ✓, y en rojo si tiene algo por corregir. Al final de cada
pantalla, **Siguiente** lleva al paso que sigue.

Si te equivocas, **↶ Deshacer** (en el menú, o Ctrl+Z fuera de un campo de texto) revierte el último cambio: eliminar,
editar, mover o fijar un bloque. **↷ Rehacer** (Ctrl+Y) lo vuelve a aplicar. Generar un horario no se deshace. Si
eliminas un horario completo, puedes recuperarlo con **Deshacer** en la pantalla de inicio.

## Paso a paso

### 1. Jornada

Define el nombre del horario, el colegio, el año y si hay clases de lunes a viernes o de lunes a sábado.

- **Bloques del día:** cada tramo tiene nombre, horario y tipo (Clase, Recreo o Almuerzo). Una clase de 2 horas nunca
  queda cortada por un recreo.
- **Tramos sin clases:** haz clic en los bloques que no se usan en un día específico, como la tarde del viernes.

### 2. Cursos

Elige el nivel y escribe las letras (`A, B, C`) para crear varios cursos de una vez.

Una **división** separa a los alumnos de un curso para algunas asignaturas. Cada alumno queda en un grupo de cada
división. Si marcas **Clases de los grupos en paralelo**, sus clases van a la misma hora. Se emparejan según el orden de
la carga: la primera asignatura de un grupo con la primera del otro, y así sucesivamente, por lo que deben tener los
mismos bloques.

> Eliminar un curso también elimina su carga. La app pide confirmar e indica cuántas clases se
> pierden. Puedes usar **Deshacer** mientras el historial de edición siga disponible en la pestaña. Descarga un respaldo antes de hacer cambios grandes.

### 3. Asignaturas y salas

**Agregar asignaturas comunes** crea las habituales de una vez. Cada asignatura tiene color y sigla, que se ven en el
horario.

Registra solo las **salas especiales**, las que se comparten entre cursos, como el gimnasio o un laboratorio. Una sala
indicada en una asignatura evita que dos cursos la usen al mismo tiempo.

> Eliminar una asignatura también la quita de la carga de todos los cursos y de los electivos. La app pide confirmar.
> Puedes usar **Deshacer** mientras el historial de edición siga disponible en la pestaña.

### 4. Profesores

Para cada docente:

- **Horas de contrato:** solo sirven para avisar sobrecarga; no limitan el horario.
- **Máximo de días por semana:** sí limita el horario.
- **Disponibilidad:** haz clic en los bloques en que **no** puede hacer clases, o en el nombre del día para marcarlo
  completo.

Marca solo lo que de verdad es una restricción: cuanta menos disponibilidad haya, más difícil es encontrar un horario.

### 5. Carga académica

Para cada curso, indica la asignatura, el profesor y los bloques. Los bloques se escriben como sumas:

| Escribes | Significa |
|---|---|
| `2+2+2` | 6 horas en tres clases de 2 horas |
| `3+1` | 4 horas: una clase de 3 y una de 1 |
| `1` | Una hora suelta |

Para ahorrar tiempo:

- **Copiar carga desde…** trae la carga de otro curso del mismo nivel.
- **Importar desde Excel** acepta un `.xlsx`, un `.csv` o celdas pegadas, y hay una plantilla descargable. Las columnas
  son Curso, Asignatura, Profesor, Horas (`6` o `2+2+2`) y Grupo (opcional). Crea lo que falte y muestra los errores por
  fila antes de importar.

### 6. Electivos

Una **franja** reúne alumnos de varios cursos en opciones que se dictan a la misma hora, como el plan diferenciado de
3° y 4° Medio. Elige los cursos, los bloques y las opciones, cada una con su asignatura y su profesor.

Un mismo profesor no puede dictar dos opciones de una franja, porque van a la misma hora. Tampoco pueden usar la misma
sala especial.

Si los electivos son de un solo curso, también puedes usar una división.

### 7. Preferencias

| Regla | ¿Se puede dejar como preferible? |
|---|---|
| Repartir cada asignatura en días distintos | Sí |
| Bloques permitidos por asignatura | Sí |
| Cursos sin horas libres entre clases | No |
| Todos los días empiezan en el primer bloque | No |
| Máximo de horas diarias de cursos y profesores | No |
| Máximo de ventanas de profesores | No |
| Consejo de profesores | No: esos bloques siempre quedan reservados |

- **Obligatoria:** se cumple siempre. Si no se puede cumplir, no habrá horario.
- **Preferible:** se cumple en lo posible.

Una **ventana** es una hora libre de un profesor entre dos clases del mismo día. Limitarlas mucho hace bastante más
difícil encontrar un horario: **empieza con límites holgados y ajústalos después.**

**Excepciones.** Si un profesor o un curso necesita un límite distinto, no cambies el de todos: en **Profesores** ›
"Ventanas y horas diarias", o en **Cursos** › "Reglas generales", elige un valor propio. Por ejemplo, permitir más
ventanas a quien tiene pocas horas, o que un curso entre más tarde. El valor propio **reemplaza** al general para esa
persona o curso, aunque sea más amplio, y siempre es obligatorio. Con "General" vuelve a seguir a los demás.
Preferencias muestra quiénes tienen valores propios.

### 8. Generar

La app revisa los datos y separa lo que hay que **corregir**, que impide generar, de los **avisos**, que no lo impiden.
Cada problema incluye un enlace al paso correspondiente.

Elige el tiempo máximo y presiona **Generar horario**. El cálculo se hace en tu computador y puedes seguir navegando
mientras avanza.

Si alguna regla preferible no se cumplió, el resultado lo dice y lista qué clases quedaron con más de un bloque el mismo
día o fuera de los bloques permitidos. El horario es válido igual.

Si la app ya puede demostrar que no existe ningún horario posible, por ejemplo porque los profesores de una franja de
electivos nunca coinciden libres, lo muestra en el **Diagnóstico** antes de generar. Ver
[Cuando no se puede generar](#cuando-no-se-puede-generar).

### 9. Ver y ajustar

Mira el horario por curso, profesor o sala.

- **Seleccionar:** haz clic en un bloque. Abajo aparece una barra que dice cuál es y dónde está.
- **Ver qué se puede hacer:** con un bloque seleccionado, pasa el mouse por la grilla. La barra dice qué pasaría en cada
  lugar: moverlo, intercambiarlo con el bloque que está ahí (y adónde pasa ese bloque), o por qué no se puede.
  En la grilla, los lugares libres donde cabe están en verde, los bloques con los que se puede intercambiar tienen
  borde punteado y ⇄, y lo que no se puede queda atenuado.
- **Mover o intercambiar:** haz clic en el lugar, o arrastra el bloque hasta él. Al arrastrar, la explicación aparece
  junto al cursor.
- **Fijar 📌:** el bloque se mantiene en su lugar al generar de nuevo. Todo bloque que mueves o intercambias queda fijado.
- **Ver destinos:** en la barra, lista todos los lugares adonde puede ir el bloque, empezando por los que menos alteran el
  horario. Cada uno dice si el lugar está libre o con qué se intercambia, y qué cambiaría: preferencias que se dejan de
  cumplir, un profesor que tendría que venir otro día, ventanas o bloques fijados que se moverían. Nada se mueve hasta
  que presionas **Confirmar**, y se puede **Deshacer**.
- **Con el teclado:** recorre la grilla con las flechas (Inicio y Fin van al primer y último día) y elige con Enter. Tab
  sale de la grilla hacia **Ver destinos**.
- **Soltar la selección:** haz clic de nuevo en el bloque, usa **Cancelar** o presiona Esc.
- **En el teléfono:** se ve un día a la vez (elige el día arriba de la grilla). Toca un bloque para seleccionarlo y luego
  un lugar: el primer toque dice qué pasaría y el segundo lo hace. Los pasos del menú se abren con el botón de arriba.

Los movimientos respetan los choques y las reglas obligatorias, pero no impiden incumplir las preferibles: las que no se
cumplen aparecen en un aviso sobre el horario, que se actualiza al mover bloques. Las clases en paralelo se mueven juntas.

**Una buena forma de trabajar:** genera, fija lo que te gusta o lo que debe quedar en un lugar, y genera de nuevo. Los
bloques fijados se mantienen y el resto se reorganiza.

### 10. Imprimir y exportar

**Imprimir** está a la vista; las demás opciones, en el menú **Exportar**.

| Opción | Resultado |
|---|---|
| **Imprimir** | El horario que estás viendo |
| **Guardar como PDF** | Lo mismo: en la ventana de impresión, elige "Guardar como PDF". El archivo ya trae el nombre del profesor o curso |
| **Calendario (.ics)** | El horario de ese profesor o curso para Google Calendar, Outlook o el teléfono |
| **Imprimir todos los cursos** (o profesores, o salas) | Todos los de la vista actual |
| **Excel** | Un listado y una hoja por curso y por profesor |
| **CSV** | El listado, para otras planillas |
| **Archivo .fet** | Los datos para abrir en FET de escritorio |

Para entregar a un profesor solo su horario, elige **Profesores**, su nombre y luego **Guardar como PDF** o
**Calendario (.ics)**.

#### Calendario (.ics)

1. Escribe el primer y el último día de clases. La app no los conoce ni los propone.
2. Agrega los **días sin clases**: feriados, vacaciones o interferiados. Puede ser un día o un rango.
3. Revisa la zona horaria (por defecto, Chile continental). Las clases mantienen su hora al cambiar la hora de invierno o
   verano.
4. En un curso con divisiones o electivos puedes elegir el grupo, para que el calendario traiga solo las clases de esos
   alumnos.
5. **Descargar calendario** y abre el archivo, o impórtalo en tu aplicación.

Las fechas quedan guardadas con el horario para no repetirlas con cada profesor. El archivo se crea en tu equipo: no se
envía a ningún servicio. Si después cambia el horario, descárgalo e impórtalo de nuevo. Cada clase conserva su
identificador, pero que se actualice en vez de duplicarse depende de la aplicación: **impórtalo en un calendario aparte**,
así puedes borrarlo completo y volver a empezar.

### 11. Durante el año: profesores libres

En **Profesores libres** (en el menú, bajo **Uso diario**) elige un día y un bloque. Cada profesor aparece en un grupo:

| Grupo | Qué significa |
|---|---|
| **Libres y disponibles** | Sin clases a esa hora y sin nada registrado que lo impida |
| **Por confirmar** | No aparece con clases, pero el horario está incompleto o los datos cambiaron después de generarlo |
| **Con restricciones del colegio** | Consejo de profesores, máximo de días o de horas diarias, o bloque sin clases |
| **No disponibles** | Marcaron que no pueden a esa hora |
| **Realizando clases** | Qué clase tienen, con qué curso y en qué sala |

También ves sus asignaturas, sus horas de ese día y de la semana, y si tiene clases justo antes o después. Aparecen primero
quienes ya tienen clases ese día.

> **Libre no significa autorizado para reemplazar.** La app no sabe si la persona está en el colegio, si puede dictar esa
> asignatura ni qué permite su contrato. Confírmalo antes de asignar un reemplazo.

La consulta no cambia el horario ni registra reemplazos.

## Cuando no se puede generar

### "Con estas reglas el horario es imposible" o "No se encontró un horario en el tiempo máximo"

Debajo del resultado aparece el **Diagnóstico**. Separa dos tipos de hallazgos:

- **Demostrado** ("Imposible con estos datos"): la app contó horas, bloques seguidos y días y comprobó que ningún
  horario cumple a la vez las reglas obligatorias. Más tiempo de cálculo no lo resuelve: corrige lo que indica.
- **Hipótesis** ("Posibles dificultades"): un profesor, una sala o una franja con poco margen, o una combinación de reglas
  estrictas. Puede explicar el problema, pero no está comprobado.

Cada hallazgo dice qué profesores, cursos y asignaturas afecta, qué hacer y lleva al paso que hay que revisar. Los
marcados **Relacionado con lo pendiente** tocan al bloque que no se pudo ubicar o a los que quedaron sin lugar.

**Evaluar alternativas** prueba con el motor, uno a la vez, cambios de una sola regla: dejar una regla como preferible,
liberar bloques fijados, suponer que un profesor está disponible, subir un máximo. Cada uno se prueba sobre una copia y
con el mismo punto de partida, por unos segundos (puedes elegir 15, 30 o 60). El resultado de cada uno es:

- **Funciona**: con ese cambio el motor encontró un horario completo.
- **No basta**: el motor concluyó que con ese cambio tampoco hay horario.
- **Sin resolver**: se acabó el tiempo. **No significa que el cambio no sirva**: usa **Buscar con más tiempo**.

La evaluación se detiene en el primer cambio que funciona; **Probar las demás** sigue con el resto y **Detener** la
interrumpe. Mientras evalúa no se puede generar. **Tus datos no cambian** hasta que presionas **Aplicar este cambio…** y
lo confirmas; entonces se aplica, se genera con el mismo punto de partida de la evaluación y se puede **Deshacer**. Si
el cambio es suponer que un profesor está disponible, confírmalo antes con esa persona.

Si prefieres revisar a mano, prueba en este orden y genera después de cada cambio:

1. **Vuelve a intentar.** Cada intento sigue un camino distinto.
2. **Aumenta el tiempo máximo.**
3. **Libera bloques fijados** que no sean indispensables.
4. **Relaja lo más exigente:** sube el máximo de ventanas o quita temporalmente "sin horas libres" o "empezar en el
   primer bloque".
5. **Revisa a los profesores más cargados:** compara sus horas asignadas con sus bloques disponibles, y revisa su máximo
   de días.
6. **Revisa las salas especiales** muy usadas, los bloques permitidos y las clases largas.
7. **Revisa franjas y clases en paralelo:** todas sus opciones deben caber a la misma hora.

Ayuda quitar reglas una a una para descubrir cuál lo impide, y luego volver a ponerlas. Para probar sin riesgo, usa
**Duplicar** en la lista de horarios.

El mensaje indica qué bloque no se pudo ubicar y cuántos se alcanzaron a ubicar. Empieza revisando ese bloque: su profesor,
su curso y sus reglas.

Debajo aparece **Hasta dónde se llegó**, cuando el motor deja un intento: la lista de bloques sin ubicar y la grilla de
cada curso o profesor con lo que alcanzó a ubicarse. Sirve para ver dónde falta espacio, pero es solo de consulta: no se
guarda ni reemplaza tu horario actual, y desaparece si cambias los datos.

### "El motor encontró un problema en los datos antes de empezar"

El mensaje viene de FET y usa los nombres de tus cursos, profesores y asignaturas. Si menciona un bloque fijado, puedes
liberarlo con un botón.

### "Los datos cambiaron después de generar este horario"

El horario se generó antes de tu último cambio. Genera de nuevo para actualizarlo.

## Versiones anteriores

Cada vez que generas un horario, y como máximo cada media hora mientras lo editas, se guarda una copia en este navegador.
En el inicio, el menú **⋯** de cada horario tiene **Versiones anteriores**: elige una y **Restaurar como copia**. Se crea
un horario aparte, así que el actual no cambia. Estas copias no reemplazan los respaldos: si borras los datos del
navegador, se pierden.

## Respaldos y cambio de computador

Desde **Inicio**, en el menú lateral, puedes descargar un respaldo de un horario o de todos. La app te avisa si llevas más de una
semana con cambios sin respaldar.

**Para pasar a otro computador:** descarga el respaldo, llévalo y usa **Importar respaldo o archivo FET…**.

**Para el año siguiente:** usa **Duplicar**, ajusta los datos y genera de nuevo.

**Trabaja en una sola pestaña.** Si abres la app en dos, la segunda se actualiza con los cambios de la primera, pero
editar en ambas a la vez puede sobrescribir lo último que hiciste.

## Cuenta (opcional)

Con una cuenta, tus horarios se guardan también en la nube: no se pierden si borras los datos del navegador, y los abres
en otro computador con solo iniciar sesión. Sin cuenta, todo sigue funcionando igual.

1. En la pantalla de inicio, elige **Iniciar sesión o crear cuenta** y luego **Continuar con Google**. Si el navegador
   bloquea la ventana de Google, permite las ventanas emergentes de este sitio.
2. Si prefieres no usar Google, escribe tu correo y una contraseña, elige **Crear cuenta** y abre el enlace que te llega
   por correo. Hasta entonces, tus horarios quedan solo en ese navegador.
3. Si ya tenías horarios sin cuenta, elige **Pasarlos a mi cuenta**.

**Cómo saber si está guardado.** Arriba en el menú lateral, bajo el nombre del horario, verás uno de estos estados:

| Estado | Qué significa |
|---|---|
| Guardado en tu cuenta a las 16:32 | Ya está en la nube. La hora es la de la última subida desde este navegador |
| Cambios por subir… / Guardando en tu cuenta… | Está en este navegador y se sube en unos segundos |
| Sin conexión: se subirá al volver | Está en este navegador y se sube cuando vuelva internet |
| No se pudo guardar en tu cuenta | Está en este navegador, pero no en la nube. Deja el cursor encima para ver el motivo y descarga un respaldo |
| Guardado solo en este navegador | No has iniciado sesión |

Cada cambio se guarda de inmediato en el navegador y se sube unos 5 segundos después de que dejas de editar. Los campos
de texto se guardan al salir del campo. Si intentas cerrar la pestaña con cambios por subir, el navegador te avisa.

**Sin internet** puedes seguir trabajando: los cambios se suben al volver la conexión.

**Cerrar sesión** está en el menú lateral, junto a tu correo, y en la tarjeta **Tu cuenta** de la pantalla de inicio.

**Si editas el mismo horario en dos computadores a la vez,** no se pierde nada: se conservan las dos versiones y la tuya
aparece como una copia con la palabra "conflicto" en el nombre. Compáralas y elimina la que no necesites.

**Al cerrar sesión,** tus horarios se borran de ese navegador y siguen en tu cuenta. Hazlo siempre en un computador
compartido.

**Antes de usarla:** tu correo y tus horarios, con los nombres de los profesores, quedan en Firebase, un servicio de
Google. Confirma que tu colegio lo autoriza. Puedes eliminar tu cuenta y sus horarios desde la pantalla de inicio.

## Partir desde FET de escritorio

Con **Importar respaldo o archivo FET…** puedes abrir un `.fet` de la versión 5 en adelante. Se crea un horario nuevo y
un informe, que se puede descargar, indica qué se traspasó y qué no.

Revisa el informe con calma. No todo tiene equivalente:

- Las actividades fijadas al 100 % quedan fijadas; las demás las ubica el motor al generar, por lo que pueden cambiar.
- Las clases con varios profesores quedan con el primero.
- Las actividades sin curso quedan como "no disponible" si estaban fijadas; si no, se omiten.
- Restricciones como actividades seguidas, fin del día o sala por curso no se traspasan.

## Sin conexión

Una vez que termina la instalación del caché sin conexión, la app puede abrirse, generar horarios, consultar profesores
libres, crear calendarios e importar y exportar Excel sin internet, aunque no hayas usado Excel antes. Si la instalación aún no termina, vuelve a conectarte.

Cuando hay una versión nueva, aparece **Actualizar ahora**.

## ¿Algo no funciona?

Puedes avisar en [el repositorio del proyecto](https://github.com/ffigueroa11/horarios-web/issues), contando qué estabas
haciendo. Los archivos de respaldo contienen los datos de tu colegio y sus profesores, así que no los publiques sin
anonimizarlos.
