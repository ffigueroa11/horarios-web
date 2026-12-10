// Auditoría automática de accesibilidad (WCAG 2.1 A y AA) en todas las pantallas, con axe. Falla con los problemas
// graves o críticos; los menores se informan en la salida. No reemplaza probar con teclado y lector de pantalla.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function audit(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const minor = violations.filter((v) => v.impact !== 'serious' && v.impact !== 'critical');
  if (minor.length) console.log(`${where}: ${minor.map((v) => `${v.id} (${v.nodes.length})`).join(', ')}`);
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${where}: ${v.id} — ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const scheme of ['light', 'dark'] as const) {
  test(`accesibilidad de todas las pantallas (${scheme === 'light' ? 'modo claro' : 'modo oscuro'})`, async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium', 'axe da el mismo resultado en todos los navegadores');
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() => { Math.random = () => 0.5; });
    const found: string[] = [];
    await page.goto('./');
    found.push(...await audit(page, 'Inicio'));
    await page.getByRole('button', { name: 'Probar con un liceo de ejemplo' }).click();
    for (const step of ['jornada', 'cursos', 'asignaturas', 'profesores', 'carga', 'electivos', 'reglas', 'generar']) {
      await page.locator(`.side .steps a[href="#${step}"]`).click();
      await expect(page.locator('main h1')).toBeVisible();
      found.push(...await audit(page, step));
    }
    await page.getByRole('button', { name: /^Generar (horario|de nuevo)$/ }).last().click();
    await expect(page.locator('.notice.ok', { hasText: 'Horario generado' })).toBeVisible({ timeout: 200_000 });
    found.push(...await audit(page, 'generar (resultado)'));
    await page.getByRole('button', { name: 'Ver horario' }).click();
    await expect(page.locator('.card td.lesson').first()).toBeVisible();
    found.push(...await audit(page, 'horario'));
    await page.locator('.card td.lesson').first().click();
    await expect(page.locator('.selbar')).toBeVisible();
    found.push(...await audit(page, 'horario con un bloque seleccionado'));
    await page.getByRole('button', { name: /^Ver destinos/ }).click();
    await page.locator('.destinations li').first().getByRole('button').click();
    found.push(...await audit(page, 'destinos, con uno por confirmar'));
    await page.keyboard.press('Escape');
    await page.locator('summary', { hasText: 'Exportar' }).click();
    found.push(...await audit(page, 'menú Exportar'));
    await page.getByRole('menuitem', { name: 'Calendario (.ics)' }).click();
    await page.getByLabel('Desde').fill('2027-05-21');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.getByRole('button', { name: 'Descargar calendario (.ics)' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    found.push(...await audit(page, 'calendario, con errores'));
    await page.locator('.side .steps a[href="#libres"]').click();
    await expect(page.locator('table.free-list').first()).toBeVisible();
    found.push(...await audit(page, 'profesores libres'));
    // En pantallas angostas cambian la disposición y los textos visibles.
    await page.setViewportSize({ width: 390, height: 800 });
    found.push(...await audit(page, 'profesores libres (angosta)'));
    await page.goto('./#horario');
    await page.locator('.card td.lesson').first().click();
    await page.getByRole('button', { name: /^Ver destinos/ }).click();
    found.push(...await audit(page, 'destinos (angosta)'));
    expect(found).toEqual([]);
  });
}
