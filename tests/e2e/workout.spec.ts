import { expect, test } from '@playwright/test';
import { openPhone, phone } from './phone';

test('edit a set, leave, resume, finish once and undo or commit history deletion', async ({ page }) => {
  const { app, button, input, check, log, resume, reload } = await openPhone(page);
  await log();
  await check('Set 1 done').click();
  await input('Set 1 reps').fill('9');
  await check('Log set 1').click();
  await button('Add a set to Bench Press').click();
  await expect(input('Set 2 reps')).toHaveValue('9');
  await button('Set 2, Working set').click();
  await button('Delete set').click();
  await button('Undo').click();
  await expect(input('Set 2 reps')).toHaveValue('9');

  await button('Leave workout').click();
  const title = app.getByText('Leave the workout running?');
  await expect(title).toBeVisible();
  await expect.poll(() => title.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await button('Stay').click();
  await button('Leave workout').click();
  await button('Leave').click();
  await resume.click();
  await expect(input('Set 1 reps')).toHaveValue('9');
  await expect(app.getByText('855 lbs', { exact: true })).toBeVisible();

  await button('Finish and save workout').click();
  await expect(app.getByText(/1 set not marked done/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button('Save and finish')).toBeHidden();
  await button('Finish and save workout').click();
  await button('Save and finish').click();
  await expect(app.getByText('Workout complete', { exact: true })).toBeVisible();
  await button('Done').click();
  const session = button('Rail Press');
  await expect(session).toHaveCount(1);
  await session.click();
  await expect(app.getByLabel(/^95 pounds for 9 reps/)).toHaveCount(1);
  await button('Delete workout').click();
  await expect(session).toBeHidden();
  await app.getByRole('tab', { name: 'Food' }).click();
  await app.getByRole('tab', { name: 'Train' }).click();
  await button('Undo').click();
  await expect(session).toBeVisible();
  await reload();
  await session.click();
  const deleted = page.waitForResponse(response =>
    response.request().method() === 'DELETE' && response.url().includes('/rest/v1/workout_logs'));
  await button('Delete workout').click();
  await expect(button('Undo')).toBeVisible();
  await expect(button('Undo')).toBeHidden({ timeout: 9_000 });
  expect((await deleted).ok()).toBe(true);
  await reload();
  await expect(app.getByText(/^Finish your first workout/)).toBeVisible();
  await expect(resume).toBeHidden();
});

test('immediate reload preserves the latest edit', async ({ page }) => {
  const { input, check, log, resume, reload } = await openPhone(page);
  await log();
  await page.evaluate(() => history.back());
  await resume.click();
  await check('Set 1 done').click();
  await input('Set 1 reps').fill('11');
  await reload();
  await resume.click();
  await expect(input('Set 1 reps')).toHaveValue('11');
  await expect(check('Log set 1')).toBeVisible();
});

test('ending the empty draft survives immediate reload', async ({ page }) => {
  const { button, log, resume, reload, start } = await openPhone(page);
  await log();
  await button('Set 1, Working set').click();
  await button('Delete set and remove exercise').click();
  await expect(button('Undo')).toBeVisible();
  await expect(button('Undo')).toBeHidden({ timeout: 9_000 });
  await button('Leave workout').click();
  await expect(start).toBeVisible();
  await reload();
  await expect(resume).toBeHidden();
});

test('Back and Forward during Undo keep a deleted set out of totals', async ({ page }) => {
  const { app, button, log, input, check, resume } = await openPhone(page);
  await log();
  await button('Add a set to Bench Press').click();
  await input('Set 2 reps').fill('3');
  await check('Log set 2').click();
  await button('Set 2, Working set').click();
  await button('Delete set').click();
  await expect(button('Undo')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(resume).toBeVisible();
  await page.evaluate(() => history.forward());
  await expect(button('Leave workout')).toBeVisible();
  await expect(app.getByText('760 lbs', { exact: true })).toBeVisible({ timeout: 1500 });
  await button('Undo').click();
  await expect(input('Set 2 reps')).toHaveValue('3');
});

test('a competing start offers cancel, resume and explicit discard', async ({ page }) => {
  const { app, button, input, log, resume } = await openPhone(page);
  await log();
  await page.evaluate(() => history.back());
  await expect(resume).toBeVisible();
  const replace = button('Start empty workout');
  await replace.click();
  await expect(app.getByText('Workout in progress', { exact: true })).toBeVisible();
  await button('Cancel').click();
  await replace.click();
  await button('Resume Current').click();
  await expect(input('Workout name')).toHaveValue('Rail Press');
  await page.evaluate(() => history.back());
  await replace.click();
  await button('Discard & Start New').click();
  await expect(app.getByText('No exercises yet')).toBeVisible();
});

test('empty workout can be kept or ended without saving', async ({ page }) => {
  const { app, button, start, resume } = await openPhone(page);
  await start.click();
  await button('End workout').click();
  await expect(app.getByText('End this workout?')).toBeVisible();
  await button('Keep going').click();
  await button('End workout').click();
  await app.getByRole('dialog').getByRole('button', { name: 'End workout' }).click();
  await expect(button('Leave workout')).toBeHidden();
  await expect(app.getByText(/^Finish your first workout/)).toBeVisible();
  await expect(resume).toBeHidden();
});

test('a saved summary never resumes as a draft after reload', async ({ page }) => {
  const { app, button, log, reload, resume } = await openPhone(page);
  await log();
  await button('Finish and save workout').click();
  await expect(button('Save and finish')).toBeVisible();
  await button('Save and finish').click();
  await expect(app.getByText('Workout complete', { exact: true })).toBeVisible();
  await reload();
  await expect(button('Rail Press')).toHaveCount(1);
  await expect(resume).toBeHidden();
});

test('retry after a lost save response produces one session', async ({ page }) => {
  const { app, button, log, net, reload } = await openPhone(page);
  await log();
  net.loseNextReply = true;
  await button('Finish and save workout').click();
  await button('Save and finish').click();
  await expect(app.getByText("Couldn't save your workout")).toBeVisible();
  expect(net.loseNextReply).toBe(false);
  await button('Try again').click();
  await expect(app.getByText('Workout complete', { exact: true })).toBeVisible();
  await button('Done').click();
  await expect(button('Rail Press')).toHaveCount(1);
  await reload();
  await expect(button('Rail Press')).toHaveCount(1);
});

test('history shows last night and a short duration, then commits deletion across reload', async ({ page }) => {
  const { app, button, db, id, reload } = await openPhone(page);
  const lastNight = await page.evaluate(() => {
    const date = new Date();
    date.setHours(0, 0, 0, -1);
    return date.toISOString();
  });
  await db.from('workout_logs').insert({
    user_id: id, workout_name: 'Late stretch', duration: 11, logged_at: lastNight,
  }).throwOnError();
  await reload();
  const session = button('Late stretch');
  await expect(session).toContainText('Yesterday, 11 sec');
  await session.click();
  await expect(app.getByRole('dialog')).toContainText('11 sec');
  await button('Delete workout').click();
  await expect(button('Undo')).toBeVisible();
  await reload();
  await expect(app.getByText(/^Finish your first workout/)).toBeVisible({ timeout: 8_000 });
  await reload();
  await expect(session).toHaveCount(0);
});

test('a saved workout can be deleted, undone, then deleted for good', async ({ page }) => {
  const { app, button, db, id, reload } = await openPhone(page);
  await db.from('workout_templates').insert({ user_id: id, name: 'Leg day', exercises: [] }).throwOnError();
  await reload();
  const row = button(/^Leg day\. /);
  await row.click();
  await button('Delete Leg day').click();
  await expect(row).toBeHidden();
  await button('Undo').click();
  await expect(row).toBeVisible();

  await row.click();
  const deleted = page.waitForResponse(response =>
    response.request().method() === 'DELETE' && response.url().includes('/rest/v1/workout_templates'));
  await button('Delete Leg day').click();
  await expect(button('Undo')).toBeHidden({ timeout: 9_000 });
  expect((await deleted).ok()).toBe(true);
  await reload();
  await expect(app.getByText('Leg day')).toHaveCount(0);
});

test('a pill brings its workout to the front, and an edit is saved', async ({ page }) => {
  const { app, button, input, db, id, reload } = await openPhone(page);
  const lift = (exercise_id: string, name: string, sort_order: number) =>
    ({ exercise_id, name, muscle: 'Legs', sort_order, prev_weight: 100, prev_reps: 5 });
  await db.from('workout_templates').insert([
    { user_id: id, name: 'Leg day', exercises: [lift('back-squat', 'Back Squat', 0), lift('leg-press', 'Leg Press', 1), lift('leg-curl', 'Leg Curl', 2)] },
    { user_id: id, name: 'Other day', exercises: [] },
  ]).throwOnError();
  await reload();
  const pill = (name: string) => app.getByRole('tab', { name, exact: true });
  await pill('Other day').click();
  await expect(app.getByTestId('deck-front')).toContainText('Other day');
  await pill('Leg day').click();
  await expect(app.getByTestId('deck-front')).toContainText('Leg day');

  await button('Edit Leg day').click();
  await input('Workout name').fill('Heavy legs');
  await button('Remove Leg Press').click();
  await button('Move Leg Curl up').click();
  await button('Save workout').click();
  await expect(button('Start Heavy legs').last()).toBeVisible();
  const { data } = await db.from('workout_templates').select('name, exercises').eq('name', 'Heavy legs').single().throwOnError();
  expect(data?.exercises).toEqual([lift('leg-curl', 'Leg Curl', 0), lift('back-squat', 'Back Squat', 1)]);
});

test('an account with no profile can still save a workout', async ({ page }) => {
  const { app, button, log, reload } = await openPhone(page, { profile: false });
  await log();
  await button('Finish and save workout').click();
  await button('Save and finish').click();
  await expect(app.getByText('Workout complete', { exact: true })).toBeVisible();
  await button('Done').click();
  await expect(button('Rail Press')).toHaveCount(1);
  await reload();
  await expect(button('Rail Press')).toHaveCount(1);
});

test('a finished workout can be saved to My workouts and started again', async ({ page }) => {
  const { app, button, input, log } = await openPhone(page);
  await log();
  await button('Finish and save workout').click();
  await button('Save and finish').click();
  await expect(app.getByText('Workout complete', { exact: true })).toBeVisible();
  await button('Save as my workout').click();
  await input('Workout name').fill('Push day');
  await button('Save').click();
  await expect(app.getByText('Saved to your workouts')).toBeVisible();
  await button('Done').click();

  await button(/^Push day\. /).click();
  await app.getByRole('dialog').getByRole('button', { name: 'Start Push day', exact: true }).click();
  await expect(input('Workout name')).toHaveValue('Push day');
  await expect(input('Set 1 weight in pounds')).toBeVisible();
  await expect(app.getByText('Last time 95 lbs × 8')).toBeVisible();
});

test('with no signal a set survives a reload, the save fails, and Try again online saves once', async ({ page }) => {
  const { app, button, input, check, log, net, db, id, ready, reload, resume } = await openPhone(page);
  const saved = async () => (await db.from('workout_logs').select('total_volume, sets_detail').eq('user_id', id)
    .throwOnError()).data ?? [];
  await log();

  net.offline = true;
  await button('Add a set to Bench Press').click();
  await input('Set 2 reps').fill('2');
  await check('Log set 2').click();
  await expect(app.getByText('950 lbs', { exact: true })).toBeVisible();
  await page.reload();
  await ready();
  await app.getByRole('tab', { name: 'Train' }).click();
  await resume.click();
  await expect(input('Set 2 reps')).toHaveValue('2');
  await expect(check('Set 2 done')).toBeVisible();
  await expect(app.getByText('950 lbs', { exact: true })).toBeVisible();

  await button('Finish and save workout').click();
  await button('Save and finish').click();
  await expect(app.getByText("Couldn't save your workout")).toBeVisible();
  expect(await saved()).toHaveLength(0);

  net.offline = false;
  await button('Try again').click();
  await expect(app.getByText('Workout complete', { exact: true })).toBeVisible();
  await button('Done').click();
  await expect(button('Rail Press')).toHaveCount(1);
  const rows = await saved();
  expect(rows).toHaveLength(1);
  expect(Number(rows[0].total_volume)).toBe(950);
  expect(rows[0].sets_detail[0].sets.map((set: { reps: string }) => set.reps)).toEqual(['8', '2']);
  await reload();
  await expect(button('Rail Press')).toHaveCount(1);
});

test('a closed tab keeps the last edit for the next tab, and it saves once', async ({ page }) => {
  const first = await openPhone(page);
  const saved = async () => (await first.db.from('workout_logs').select('sets_detail').eq('user_id', first.id)
    .throwOnError()).data ?? [];
  await first.log();
  await first.check('Set 1 done').click();
  await first.input('Set 1 reps').fill('11');
  const context = page.context();
  await page.close(); // no unload handlers run, like a killed tab

  const next = phone(await context.newPage());
  await next.page.goto('/phone.html');
  await next.ready();
  await next.train();
  await next.resume.click();
  await expect(next.input('Workout name')).toHaveValue('Rail Press');
  await expect(next.input('Set 1 reps')).toHaveValue('11');
  await expect(next.check('Log set 1')).toBeVisible();
  expect(await saved()).toHaveLength(0); // the draft lives on the device only

  await next.check('Log set 1').click();
  await next.button('Finish and save workout').click();
  await next.button('Save and finish').click();
  await expect(next.app.getByText('Workout complete', { exact: true })).toBeVisible();
  await next.button('Done').click();
  await expect(next.button('Rail Press')).toHaveCount(1);
  const rows = await saved();
  expect(rows).toHaveLength(1);
  expect(rows[0].sets_detail[0].sets.map((set: { reps: string }) => set.reps)).toEqual(['11']);
});
