import { expect, test } from '@playwright/test';
import { openPhone } from './phone';

// The story then only moves when it is tapped
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const set = { weight: '135', reps: '8' };
const LIFTS = [
  { name: 'Bench Press', muscle: 'Chest', sets: [set, set, set] },
  { name: 'Leg Press', muscle: 'Legs', sets: [set] },
];

type Phone = Awaited<ReturnType<typeof openPhone>>;

/** Three workouts in the year Wrapped tells about. In January that is the year before. */
const trained = ({ db, id }: Phone) => {
  const now = new Date();
  const from = now.getMonth() === 0 ? new Date(now.getFullYear() - 1, 11, 30, 12) : now;
  return db.from('workout_logs').insert([0, 1, 2].map(daysAgo => ({
    user_id: id, workout_name: 'Push', duration: 45, sets_detail: LIFTS,
    logged_at: new Date(from.getTime() - daysAgo * 86_400_000).toISOString(),
  }))).throwOnError();
};

/** Progress, and the controls of the story that opens from it. */
function progress(ui: Phone) {
  const { app, page, button } = ui;
  const tab = app.getByRole('tab', { name: 'Progress', exact: true });
  const bar = app.getByRole('progressbar', { name: /^Slide \d+ of \d+$/ });
  const tap = async (side: 'left' | 'right') => {
    const box = await page.locator('iframe[title="Redy"]').boundingBox();
    if (!box) throw new Error('No phone on the page');
    await page.mouse.click(box.x + box.width * (side === 'left' ? 0.1 : 0.75), box.y + box.height / 2);
  };
  const openWrapped = () => button(/^Your \d{4} (is here|so far)/).click();
  const close = async () => {
    await button('Close Wrapped').click();
    await expect(tab).toBeVisible();
  };
  return { tab, bar, tap, openWrapped, close };
}

test.afterEach(async ({ context }) => {
  await context.unrouteAll({ behavior: 'ignoreErrors' });
});

test('a new account sees where to start, and what Wrapped still needs', async ({ page }) => {
  const ui = await openPhone(page);
  const { tab, openWrapped, close } = progress(ui);
  await tab.click();
  await expect(ui.heading('Level 1')).toBeVisible();
  await openWrapped();
  await expect(ui.app.getByText('0 of 3 workouts', { exact: true })).toBeVisible();
  await close();
});

test('sets a week, every badge, and one badge up close', async ({ page }) => {
  const ui = await openPhone(page);
  const { app, button } = ui;
  await trained(ui);
  await progress(ui).tab.click();
  await expect(app.getByLabel(/^Chest, 9 sets a week\./)).toBeVisible();

  const mile = button(/^Mile Run, /).first();
  const strength = app.getByRole('tab', { name: 'Strength', exact: true });
  await expect(strength).toBeHidden();
  await button('See every badge').click();
  await expect(mile).toBeVisible();
  await strength.click();
  await expect(mile).toBeHidden();
  await button('Bench Club, Bronze, earned').click();
  await expect(ui.heading('Bench Club')).toBeVisible();
  await expect(app.getByText('Bench press 135 lb', { exact: true })).toBeVisible();
  await expect(app.getByLabel('Silver, 225, not yet', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ui.heading('Bench Club')).toBeHidden();
  await button('Show fewer').click();
  await expect(button('See every badge')).toBeVisible();
});

test('the story goes forward and back, ends in the card to share, and closes', async ({ page }) => {
  const ui = await openPhone(page);
  const { tab, bar, tap, openWrapped, close } = progress(ui);
  await trained(ui);
  await tab.click();
  await openWrapped();

  await expect(bar).toHaveAccessibleName(/^Slide 1 of /);
  const count = Number((await bar.getAttribute('aria-label'))?.split(' of ')[1]);
  await tap('right');
  await expect(bar).toHaveAccessibleName(`Slide 2 of ${count}`);
  await expect(ui.app.getByLabel('3', { exact: true })).toBeVisible(); // workouts
  await tap('left');
  await expect(bar).toHaveAccessibleName(`Slide 1 of ${count}`);
  // A second tap counts from where the first one went, also before that slide is on screen
  await tap('right');
  await tap('right');
  await expect(bar).toHaveAccessibleName(`Slide 3 of ${count}`);
  await tap('left');
  await tap('left');
  await expect(bar).toHaveAccessibleName(`Slide 1 of ${count}`);
  for (let slide = 2; slide <= count; slide++) {
    await tap('right');
    await expect(bar).toHaveAccessibleName(`Slide ${slide} of ${count}`);
  }
  await expect(ui.button('Share my year')).toBeVisible();
  await close();
});

for (const { gender, shows, hides } of [
  { gender: 'male', shows: 'Front', hides: 'Placeholder' },
  { gender: 'female', shows: 'Placeholder', hides: 'Front' },
  { gender: null, shows: 'One stripe per muscle. Taller means more sets.', hides: 'Front' },
]) {
  test(`the first slide for a profile that says ${gender ?? 'nothing'}`, async ({ page }) => {
    const ui = await openPhone(page);
    const { tab, openWrapped } = progress(ui);
    await trained(ui);
    await ui.db.from('profiles').update({ gender }).eq('id', ui.id).throwOnError();
    await tab.click();
    await openWrapped();
    await expect(ui.app.getByText(shows, { exact: true })).toBeVisible();
    await expect(ui.app.getByText(hides, { exact: true })).toBeHidden();
  });
}
