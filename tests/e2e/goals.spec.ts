import { expect, test } from '@playwright/test';
import { openPhone } from './phone';

test('a daily goal pays once, and only after something is logged', async ({ page }) => {
  const { app, button, db, id, net } = await openPhone(page);
  const xp = async () => (await db.from('xp_logs').select('amount').throwOnError()).data!.map(x => x.amount);
  const today = async () => {
    await app.getByRole('tab', { name: 'Train' }).click();
    await app.getByRole('tab', { name: 'Today' }).click();
  };
  const claim = button('Claim 100 XP for your Training goal');
  const claimed = button('Training goal claimed today');

  // Nothing logged yet, so each goal takes you to the place to log it
  await today();
  await button('Food goal, nothing logged today').click();
  await expect(button('Search foods')).toBeVisible();
  await today();
  await button('Training goal, nothing logged today').click();
  await expect(app.getByText('Done lately', { exact: true })).toBeVisible();
  expect(await xp()).toEqual([]);

  await db.from('workout_logs').insert({ user_id: id, workout_name: 'Legs' }).throwOnError();
  await today();
  await expect(claim).toBeVisible();

  // Without a signal it is not counted as done, and can be tapped again
  net.offline = true;
  await claim.click();
  await expect(app.getByText('That didn’t work. Check your connection, then try again.')).toBeVisible();
  await expect(claimed).toBeHidden();
  net.offline = false;
  await claim.click();
  await expect(claimed).toBeVisible();
  await expect(app.getByText('900 XP to 2', { exact: true })).toBeVisible();
  expect(await xp()).toEqual([100]);

  // A phone that does not know it was claimed marks it done, but earns nothing more
  await app.locator('body').evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('redy_goals_')).forEach(k => localStorage.removeItem(k)));
  await today();
  await claim.click();
  await expect(claimed).toBeVisible();
  expect(await xp()).toEqual([100]);
});
