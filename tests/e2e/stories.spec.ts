import { expect, test, type Browser } from '@playwright/test';
import { openPhone } from './phone';

const person = async (browser: Browser, name: string) => openPhone(await (await browser.newContext()).newPage(), { name });
type Person = Awaited<ReturnType<typeof person>>;

/** The way to become friends on screen is tested in friends.spec.ts. */
async function befriend(a: Person, b: Person) {
  await a.db.rpc('send_friend_request', { target: b.id }).throwOnError();
  await b.db.rpc('send_friend_request', { target: a.id }).throwOnError();
}

/** Opening a tab loads it again, the way coming back to it does on a phone. */
async function today({ app }: Person) {
  await app.getByRole('tab', { name: 'Train' }).click();
  await app.getByRole('tab', { name: 'Today' }).click();
}

const storiesFor = async ({ db }: Person) => (await db.rpc('friend_stories').throwOnError()).data as { workout_id: string }[];

test('a workout goes on a story, a friend sees it, and it comes down again', async ({ browser }) => {
  const [ana, ben] = await Promise.all([person(browser, 'Ana'), person(browser, 'Ben')]);
  await today(ana);
  await expect(ana.app.getByText('Finish a workout and it becomes your first story.')).toBeVisible();
  await befriend(ana, ben);

  await ana.train();
  await ana.log();
  await ana.finish();
  await expect(ana.app.getByText('Ben will see it', { exact: true })).toBeVisible();
  expect(await storiesFor(ben)).toEqual([]); // finishing a workout shares nothing by itself
  await ana.button('Put it on your story').click();
  await expect(ana.button('On your story')).toBeVisible();

  await today(ben);
  await ben.button('Ana’s story').click();
  await expect(ben.heading('Rail Press done')).toBeVisible();
  await expect(ben.app.getByText('Ana lifted a refrigerator, 5 times over.')).toBeVisible();
  await ben.button('Close').click();
  await expect(ben.button('Ana’s story, seen')).toBeVisible();

  await ana.button('Done').click();
  await today(ana);
  await ana.button('Your story').click();
  await ana.button('Take it down').click();
  await expect(ana.button('Your story, nothing on it yet')).toBeVisible();
  expect(await storiesFor(ben)).toEqual([]);

  // Whatever you finished in the last day can still go up from Today
  await ana.button('Your story, nothing on it yet').click();
  await ana.button('Put it on my story').click();
  await expect(ana.button('Your story')).toBeVisible();
  expect(await storiesFor(ben)).toHaveLength(1);
});

test('the story button is right on a bad signal', async ({ browser }) => {
  const ana = await person(browser, 'Ana');
  await ana.log();
  await ana.finish();
  await expect(ana.app.getByText('Add a friend and they will see it')).toBeVisible();
  const down = ana.button('Put it on your story'), up = ana.button('On your story');

  // The change gets through, and looking at the stories again does not
  await ana.page.context().route(/\/rpc\/friend_stories/, route => route.abort('internetdisconnected'));
  await down.click();
  await expect(up).toBeVisible();
  expect(await storiesFor(ana)).toHaveLength(1);
  await up.click();
  await expect(down).toBeVisible();
  expect(await storiesFor(ana)).toEqual([]);
  await ana.page.context().unroute(/\/rpc\/friend_stories/);

  // It goes up, and the answer gets lost
  ana.net.loseNextReply = 'workout_stories';
  await down.click();
  await expect(up).toBeVisible();
  await expect(ana.app.getByText(/^That didn’t work/)).toBeHidden();
  expect(await storiesFor(ana)).toHaveLength(1);
});

test('a story is over after 24 hours, also on a Today that was left open', async ({ browser }) => {
  const [ana, ben] = await Promise.all([person(browser, 'Ana'), person(browser, 'Ben')]);
  await befriend(ana, ben);
  const { data: workout } = await ana.db.from('workout_logs').insert({ user_id: ana.id, workout_name: 'Legs' }).select('id').single().throwOnError();
  await ana.db.from('workout_stories').insert({ workout_log_id: workout!.id }).throwOnError();
  await today(ben);
  await expect(ben.button('Ana’s story')).toBeVisible();
  await ben.page.clock.setFixedTime(Date.now() + 25 * 3_600_000);
  await ben.button('Ana’s story').click();
  await expect(ben.app.getByText('This story is over')).toBeVisible();
});

test('the weekly board puts you and your friends in order, and the week before does not count', async ({ browser }) => {
  const [ana, ben] = await Promise.all([person(browser, 'Ana'), person(browser, 'Ben')]);
  await befriend(ana, ben);
  // XP only comes from the database: 100 for each daily goal with something logged
  const legs = (who: Person) => ({ user_id: who.id, workout_name: 'Legs', duration: 5400 });
  await ana.db.from('workout_logs').insert(legs(ana)).throwOnError();
  await ana.db.from('workout_logs').insert({ ...legs(ana), logged_at: new Date(Date.now() - 8 * 86_400_000).toISOString() }).throwOnError();
  await ana.db.rpc('claim_daily_goal', { goal: 'training' }).throwOnError();
  await ben.db.from('food_logs').insert({ user_id: ben.id, food_name: 'Toast', calories: 90, protein: 3, carbs: 15, fat: 2, meal_type: 'snack' }).throwOnError();
  await ben.db.from('recovery_logs').insert({ user_id: ben.id, sleep_hours: 8, energy_level: 4, soreness: 1, mood: 3, score: 80 }).throwOnError();
  for (const goal of ['nutrition', 'recovery']) await ben.db.rpc('claim_daily_goal', { goal }).throwOnError();

  await today(ana);
  await ana.button('Weekly board. You are 2nd').click();
  await expect(ana.app.getByText('100 XP behind Ben.')).toBeVisible();
  await expect(ana.app.getByLabel(/^1st, Ben, 200 XP/)).toBeVisible();
  await expect(ana.app.getByLabel(/^2nd, you, 100 XP/)).toBeVisible();
  await ana.app.getByRole('tab', { name: 'Gym time' }).click();
  await expect(ana.app.getByLabel(/^1st, you, 1:30 h/)).toBeVisible();
  await expect(ana.app.getByLabel(/^No place yet, Ben, 0 min/)).toBeVisible();
});

test('stories and the board stay between friends', async ({ browser }) => {
  const [ana, ben, cat] = await Promise.all(['Ana', 'Ben', 'Cat'].map(name => person(browser, name)));
  await befriend(ana, ben);
  await cat.db.rpc('send_friend_request', { target: ana.id }).throwOnError(); // asked, never answered
  const { data: workout } = await ana.db.from('workout_logs').insert({ user_id: ana.id, workout_name: 'Legs' }).select('id').single().throwOnError();
  const story = { workout_log_id: workout!.id };

  // Nobody else can put your workout up, and a story can't be dated to outlive its day
  expect((await ben.db.from('workout_stories').insert(story)).error?.code).toBe('42501');
  const ahead = { ...story, created_at: new Date(Date.now() + 86_400_000).toISOString() };
  expect((await ana.db.from('workout_stories').insert(ahead)).error?.code).toBe('42501');
  await ana.db.from('workout_stories').insert(story).throwOnError();

  expect(await storiesFor(ben)).toHaveLength(1);
  expect(await storiesFor(cat)).toEqual([]);
  const board = async ({ db }: Person) => (await db.rpc('weekly_board').throwOnError()).data.map((r: { display_name: string }) => r.display_name).sort();
  expect(await board(ben)).toEqual(['Ana', 'Ben']);
  expect(await board(cat)).toEqual(['Cat']);

  // Blocking ends both at once
  await ana.db.rpc('block_user', { target: ben.id }).throwOnError();
  expect(await storiesFor(ben)).toEqual([]);
  expect(await board(ben)).toEqual(['Ben']);
});
