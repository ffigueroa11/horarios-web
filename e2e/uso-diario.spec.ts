// Herramientas para usar durante el año: profesores libres, destinos de un bloque, impresión y calendario .ics. Las
// rutas con teclado no usan el mouse en ningún paso que se esté comprobando.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Abre el liceo de ejemplo con su horario generado (semilla fija: siempre el mismo) y queda en Ver y ajustar. */
async function openGenerated(page: Page) {
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto('./');
  await page.getByRole('button', { name: 'Probar con un liceo de ejemplo' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Jornada' })).toBeVisible();
  await page.goto('./#generar');
  await page.getByRole('button', { name: 'Generar horario' }).click();
  await page.getByRole('button', { name: 'Ver horario' }).click({ timeout: 200_000 });
  await expect(page.locator('.card td.lesson').first()).toBeVisible();
}

const day = (page: Page) => page.getByRole('combobox', { name: 'Día', exact: true });
const block = (page: Page) => page.getByRole('combobox', { name: 'Bloque', exact: true });
const names = (page: Page, group: string) => page.getByRole('table', { name: group }).getByRole('rowheader');
const focusedCell = (page: Page) => page.evaluate(() => {
  const td = document.activeElement?.closest<HTMLElement>('td[data-col]');
  return td ? `${td.dataset.col}:${td.dataset.row}` : null;
});

async function openCalendar(page: Page) {
  await page.locator('summary', { hasText: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: 'Calendario (.ics)' }).click();
  await expect(page.getByRole('heading', { name: /^Calendario de / })).toBeFocused();
}
async function downloadCalendar(page: Page) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar calendario (.ics)' }).click()]);
  return { name: file.suggestedFilename(), text: readFileSync((await file.path())!, 'utf8') };
}

test('profesores libres: coincide con el horario, advierte sobre reemplazos y no cambia nada', async ({ page }) => {
  await openGenerated(page);
  await page.goto('./#libres');
  await expect(page.getByRole('heading', { level: 1, name: 'Profesores libres' })).toBeVisible();
  await expect(page).toHaveTitle('Profesores libres · Horarios Web');
  await day(page).selectOption({ label: 'Martes' });
  await block(page).selectOption({ label: '4° bloque (10:30–11:15)' });
  await expect(page.getByText('Libre no significa autorizado para reemplazar.')).toBeVisible();
  const free = names(page, 'Libres y disponibles'), busy = names(page, 'Realizando clases');
  await expect(free.first()).toBeVisible();
  const [freeNames, busyNames] = [await free.allInnerTexts(), await busy.allInnerTexts()];
  expect(busyNames.length).toBeGreaterThan(0);
  expect(new Set([...freeNames, ...busyNames]).size).toBe(freeNames.length + busyNames.length);
  await expect(page.locator('.undo-controls button').first()).toBeDisabled(); // consultar no es un cambio

  // En la grilla de un profesor libre ese bloque está vacío; en la de uno en clases, ocupado.
  const at = (label: string) => page.evaluate((x) => {
    const rows = [...document.querySelectorAll<HTMLTableRowElement>('.print-only table.week tbody tr')];
    const row = rows.findIndex((r) => r.querySelector('th')?.textContent?.includes('4° bloque'));
    const col = [...document.querySelectorAll('.print-only table.week thead th')].findIndex((h) => h.textContent?.includes(x)) - 1;
    return [...document.querySelectorAll<HTMLTableCellElement>(`.print-only td[data-col="${col}"]`)]
      .some((td) => Number(td.dataset.row) <= row && row < Number(td.dataset.row) + td.rowSpan && (td.textContent ?? '').trim() !== '');
  }, label);
  await page.goto('./#horario');
  await page.getByRole('button', { name: 'Profesores', exact: true }).click();
  for (const [list, expected] of [[freeNames.slice(0, 3), false], [busyNames.slice(0, 3), true]] as const)
    for (const name of list) {
      await page.getByLabel('Elegir').selectOption({ label: name });
      await expect(page.locator('.print-only h2')).toContainText(name);
      expect(await at('Martes'), name).toBe(expected);
    }
  await expect(page.locator('.notice.warn', { hasText: 'Los datos cambiaron' })).toHaveCount(0);
});

test('profesores libres: sin horario o con datos cambiados no asegura que alguien esté libre', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'igual que en escritorio');
  await page.goto('./');
  await page.getByRole('button', { name: 'Probar con un liceo de ejemplo' }).click();
  await page.goto('./#libres');
  await expect(page.getByText('Todavía no hay un horario generado.').first()).toBeVisible();
  await expect(page.getByText('Nadie está libre con seguridad a esa hora.')).toBeVisible();

  await page.goto('./#generar');
  await page.getByRole('button', { name: 'Generar horario' }).click();
  await expect(page.getByRole('button', { name: 'Ver horario' })).toBeVisible({ timeout: 200_000 });
  await page.goto('./#libres');
  await day(page).selectOption({ label: 'Martes' });
  await expect(names(page, 'Libres y disponibles').first()).toBeVisible();
  await page.goto('./#asignaturas');
  await page.getByLabel('Sigla').first().fill('ZZZ');
  await page.getByLabel('Sigla').first().blur();
  await page.goto('./#libres');
  await day(page).selectOption({ label: 'Martes' });
  await expect(page.locator('.notice.warn', { hasText: 'Los datos cambiaron después de generar' })).toBeVisible();
  await expect(names(page, 'Por confirmar').first()).toBeVisible();
  await expect(page.getByText('Nadie está libre con seguridad a esa hora.')).toBeVisible();
});

test('con teclado: recorrer la grilla, elegir un destino de la lista, confirmarlo y deshacerlo', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'el teclado se prueba en escritorio');
  await openGenerated(page);
  // Un solo lugar de la grilla recibe el Tab, y las flechas recorren los días y los bloques.
  const stops = page.locator('.card table.week td[tabindex="0"], .card table.week button[tabindex="0"]');
  await expect(stops).toHaveCount(1);
  await stops.first().focus();
  expect(await focusedCell(page)).toBe('0:0');
  await page.keyboard.press('ArrowRight');
  expect(await focusedCell(page)).toBe('1:0');
  await page.keyboard.press('ArrowDown');
  expect(await focusedCell(page)).toMatch(/^1:[1-9]/);
  await page.keyboard.press('End');
  expect(await focusedCell(page)).toMatch(/^4:/);
  await page.keyboard.press('Home');
  expect(await focusedCell(page)).toMatch(/^0:/);
  await expect(stops).toHaveCount(1);

  // Enter selecciona; moverse por la grilla dice qué pasaría en cada lugar.
  await page.keyboard.press('Enter');
  await expect(page.locator('.selbar')).toBeVisible();
  await expect(page.locator('.card td[aria-selected="true"]')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.selbar .sel-status')).toContainText(/No se puede:|Clic para/);

  // Después de la grilla, el Tab llega directo a la lista de destinos.
  await page.keyboard.press('Tab');
  const open = page.getByRole('button', { name: /^Ver destinos \(\d+\)$/ });
  await expect(open).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /^Destinos posibles para / })).toBeFocused();
  const move = page.locator('.destinations li').first().getByRole('button');
  await expect(move).toHaveAccessibleName(/^(Mover|Intercambiar): \S+ de \d\d:\d\d a \d\d:\d\d$/);

  // Elegir no aplica: pide confirmar. Cancelar devuelve el foco al mismo botón.
  await page.keyboard.press('Tab'); // Cerrar la lista
  await page.keyboard.press('Tab');
  await expect(move).toBeFocused();
  await page.keyboard.press('Enter');
  const confirm = page.getByRole('button', { name: /^Confirmar (movimiento|intercambio)$/ });
  await expect(confirm).toBeVisible();
  await expect(confirm).not.toBeFocused(); // mantener Enter no confirma
  await expect(page.locator('.badge', { hasText: /^0 fijados$/ })).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter'); // Cancelar
  await expect(move).toBeFocused();

  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Enter');
  const done = page.locator('.notice.ok', { hasText: /Movido|Intercambiados/ });
  await expect(done).toBeFocused();
  await expect(page.locator('.badge', { hasText: /^[1-9]\d* fijados$/ })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.badge', { hasText: /^0 fijados$/ })).toBeVisible();
});

test('con teclado: saltar al contenido, foco al cambiar de pantalla y menú Exportar', async ({ page, browserName }, info) => {
  test.skip(info.project.name === 'movil', 'el teclado se prueba en escritorio');
  await openGenerated(page);
  const main = page.locator('main');
  await expect(main).toBeFocused(); // al pasar de Generar a Ver y ajustar
  await page.getByRole('button', { name: 'Saltar al contenido' }).focus();
  await expect(page.getByRole('button', { name: 'Saltar al contenido' })).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(main).toBeFocused();

  const menu = page.locator('summary', { hasText: 'Exportar' });
  await menu.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitem', { name: 'Archivo .fet' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem').first()).toBeHidden();
  await expect(menu).toBeFocused();

  // El foco se ve: con teclado, el elemento enfocado tiene contorno.
  if (browserName !== 'webkit') { // Safari no recorre todos los controles con Tab por omisión
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe('none');
  }
});

test('con teclado: marcar la disponibilidad de un profesor', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'el teclado se prueba en escritorio');
  await page.goto('./');
  await page.getByRole('button', { name: 'Probar con un liceo de ejemplo' }).click();
  await page.goto('./#profesores');
  const grid = page.getByRole('grid', { name: /no puede hacer clases$/ });
  const off = grid.locator('td[aria-selected="true"]');
  await expect(grid).toBeVisible();
  const before = await off.count();
  await grid.locator('td[tabindex="0"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  expect(await focusedCell(page)).toBe('1:1');
  await page.keyboard.press('Space');
  await expect(off).toHaveCount(before + 1);
  expect(await focusedCell(page)).toBe('1:1'); // marcar no mueve el foco
  await page.keyboard.press('Space');
  await expect(off).toHaveCount(before);
});

test('calendario .ics: pide fechas, respeta los días sin clases, recuerda el período y no usa la red', async ({ page }) => {
  await openGenerated(page);
  const outside: string[] = [];
  page.on('request', (r) => { if (!/^(blob:|data:|http:\/\/localhost:4173)/.test(r.url())) outside.push(r.url()); });
  await page.getByRole('button', { name: 'Profesores', exact: true }).click();
  await page.getByLabel('Elegir').selectOption({ label: 'Valentina Soto' });
  await openCalendar(page);

  // La app no propone fechas: sin ellas no descarga nada y dice qué falta.
  await expect(page.getByLabel('Primer día de clases')).toHaveValue('');
  await page.getByRole('button', { name: 'Descargar calendario (.ics)' }).click();
  await expect(page.getByRole('alert')).toContainText('Indica la fecha de inicio');

  await page.getByLabel('Primer día de clases').fill('2027-03-03');
  await page.getByLabel('Último día de clases').fill('2027-12-03');
  await expect(page.getByLabel('Zona horaria')).toHaveValue('America/Santiago');
  await page.getByLabel('Desde').fill('2027-07-05');
  await page.getByLabel('Hasta').fill('2027-07-16');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Días sin clases agregados' })).toContainText('05-07-2027 al 16-07-2027');
  const { name, text } = await downloadCalendar(page);
  expect(name).toBe('horario-Valentina_Soto.ics');
  const events = text.split('BEGIN:VEVENT').length - 1;
  await expect(page.locator('.notice.ok', { hasText: 'Se descargó el calendario' })).toContainText(`${events} clases por semana`);
  expect(text).toMatch(/^BEGIN:VCALENDAR\r\n/);
  expect(text).toContain('TZID:America/Santiago');
  expect(text).toContain('SUMMARY:Matemática · 1° Medio A');
  expect(text).toMatch(/EXDATE;TZID=America\/Santiago:202707(0[5-9]|1[0-6])T/);

  // El período queda guardado con el horario, sin marcarlo como desactualizado, y sirve para los cursos.
  await expect(page.locator('.notice.warn', { hasText: 'Los datos cambiaron' })).toHaveCount(0);
  // El guardado en IndexedDB es asíncrono: se espera a que el período esté ahí antes de recargar.
  await expect.poll(() => page.evaluate(() => new Promise<string | undefined>((resolve, reject) => {
    const open = indexedDB.open('keyval-store');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const read = open.result.transaction('keyval').objectStore('keyval').get('horarios-web');
      read.onerror = () => reject(read.error);
      read.onsuccess = () => {
        open.result.close();
        const { projects, currentId } = JSON.parse(read.result).state;
        resolve(projects[currentId].calendar?.start);
      };
    };
  }))).toBe('2027-03-03');
  await page.reload();
  await expect(page.locator('.card td.lesson').first()).toBeVisible();
  await page.getByLabel('Elegir').selectOption({ label: '2° Medio A' });
  await openCalendar(page);
  await expect(page.getByLabel('Primer día de clases')).toHaveValue('2027-03-03');
  const all = (await downloadCalendar(page)).text;
  await page.getByLabel('Electivo artístico').selectOption({ label: 'Música' });
  const one = (await downloadCalendar(page)).text;
  expect(all).toContain('SUMMARY:Artes Visuales (Electivo artístico)');
  expect(one).not.toContain('Artes Visuales');
  expect(one).toContain('SUMMARY:Música (Electivo artístico)');
  expect(outside).toEqual([]);
});

test('imprimir o guardar como PDF: solo el horario elegido, con nombre y colores de papel', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'igual que en escritorio');
  await page.addInitScript(() => {
    const w = window as unknown as { printed: string[] };
    w.printed = [];
    window.print = () => { w.printed.push(document.title); dispatchEvent(new Event('afterprint')); };
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await openGenerated(page);
  await page.getByRole('button', { name: 'Profesores', exact: true }).click();
  await page.getByLabel('Elegir').selectOption({ label: 'Valentina Soto' });
  await page.locator('summary', { hasText: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: 'Guardar como PDF' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: string[] }).printed)).toEqual([expect.stringMatching(/^Horario Valentina Soto - Liceo de ejemplo \d{4}$/)]);
  await expect(page).toHaveTitle('Ver y ajustar · Horarios Web');

  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  await expect(page.locator('.print-page')).toHaveCount(1);
  await expect(page.locator('.print-page h2')).toContainText('Valentina Soto');
  await expect(page.locator('.print-page')).toContainText('Horario generado el');
  await expect(page.locator('.side')).toBeHidden();
  expect(await page.locator('.print-page th.time b').first().evaluate((x) => getComputedStyle(x).color)).toBe('rgb(0, 0, 0)');
});

test('sin conexión: profesores libres, destinos y calendario', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'chromium', 'el service worker se prueba en Chromium');
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await openGenerated(page);
  await page.locator('.card td.lesson').first().click();
  await page.getByRole('button', { name: /^Ver destinos/ }).click();
  await expect(page.locator('.destinations li').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await openCalendar(page);
  await page.getByLabel('Primer día de clases').fill('2027-03-03');
  await page.getByLabel('Último día de clases').fill('2027-12-03');
  expect((await downloadCalendar(page)).text).toContain('BEGIN:VEVENT');
  await page.goto('./#libres');
  await day(page).selectOption({ label: 'Martes' });
  await expect(names(page, 'Libres y disponibles').first()).toBeVisible();
  await context.setOffline(false);
});

test('en el celular, las pantallas de uso diario no se desplazan hacia el lado', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'solo móvil');
  await openGenerated(page);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  await page.locator('.card td.lesson').first().tap();
  await page.getByRole('button', { name: /^Ver destinos/ }).tap();
  await expect(page.locator('.destinations li').first()).toBeVisible();
  expect(await fits(), 'destinos').toBe(true);
  await openCalendar(page);
  expect(await fits(), 'calendario').toBe(true);
  await page.goto('./#libres');
  await expect(page.getByRole('heading', { level: 1, name: 'Profesores libres' })).toBeVisible();
  expect(await fits(), 'libres').toBe(true);
});
