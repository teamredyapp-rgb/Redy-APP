import { expect, test, type Browser } from '@playwright/test';
import { openPhone } from './phone';

type Person = Awaited<ReturnType<typeof openPhone>>;

// Longer than the app's 12 second poll, so a push that never came still shows up.
const live = { timeout: 20_000 };

/** One browser context and one new account per person, each in the phone frame. */
function people(browser: Browser, names: string[]) {
  return Promise.all(names.map(async name => {
    const context = await browser.newContext();
    return openPhone(await context.newPage(), { name });
  }));
}

/** Realtime never pushes a change made before the tab's subscription is live. */
const subscribed = (person: Person, before: number) =>
  expect.poll(() => person.net.subscriptions, live).toBeGreaterThan(before);

async function openLobby(host: Person) {
  await host.button('Start or join').click();
  await host.button('Start a Link Up').click();
  const label = host.app.getByLabel(/^Session code /);
  await expect(label).toBeVisible();
  await subscribed(host, 0);
  return ((await label.getAttribute('aria-label')) ?? '').replace(/\D/g, '');
}

async function enterCode(guest: Person, code: string) {
  await guest.button('Start or join').click();
  await guest.input('6-digit session code').fill(code);
  await guest.button(`Join session ${code}`).click();
}

/** Host opens a session, the guests join by code, the host starts it, everyone lands in the workout. */
async function startTogether(host: Person, guests: Person[], beforeStart?: (code: string) => Promise<void>) {
  const group = [host, ...guests];
  const code = await openLobby(host);
  await Promise.all(guests.map(async guest => {
    await enterCode(guest, code);
    await expect(guest.app.getByText(`Waiting for ${host.name} to start`)).toBeVisible();
  }));
  for (const person of group) {
    await expect(person.app.getByText(`${group.length} of 6`, { exact: true })).toBeVisible(live);
  }
  await beforeStart?.(code);

  const before = group.map(person => person.net.subscriptions);
  await host.button(`Start with ${group.length} people`).click();
  await Promise.all(group.map(async (person, i) => {
    await expect(person.app.getByLabel(`Link Up is live. ${group.length} lifting.`)).toBeVisible(live);
    await subscribed(person, before[i]);
  }));
  return code;
}

const sets = (n: number) => `${n} set${n === 1 ? '' : 's'}`;

/** Everyone else sees that person's count, and the set itself on the card at the top. */
async function seeSet(viewers: Person[], who: Person, count: number) {
  await Promise.all(viewers.map(async viewer => {
    await expect(viewer.app.getByLabel(`${who.name}: ${sets(count)}`)).toBeVisible(live);
    await expect(viewer.app.getByLabel(`${who.name} logged a set. Bench Press. 95 lb × 8 reps`)).toBeVisible(live);
  }));
}

async function finish(person: Person) {
  await person.finish();
  await expect(person.app.getByText('Link Up complete')).toBeVisible(live);
}

/** People still lifting see the count turn to Done, and the card say so. */
async function seeFinish(viewers: Person[], who: Person, count: number) {
  await Promise.all(viewers.map(async viewer => {
    await expect(viewer.app.getByLabel(`${who.name}: Done`)).toBeVisible(live);
    await expect(viewer.app.getByLabel(`${who.name} is done. ${sets(count)} logged`)).toBeVisible(live);
  }));
}

/** The session as the database has it, read as one of its members. */
async function rows(member: Person, code: string) {
  const { data: session } = await member.db.from('linkup_sessions').select('id, status, host_id')
    .eq('code', code).single().throwOnError();
  const { data: members } = await member.db.from('linkup_members')
    .select('user_id, sets_done, volume, finished_at').eq('session_id', session.id).throwOnError();
  const { data: events } = await member.db.from('linkup_events').select('user_id, kind')
    .eq('session_id', session.id).order('id').throwOnError();
  const kinds = (events ?? []).map(event => event.kind);
  return {
    id: session.id as string,
    status: session.status as string,
    host: session.host_id as string,
    members: (members ?? []).map(m => ({
      id: m.user_id as string, sets: m.sets_done as number, volume: Number(m.volume), finished: !!m.finished_at,
    })),
    sets: kinds.filter(kind => kind === 'set').length,
    finishes: kinds.filter(kind => kind === 'finish').length,
  };
}

const memberOf = (group: Person[], done: { sets: number; volume: number; finished: boolean }) =>
  group.map(person => ({ id: person.id, ...done })).sort((a, b) => a.id.localeCompare(b.id));
const sorted = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));

/** Each person's own saved workout and Link Up bonus, which only they can read. */
async function ownRows(person: Person, sid: string) {
  const { data: logs } = await person.db.from('workout_logs').select('total_volume').eq('user_id', person.id).throwOnError();
  const { data: xp } = await person.db.from('xp_logs').select('source, amount').eq('user_id', person.id)
    .like('source', `linkup:${sid}:%`).throwOnError();
  return {
    workouts: (logs ?? []).map(log => Number(log.total_volume)),
    xp: Object.fromEntries((xp ?? []).map(row => [String(row.source).split(':')[2], Number(row.amount)])),
  };
}

test('two people: each sees the other set by set, then the finish', async ({ browser }) => {
  const [ana, ben] = await people(browser, ['Ana', 'Ben']);
  const code = await startTogether(ana, [ben]);

  await ana.addBench();
  await seeSet([ben], ana, 1);
  await ben.addBench();
  await seeSet([ana], ben, 1);

  await finish(ana);
  await expect(ana.app.getByText('You trained with Ben.')).toBeVisible();
  await seeFinish([ben], ana, 1);
  await expect(ana.app.getByText('Still lifting')).toHaveCount(1);
  await expect(ana.app.getByText('Your bonus comes when Ben finishes, if this is your first Link Up today.')).toBeVisible();
  await finish(ben);
  await expect(ben.app.getByText('You trained with Ana.')).toBeVisible();
  for (const person of [ana, ben]) {
    await expect(person.app.getByText('Still lifting')).toHaveCount(0, live);
    await expect(person.app.getByLabel('You earned 150 XP')).toBeVisible(live);
  }

  await expect.poll(() => rows(ana, code), live).toMatchObject({ status: 'ended', host: ana.id, sets: 2, finishes: 2 });
  const session = await rows(ben, code);
  expect(sorted(session.members)).toEqual(memberOf([ana, ben], { sets: 1, volume: 760, finished: true }));
  for (const person of [ana, ben]) {
    await expect.poll(() => ownRows(person, session.id), live).toEqual({ workouts: [760], xp: { together: 150 } });
  }
});

test('a second Link Up on the same day pays nothing, and says why', async ({ browser }) => {
  const group = await people(browser, ['Ana', 'Ben']);
  const [ana, ben] = group;
  const { data: first } = await ana.db.rpc('create_linkup', { p_plan: null }).throwOnError();
  await ben.db.rpc('join_linkup', { p_code: first.code }).throwOnError();
  for (const { db, id } of group) {
    const sets_detail = [{ exercise_id: 'row', name: 'Barbell Row', muscle: 'Back', sets: [{ type: 'WS', weight: '95', reps: '8' }] }];
    // Dated here, like the finish: the clock of the database can be a few ms ahead of this one
    await db.from('workout_logs').insert({ user_id: id, workout_name: 'Push', sets_detail, logged_at: new Date().toISOString() }).throwOnError();
    await db.from('linkup_members').update({ sets_done: 1, finished_at: new Date().toISOString() })
      .eq('session_id', first.id).eq('user_id', id).throwOnError();
  }
  const utc_offset = -new Date().getTimezoneOffset(); // the day where the phones are
  for (const { db } of group) expect((await db.rpc('claim_linkup_xp', { sid: first.id, utc_offset }).throwOnError()).data).toBe(150);

  await startTogether(ana, [ben]);
  for (const person of group) await person.addBench();
  for (const person of group) await finish(person);
  for (const person of group) {
    await expect(person.app.getByText('No bonus for this one. Link Ups pay once a day, when you and a partner both save a workout.')).toBeVisible(live);
  }
});

for (const where of ['on the summary', 'when Today opens again']) {
  test(`a finish that got lost is sent again ${where}, and pays both`, async ({ browser }) => {
    const [ana, ben] = await people(browser, ['Ana', 'Ben']);
    let lost = 0, signal = false;
    await ana.page.context().route(/\/rest\/v1\/linkup_members/, async route => {
      if (signal || !route.request().postData()?.includes('finished_at')) return route.fallback();
      lost += 1;
      await route.abort('internetdisconnected');
    });
    const code = await startTogether(ana, [ben]);
    for (const person of [ana, ben]) await person.addBench();

    await finish(ana);
    const finishedBy = Date.now();
    expect(lost).toBeGreaterThan(0);
    if (where === 'on the summary') {
      signal = true; // she just stays on it
      await seeFinish([ben], ana, 1);
      await finish(ben);
      await expect(ana.app.getByLabel('You earned 150 XP')).toBeVisible(live);
    } else {
      await ana.button('Done').click();
      await finish(ben);
      await expect(ben.app.getByText('Your bonus comes when Ana finishes, if this is your first Link Up today.')).toBeVisible(live);
      signal = true;
      await ana.app.getByRole('tab', { name: 'Train' }).click();
      await ana.app.getByRole('tab', { name: 'Today' }).click();
    }
    await expect(ben.app.getByLabel('You earned 150 XP')).toBeVisible(live);

    const { id: sid, finishes } = await rows(ana, code);
    expect(finishes).toBe(2);
    for (const person of [ana, ben]) await expect.poll(() => ownRows(person, sid), live).toEqual({ workouts: [760], xp: { together: 150 } });
    // With the time she finished, not the time it arrived: the workout is looked up by it
    const { data: row } = await ana.db.from('linkup_members').select('finished_at').eq('session_id', sid).eq('user_id', ana.id).single().throwOnError();
    expect(Date.parse(row!.finished_at)).toBeLessThanOrEqual(finishedBy);
  });
}

test('a slow finish keeps your sets, and an app closed in it lets go of the Link Up', async ({ browser }) => {
  const [ana, ben] = await people(browser, ['Ana', 'Ben']);
  const code = await startTogether(ana, [ben]);
  for (const person of [ana, ben]) await person.addBench();
  // Her finish arrives. The question about the bonus gets no answer.
  const claim = /\/rpc\/claim_linkup_xp/;
  await ana.page.context().route(claim, () => {});
  await ana.finish();
  await expect(ana.app.getByText('Finishing workout')).toBeVisible();
  const mine = async () => (await rows(ana, code)).members.find(m => m.id === ana.id);
  const done = { id: ana.id, sets: 1, volume: 760, finished: true };
  await expect.poll(mine, live).toEqual(done);
  await ana.page.waitForTimeout(2_500); // her totals go out 1.2 seconds after a change
  expect(await mine()).toEqual(done);

  await ana.page.context().unroute(claim);
  await ana.reload();
  await ana.start.click();
  await expect(ana.app.getByLabel('Pick your first lift')).toBeVisible();
  await expect(ana.app.getByLabel(/^Link Up is live/)).toHaveCount(0);

  await finish(ben);
  await ana.button('End workout').click();
  await ana.app.getByRole('tab', { name: 'Today' }).click();
  const { id: sid } = await rows(ana, code);
  for (const person of [ana, ben]) await expect.poll(() => ownRows(person, sid), live).toEqual({ workouts: [760], xp: { together: 150 } });
});

test('three people: each sees both of the others, and all three finish', async ({ browser }) => {
  test.slow();
  const group = await people(browser, ['Ana', 'Ben', 'Cam']);
  const [ana, ben, cam] = group;
  const code = await startTogether(ana, [ben, cam]);

  for (const person of group) {
    await person.addBench();
    await seeSet(group.filter(other => other !== person), person, 1);
  }
  // Not only the latest: every count is right on every phone at the same time.
  for (const person of group) {
    for (const other of group.filter(other => other !== person)) {
      await expect(person.app.getByLabel(`${other.name}: 1 set`)).toBeVisible();
    }
  }

  await finish(ana);
  await seeFinish([ben, cam], ana, 1);
  await finish(ben);
  await seeFinish([cam], ben, 1);
  await expect(cam.app.getByLabel('Ana: Done')).toBeVisible();
  await expect(ana.app.getByText('Still lifting')).toHaveCount(1, live);
  await finish(cam);
  for (const person of group) {
    await expect(person.app.getByText('Finished', { exact: true })).toHaveCount(3, live);
    await expect(person.app.getByLabel('You earned 225 XP')).toBeVisible(live);
  }

  await expect.poll(() => rows(ana, code), live).toMatchObject({ status: 'ended', sets: 3, finishes: 3 });
  const session = await rows(cam, code);
  expect(sorted(session.members)).toEqual(memberOf(group, { sets: 1, volume: 760, finished: true }));
  for (const person of group) {
    await expect.poll(() => ownRows(person, session.id), live)
      .toEqual({ workouts: [760], xp: { together: 150, full_squad: 75 } });
  }
});

test('three people: one leaves mid-session and the other two carry on and finish', async ({ browser }) => {
  test.slow();
  const group = await people(browser, ['Ana', 'Ben', 'Cam']);
  const [ana, ben, cam] = group;
  const code = await startTogether(ana, [ben, cam]);
  for (const person of group) {
    await person.addBench();
    await seeSet(group.filter(other => other !== person), person, 1);
  }

  await cam.button('Leave workout').click();
  await cam.button('Leave').click();
  await cam.button('Open session').click();
  await cam.button('Leave Link Up').click();
  await expect(cam.heading('Leave this Link Up?')).toBeVisible();
  await cam.button('Leave').click();
  await expect(cam.button('Start a Link Up')).toBeVisible();
  await expect.poll(async () => sorted((await rows(ana, code)).members), live)
    .toEqual(memberOf([ana, ben], { sets: 1, volume: 760, finished: false }));

  await ana.button('Log set 2').click(); // the same numbers again
  await expect(ben.app.getByLabel('Ana: 2 sets')).toBeVisible(live);
  await finish(ana);
  await seeFinish([ben], ana, 2);
  await finish(ben);
  for (const person of [ana, ben]) {
    await expect(person.app.getByText('Still lifting')).toHaveCount(0, live);
    await expect(person.app.getByLabel('You earned 150 XP')).toBeVisible(live);
  }

  await expect.poll(() => rows(ana, code), live).toMatchObject({ status: 'ended', finishes: 2 });
  const session = await rows(ben, code);
  expect(sorted(session.members)).toEqual(sorted([
    { id: ana.id, sets: 2, volume: 1520, finished: true },
    { id: ben.id, sets: 1, volume: 760, finished: true },
  ]));
  await expect.poll(() => ownRows(ana, session.id), live).toEqual({ workouts: [1520], xp: { together: 150 } });
  await expect.poll(() => ownRows(ben, session.id), live).toEqual({ workouts: [760], xp: { together: 150 } });
});

test('six people fill a session, a seventh is refused, and a set reaches the other five', async ({ browser }) => {
  test.setTimeout(240_000);
  const everyone = await people(browser, ['Ana', 'Ben', 'Cam', 'Dee', 'Eli', 'Fay', 'Gus']);
  const group = everyone.slice(0, 6);
  const [ana, ...guests] = group;
  const gus = everyone[6];

  const code = await startTogether(ana, guests, async code => {
    await enterCode(gus, code);
    await expect(gus.app.getByText('That session is full (6 people at most).')).toBeVisible();
    await expect(gus.input('6-digit session code')).toHaveValue(code); // still on the join screen
    const session = await rows(ana, code);
    expect(sorted(session.members)).toEqual(memberOf(group, { sets: 0, volume: 0, finished: false }));
    expect(session.status).toBe('lobby');
    for (const person of group) {
      await expect(person.app.getByText('6 of 6', { exact: true })).toBeVisible();
    }
  });

  await ana.addBench();
  await seeSet(guests, ana, 1);
  await expect.poll(async () => {
    const session = await rows(guests[4], code);
    return { status: session.status, sets: session.sets, ana: session.members.find(m => m.id === ana.id) };
  }, live).toEqual({ status: 'active', sets: 1, ana: { id: ana.id, sets: 1, volume: 760, finished: false } });
});
