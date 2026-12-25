import { expect, test, type Browser } from '@playwright/test';
import { openPhone } from './phone';

/** A new account that has picked its username and is on the empty Friends screen. */
async function withUsername(browser: Browser, name: string) {
  const context = await browser.newContext();
  const person = await openPhone(await context.newPage(), { name });
  const handle = name.toLowerCase() + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  await person.button('Friends').click();
  await expect(person.heading('Pick your username')).toBeVisible();
  await person.input('Username').fill(handle);
  await person.button('Take this one').click();
  await expect(person.heading('Bring your gym partner')).toBeVisible();
  return { ...person, handle };
}

test('a friend request: found by username, accepted, and a removal undone', async ({ browser }) => {
  const [ana, ben] = await Promise.all([withUsername(browser, 'Ana'), withUsername(browser, 'Ben')]);

  await ben.input('Username or friend code').fill(ana.handle);
  await ben.button('Find').click();
  await ben.button('Add Ana as a friend').click();
  await expect(ben.button('Cancel request to Ana')).toBeVisible();

  await ana.button('Go back').click();
  await ana.button('Friends').click();
  await ana.button('Accept request from Ben').click();
  const row = ana.button(/^Ben, level \d+, no workouts yet, 0 workouts this week$/);
  await expect(row).toBeVisible();

  await row.click();
  await ana.button('Remove Ben from your friends').click();
  await expect(row).toBeHidden();
  await ana.button('Undo').click();
  await expect(row).toBeVisible();

  const { data } = await ben.db.from('friendships').select('status').throwOnError();
  expect(data).toEqual([{ status: 'accepted' }]);
});
