import { expect, test } from '@playwright/test';
import { openPhone, phone } from './phone';

const doneTitle = (app: Awaited<ReturnType<typeof openPhone>>['app'], name = 'Rail Press') => app.getByLabel(`${name} done`, { exact: true });

/** One lift done two days ago, so there is something to beat. */
const before = (user_id: string, lift: { exercise_id: string; name: string; unilateral?: boolean }, sets: Record<string, string>[]) => ({
  user_id, workout_name: 'Before', logged_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  sets_detail: [{ muscle: 'Chest', ...lift, sets: sets.map(set => ({ type: 'WS', ...set })) }],
});
const bench = { exercise_id: 'bench', name: 'Bench Press' };

// The app may still be loading something when the last check passes
test.afterEach(({ context }) => context.unrouteAll({ behavior: 'ignoreErrors' }));

test('edit a set, leave, resume, finish once and undo or commit history deletion', async ({ page }) => {
  const { app, heading, button, type, log, resume, reload } = await openPhone(page);
  await log();
  await button('Set 1 done, 95 pounds for 8 reps').click();
  await button('Change weight or reps').click();
  await type('reps', '9');
  await button('Log set 1').click();
  await expect(button('Set 2, 9 reps')).toBeVisible(); // starts with what you just did
  await button('Set 2, Working set').click();
  await button('Delete set').click();
  await expect(button('1 set of 2 done. All 1 lift')).toBeVisible();
  await button('Undo').click();
  await expect(button('1 set of 3 done. All 1 lift')).toBeVisible();

  await button('Leave workout').click();
  const title = heading('Leave the workout running?');
  await expect(title).toBeVisible();
  await expect.poll(() => title.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await button('Stay').click();
  await button('Leave workout').click();
  await button('Leave').click();
  await resume.click();
  await expect(button('Set 1 done, 95 pounds for 9 reps')).toBeVisible();
  await expect(app.getByText('855 lb moved so far', { exact: true })).toBeVisible();

  await button('Finish and save workout').click();
  await expect(app.getByText('You have done 1 of 3 sets. The other 2 will not be saved.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button('Save and finish')).toBeHidden();
  await button('Finish and save workout').click();
  await button('Save and finish').click();
  await expect(doneTitle(app)).toBeVisible();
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
  const { button, type, log, resume, reload } = await openPhone(page);
  await log();
  await page.evaluate(() => history.back());
  await resume.click();
  await type('reps', '11');
  await reload();
  await resume.click();
  await expect(button('Set 2, 11 reps')).toBeVisible();
  await expect(button('Log set 2')).toBeVisible();
});

test('ending the empty draft survives immediate reload', async ({ page }) => {
  const { app, button, log, resume, reload, start } = await openPhone(page);
  await log();
  await button(/^Bench Press\. /).click();
  await button('Remove lift').click();
  await expect(button('Undo')).toBeVisible();
  await expect(app.getByLabel('Pick your first lift')).toBeVisible();
  await expect(button('Undo')).toBeHidden({ timeout: 9_000 });
  await button('Leave workout').click();
  await expect(start).toBeVisible();
  await reload();
  await expect(resume).toBeHidden();
});

test('Back and Forward during Undo keep a deleted set out of totals', async ({ page }) => {
  const { app, button, log, type, resume } = await openPhone(page);
  await log();
  await type('reps', '2');
  await button('Log set 2').click();
  await expect(app.getByText('950 lb moved so far', { exact: true })).toBeVisible();
  await button('Set 2 done, 95 pounds for 2 reps').click();
  await button('Delete set').click();
  await expect(button('Undo')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(resume).toBeVisible();
  await page.evaluate(() => history.forward());
  await expect(button('Leave workout')).toBeVisible();
  await expect(app.getByText('760 lb moved so far', { exact: true })).toBeVisible({ timeout: 1500 });
  await button('Undo').click();
  await expect(button('Set 2 done, 95 pounds for 2 reps')).toBeVisible();
});

test('a competing start offers cancel, resume and explicit discard', async ({ page }) => {
  const { app, heading, button, log, resume } = await openPhone(page);
  await log();
  await page.evaluate(() => history.back());
  await expect(resume).toBeVisible();
  const replace = button('Start empty workout');
  await replace.click();
  await expect(heading('Workout in progress')).toBeVisible();
  await button('Cancel').click();
  await replace.click();
  await button('Resume Current').click();
  await expect(button('Leave workout')).toContainText('Rail Press');
  await page.evaluate(() => history.back());
  await replace.click();
  await button('Discard & Start New').click();
  await expect(app.getByLabel('Pick your first lift')).toBeVisible();
});

test('a workout with nothing in it just ends, and one with no set done asks first', async ({ page }) => {
  const { app, heading, button, start, addLift, resume } = await openPhone(page);
  await start.click();
  await button('End workout').click();
  await expect(app.getByText(/^Finish your first workout/)).toBeVisible();
  await expect(resume).toBeHidden();

  await start.click();
  await addLift('Bench Press');
  await button('Finish and save workout').click();
  await expect(heading('End it here?')).toBeVisible();
  await button('Keep going').click();
  await expect(button('Log set 1')).toBeVisible();
  await button('Finish and save workout').click();
  await button('End workout').click();
  await expect(button('Leave workout')).toBeHidden();
  await expect(app.getByText(/^Finish your first workout/)).toBeVisible();
  await expect(resume).toBeHidden();
});

test('lifts can be added and taken out again before Done, and a favorite is kept', async ({ page }) => {
  const { app, button, input, start } = await openPhone(page);
  await start.click();
  await button('Add a lift').click();
  await input('Search lifts').fill('Bench Press');
  await button('Add Bench Press').click();
  await button('Add Decline Bench Press').click();
  await expect(button('Done, 2 added')).toBeVisible();
  await button('Take Bench Press out again').click();
  const kept = page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/rest/v1/exercise_favorites'));
  await button('Add Decline Bench Press to favorites').click();
  expect((await kept).ok()).toBe(true);
  await button('Done, 1 added').click();
  await expect(button(/^Decline Bench Press\. 3 sets\./)).toBeVisible();
  await button('0 sets of 3 done. All 1 lift').click();
  await button('Add a lift').click();
  await expect(app.getByRole('heading', { name: 'Favorites' })).toBeVisible();
});

test('a set over your best is a record: it says so, opens the rest timer and is saved', async ({ page }) => {
  const { app, button, type, log, finish, start, addLift, db, id } = await openPhone(page);
  await log();
  await finish();
  await button('Done').click();

  await start.click();
  await addLift('Bench Press');
  await expect(app.getByText('Last time 95 lb × 8 reps')).toBeVisible();
  await type('weight', '100');
  await button('Log set 1').click();
  await expect(app.getByText('New record, up 5 lb')).toBeVisible();
  await button('Rest 15 seconds more').click();
  await button('Skip rest').click();
  // One set last time, so one set this time
  await expect(app.getByText('That is all of it')).toBeVisible();
  await expect(app.getByText('Record +5 lb')).toBeVisible();
  await finish();
  await expect(doneTitle(app, 'Workout')).toBeVisible();
  await expect(app.getByText('Record, up 5 lb')).toBeVisible();
  const { data } = await db.from('workout_logs').select('sets_detail').eq('user_id', id).order('logged_at').throwOnError();
  expect(data?.map(row => row.sets_detail[0].sets.map((set: { is_pr: boolean }) => set.is_pr))).toEqual([[false], [true]]);
});

test('a one-sided lift keeps each side for the next set, and a record is never made of both', async ({ page }) => {
  const { app, button, type, start, addLift, finish, reload, db, id } = await openPhone(page);
  const curl = 'Single Arm Dumbbell Curl';
  const same = { weight: '30', reps: '8', r_weight: '30', r_reps: '8' };
  await db.from('workout_logs').insert(before(id, { exercise_id: 'a25', name: curl, unilateral: true }, [same, same])).throwOnError();
  await reload();
  await start.click();
  await addLift(curl);
  const right = app.getByRole('tab', { name: 'Right side' });

  await type('weight', '25');
  await type('reps', '12');
  await right.click();
  await expect(button('Set 1, right side, weight 25 pounds')).toBeVisible(); // the same on both sides until you say otherwise
  await type('weight', '30');
  await type('reps', '6');
  await button('Log set 1').click();

  // 30 lb for 12 reps never happened, so this is no record and the next set just comes up
  await expect(button('Set 2, left side, weight 25 pounds')).toBeVisible();
  await expect(button('Set 2, left side, 12 reps')).toBeVisible();
  await right.click();
  await expect(button('Set 2, right side, weight 30 pounds')).toBeVisible();
  await expect(button('Set 2, right side, 6 reps')).toBeVisible();
  await page.waitForTimeout(600); // any sooner and it is a double tap
  await button('Log set 2').click();
  await finish();
  await expect(doneTitle(app, 'Workout')).toBeVisible();
  const { data } = await db.from('workout_logs').select('sets_detail').eq('user_id', id).neq('workout_name', 'Before').single().throwOnError();
  const set = { type: 'WS', weight: '25', reps: '12', r_weight: '30', r_reps: '6', is_pr: false };
  expect(data?.sets_detail[0].sets).toEqual([set, set]);
});

test('a double tap on Log set logs one set', async ({ page }) => {
  const { button, type, start, addLift } = await openPhone(page);
  await start.click();
  await addLift('Bench Press');
  await type('weight', '95');
  await type('reps', '8');
  await button('Close the number pad').click();
  // Slow enough for the next set to be on screen already, with its button in the same place
  const at = (await button('Log set 1').boundingBox())!;
  for (const wait of [0, 180]) {
    await page.waitForTimeout(wait);
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  }
  await expect(button('Log set 2')).toBeVisible();
  await expect(button('1 set of 3 done. All 1 lift')).toBeVisible();
});

test('a save tried again the next morning keeps its day, its time and its record', async ({ page }) => {
  const { app, heading, button, type, start, addLift, finish, net, db, id, ready, reload, resume } = await openPhone(page);
  await db.from('workout_logs').insert(before(id, bench, [{ weight: '95', reps: '8' }])).throwOnError();
  await reload();
  await start.click();
  await addLift('Bench Press');
  await type('weight', '100');
  await button('Log set 1').click();
  await expect(app.getByText('New record, up 5 lb')).toBeVisible();
  net.offline = true;
  await finish();
  await expect(heading("Couldn't save it")).toBeVisible();
  const tried = Date.now();

  // The app was closed, and what you did before does not load
  net.offline = false;
  await page.context().route(/\/rest\/v1\/recovery_logs/, route => route.abort());
  await page.reload();
  await ready();
  await app.getByRole('tab', { name: 'Train' }).click();
  await resume.click();
  await page.clock.setFixedTime(tried + 9 * 3_600_000);
  await finish();
  await expect(doneTitle(app, 'Workout')).toBeVisible();
  await expect(app.getByText('Record, up 5 lb')).toBeVisible();
  const { data } = await db.from('workout_logs').select('logged_at, duration, sets_detail').eq('user_id', id).neq('workout_name', 'Before').single().throwOnError();
  expect(Date.parse(data!.logged_at)).toBeLessThanOrEqual(tried);
  expect(data!.duration).toBeLessThan(300);
  expect(data!.sets_detail[0].sets[0].is_pr).toBe(true);
});

test('training on after a failed save counts the time until you finish again', async ({ page }) => {
  const { app, heading, button, type, log, finish, net, db, id } = await openPhone(page);
  await log();
  net.offline = true;
  await finish();
  await expect(heading("Couldn't save it")).toBeVisible();
  await button('Keep going').click();
  await expect(heading("Couldn't save it")).toBeHidden();
  await type('reps', '6');
  await button('Log set 2').click();
  await expect(button('2 sets of 3 done. All 1 lift')).toBeVisible();
  net.offline = false;
  const later = Date.now() + 20 * 60_000;
  await page.clock.setFixedTime(later);
  await finish();
  await expect(doneTitle(app)).toBeVisible();
  const { data } = await db.from('workout_logs').select('logged_at, duration').eq('user_id', id).single().throwOnError();
  expect(Date.parse(data!.logged_at)).toBe(later);
  expect(data!.duration).toBeGreaterThanOrEqual(20 * 60);
});

test('a record keeps its mark when a save that did arrive is sent again', async ({ page }) => {
  const { app, heading, button, type, start, addLift, finish, net, db, id, reload, resume } = await openPhone(page);
  await db.from('workout_logs').insert(before(id, bench, [{ weight: '95', reps: '8' }])).throwOnError();
  await reload();
  await start.click();
  await addLift('Bench Press');
  await type('weight', '100');
  await button('Log set 1').click();
  await expect(app.getByText('New record, up 5 lb')).toBeVisible();
  net.loseNextReply = 'workout_logs';
  await finish();
  await expect(heading("Couldn't save it")).toBeVisible();

  await reload(); // the history has this workout in it now
  await resume.click();
  await expect(app.getByText('Record +5 lb')).toBeVisible();
  await finish();
  await expect(app.getByText('Record, up 5 lb')).toBeVisible();
  const { data } = await db.from('workout_logs').select('sets_detail').eq('user_id', id).neq('workout_name', 'Before').single().throwOnError();
  expect(data?.sets_detail[0].sets[0].is_pr).toBe(true);
});

test('a saved summary never resumes as a draft after reload', async ({ page }) => {
  const { app, button, log, reload, resume } = await openPhone(page);
  await log();
  await button('Finish and save workout').click();
  await expect(button('Save and finish')).toBeVisible();
  await button('Save and finish').click();
  await expect(doneTitle(app)).toBeVisible();
  await reload();
  await expect(button('Rail Press')).toHaveCount(1);
  await expect(resume).toBeHidden();
});

test('retry after a lost save response produces one session', async ({ page }) => {
  const { app, heading, button, log, net, reload } = await openPhone(page);
  await log();
  net.loseNextReply = 'workout_logs';
  await button('Finish and save workout').click();
  await button('Save and finish').click();
  await expect(heading("Couldn't save it")).toBeVisible();
  expect(net.loseNextReply).toBe('');
  await button('Try again').click();
  await expect(doneTitle(app)).toBeVisible();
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
  await expect(doneTitle(app)).toBeVisible();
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
  await expect(doneTitle(app)).toBeVisible();
  await button('Save as my workout').click();
  await input('Workout name').fill('Push day');
  await button('Save workout').click();
  await expect(button('Saved to your workouts')).toBeVisible();
  await button('Done').click();

  await button(/^Push day\. /).click();
  await app.getByRole('dialog').getByRole('button', { name: 'Start Push day', exact: true }).click();
  await expect(button('Leave workout')).toContainText('Push day');
  await expect(button('Set 1, weight 95 pounds')).toBeVisible();
  await expect(app.getByText('Last time 95 lb × 8 reps')).toBeVisible();
});

test('with no signal a set survives a reload, the save fails, and Try again online saves once', async ({ page }) => {
  const { app, heading, button, type, log, net, db, id, ready, reload, resume } = await openPhone(page);
  const saved = async () => (await db.from('workout_logs').select('total_volume, sets_detail').eq('user_id', id)
    .throwOnError()).data ?? [];
  await log();

  net.offline = true;
  await type('reps', '2');
  await button('Log set 2').click();
  await expect(app.getByText('950 lb moved so far', { exact: true })).toBeVisible();
  await page.reload();
  await ready();
  await app.getByRole('tab', { name: 'Train' }).click();
  await resume.click();
  await expect(button('Set 2 done, 95 pounds for 2 reps')).toBeVisible();
  await expect(app.getByText('950 lb moved so far', { exact: true })).toBeVisible();

  await button('Finish and save workout').click();
  await button('Save and finish').click();
  await expect(heading("Couldn't save it")).toBeVisible();
  expect(await saved()).toHaveLength(0);

  net.offline = false;
  await button('Try again').click();
  await expect(doneTitle(app)).toBeVisible();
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
  await first.type('reps', '11');
  const context = page.context();
  await page.close(); // no unload handlers run, like a killed tab

  const next = phone(await context.newPage());
  await next.page.goto('/phone.html');
  await next.ready();
  await next.train();
  await next.resume.click();
  await expect(next.button('Leave workout')).toContainText('Rail Press');
  await expect(next.button('Set 2, 11 reps')).toBeVisible();
  expect(await saved()).toHaveLength(0); // the draft lives on the device only

  await next.button('Log set 2').click();
  await next.button('Finish and save workout').click();
  await next.button('Save and finish').click();
  await expect(doneTitle(next.app)).toBeVisible();
  await next.button('Done').click();
  await expect(next.button('Rail Press')).toHaveCount(1);
  const rows = await saved();
  expect(rows).toHaveLength(1);
  expect(rows[0].sets_detail[0].sets.map((set: { reps: string }) => set.reps)).toEqual(['8', '11']);
});
