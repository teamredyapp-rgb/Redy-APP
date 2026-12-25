import { expect, test, type Page } from '@playwright/test';
import { openPhone } from './phone';

const OATS = {
  code: 'oats', product_name: 'Rolled Oats', brands: 'Mill', serving_size: '40 g', serving_quantity: 40,
  nutriments: { 'energy-kcal_serving': 150, proteins_serving: 5, carbohydrates_serving: 27, fat_serving: 3 },
};

/** The food database answers from here, so the test never depends on the real one. */
const stubFoods = (page: Page) => page.route(url => url.hostname === 'world.openfoodfacts.org', route => route.fulfill({
  contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*' },
  body: JSON.stringify({ products: [OATS] }),
}));

async function openFood(page: Page) {
  const ui = await openPhone(page);
  await stubFoods(page);
  const tab = (name: string) => ui.app.getByRole('tab', { name, exact: true });
  const saved = async () => (await ui.db.from('food_logs').select('calories, meal_type, logged_at').throwOnError()).data ?? [];
  await tab('Food').click();
  /** Finds the oats and opens them, with lunch picked. */
  const openOats = async () => {
    await ui.button('Search foods').click();
    await ui.input('Search foods or brands').fill('oats');
    await ui.button(/^Rolled Oats, Mill/).click();
    await tab('Lunch').click();
  };
  return { ...ui, tab, saved, openOats };
}

test.afterEach(async ({ context, page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await context.unrouteAll({ behavior: 'ignoreErrors' });
});

test('search, add, add again, edit, delete, copy to another day and reload', async ({ page }) => {
  const { app, button, input, tab, saved, openOats, reload } = await openFood(page);
  await openOats();
  await expect(tab('Train')).toBeHidden(); // search takes the whole screen
  await button('More').click();
  await button('More').click(); // 1.5 servings
  await button('Add to favorites').click();
  await button('Add Rolled Oats to lunch, 225 calories').click();
  const entry = button('Rolled Oats, 225 calories');
  await expect(entry).toBeVisible();
  await expect(tab('Train')).toBeVisible();

  await button(/^Add Rolled Oats again to /).click();
  await expect(entry).toHaveCount(2);
  await button('Undo').click();
  await expect(entry).toHaveCount(1);
  await expect.poll(async () => (await saved()).length).toBe(1);

  await entry.click();
  await input('Calories in calories').fill('300');
  await button('Save').click();
  const edited = button('Rolled Oats, 300 calories');
  await expect(edited).toBeVisible();
  await edited.click();
  await button('Delete Rolled Oats from your log').click();
  await expect(edited).toBeHidden();
  await button('Undo').click();
  await expect(edited).toBeVisible();

  await reload();
  await tab('Food').click();
  await expect(edited).toBeVisible();
  await button(/^Yesterday, /).click();
  await expect(edited).toBeHidden();
  await button('Copy lunch from another day').click();
  await button(/^Today, /).last().click();
  await expect(edited).toBeVisible();
  const rows = await saved();
  expect(rows.map(r => [r.calories, r.meal_type])).toEqual([[300, 'Lunch'], [300, 'Lunch']]);
  expect(new Set(rows.map(r => new Date(r.logged_at).toDateString())).size).toBe(2);

  await button('Search foods').click();
  await expect(app.getByText('Favorites', { exact: true })).toBeVisible();
  await button('Cancel search').click();
  await expect(tab('Train')).toBeVisible();
});

test('a food that cannot be saved is taken off the list again', async ({ page }) => {
  const { app, button, net, saved, openOats } = await openFood(page);
  await openOats();
  net.offline = true;
  await button('Add Rolled Oats to lunch, 150 calories').click();
  await expect(app.getByText("Couldn't add Rolled Oats. Try again.")).toBeVisible();
  await expect(button(/^Rolled Oats, 150 calories/)).toBeHidden();
  net.offline = false;
  expect(await saved()).toEqual([]);
});
