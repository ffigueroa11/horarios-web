// Límites propios de un profesor y reglas propias de un curso (F8): se definen en su pantalla, reemplazan a los generales,
// Preferencias avisa quién los tiene y el horario se genera con ellos.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function openExample(page: Page) {
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto('./');
  await page.getByRole('button', { name: 'Probar con un liceo de ejemplo' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Jornada' })).toBeVisible();
}

async function go(page: Page, step: string, title: string) {
  const toggle = page.locator('.menu-toggle');
  if (await toggle.isVisible()) await toggle.click();
  await page.locator(`.side .steps a[href="#${step}"]`).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

async function noSeriousIssues(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
}

test('límites propios: se definen por profesor y por curso, se avisan en Preferencias y se usan al generar', async ({ page }) => {
  await openExample(page);

  await go(page, 'profesores', 'Profesores');
  await page.getByRole('button', { name: 'Felipe Morales' }).click();
  const perDay = page.getByRole('combobox', { name: 'Máximo de ventanas por día' });
  await expect(perDay.locator('option:checked')).toHaveText('General (2)');
  await perDay.selectOption('propio');
  const own = page.getByRole('textbox', { name: 'Máximo de ventanas por día: valor propio' });
  await expect(own).toHaveValue('2'); // parte del valor general
  await own.fill('1');
  await own.press('Enter');
  await page.getByRole('combobox', { name: 'Máximo de horas de clase por día' }).selectOption('ninguno');
  // Otro profesor sigue con los generales.
  await page.getByRole('button', { name: 'Carolina Muñoz' }).click();
  await expect(perDay).toHaveValue('general');
  await page.getByRole('button', { name: 'Felipe Morales' }).click();
  await expect(own).toHaveValue('1');
  await noSeriousIssues(page);

  await go(page, 'cursos', 'Cursos');
  await page.getByRole('button', { name: 'Reglas generales de 2° Medio A' }).click();
  const rules = page.getByRole('group', { name: 'Reglas propias de 2° Medio A' });
  await rules.getByRole('combobox', { name: 'Empezar en el primer bloque' }).selectOption('no');
  await expect(page.getByRole('button', { name: 'Reglas propias (1) de 2° Medio A' })).toHaveAttribute('aria-expanded', 'true');
  await noSeriousIssues(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  await go(page, 'reglas', 'Preferencias');
  await expect(page.getByText('Con valores propios, que reemplazan a estos: Felipe Morales.')).toBeVisible();
  await expect(page.getByText('Con valores propios, que reemplazan a estos: 2° Medio A.')).toBeVisible();

  // Después de recargar siguen ahí, y el motor los acepta.
  await page.reload();
  await expect(page.getByText('Con valores propios, que reemplazan a estos: Felipe Morales.')).toBeVisible();
  await go(page, 'generar', 'Generar horario');
  await page.getByRole('button', { name: 'Generar horario' }).click();
  await expect(page.locator('.notice.ok', { hasText: 'Horario generado' })).toBeVisible({ timeout: 200_000 });

  // Volver a "General" quita el límite propio y el aviso.
  await go(page, 'profesores', 'Profesores');
  await page.getByRole('button', { name: 'Felipe Morales' }).click();
  await perDay.selectOption('general');
  await page.getByRole('combobox', { name: 'Máximo de horas de clase por día' }).selectOption('general');
  await go(page, 'reglas', 'Preferencias');
  await expect(page.getByText('Con valores propios, que reemplazan a estos: 2° Medio A.')).toBeVisible();
  await expect(page.getByText('Felipe Morales')).toHaveCount(0);
});

test('un límite propio imposible se explica antes de generar, con el nombre del profesor', async ({ page }) => {
  await openExample(page);
  await go(page, 'profesores', 'Profesores');
  await page.getByRole('button', { name: 'Carolina Muñoz' }).click();
  await page.getByRole('combobox', { name: 'Máximo de horas de clase por día' }).selectOption('propio');
  const own = page.getByRole('textbox', { name: 'Máximo de horas de clase por día: valor propio' });
  await own.fill('1');
  await own.press('Enter');
  await go(page, 'generar', 'Generar horario');
  await expect(page.getByText(/Carolina Muñoz tiene clases de \d horas seguidas, pero su máximo diario es 1\./)).toBeVisible();
});
