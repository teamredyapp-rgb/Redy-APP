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
    await expect(person.app.getByText(`In this session · ${group.length}/6`)).toBeVisible(live);
  }
  await beforeStart?.(code);

  const before = group.map(person => person.net.subscriptions);
  await host.button(`Start Link Up · ${group.length} people`).click();
  await Promise.all(group.map(async (person, i) => {
    await expect(person.app.getByLabel(`Link Up is live. ${group.length} lifting.`)).toBeVisible(live);
    await subscribed(person, before[i]);
  }));
  return code;
}

const sets = (n: number) => `${n} set${n === 1 ? '' : 's'}`;

/** Everyone else sees the count on that person's chip and the line for the set itself. */
async function seeSet(viewers: Person[], who: Person, count: number) {
  await Promise.all(viewers.map(async viewer => {
    await expect(viewer.app.getByLabel(`${who.name}: ${sets(count)}`)).toBeVisible(live);
    await expect(viewer.app.getByText(`${who.name} · Bench Press 95 × 8`)).toBeVisible(live);
  }));
}

async function finish(person: Person) {
  await person.button('Finish and save workout').click();
  await person.button('Save and finish').click();
  await expect(person.app.getByText('Link Up complete')).toBeVisible(live);
}

/** People still lifting see the chip turn to Done and the finish line. */
async function seeFinish(viewers: Person[], who: Person, count: number) {
  await Promise.all(viewers.map(async viewer => {
    await expect(viewer.app.getByLabel(`${who.name}: Done`)).toBeVisible(live);
    await expect(viewer.app.getByText(`${who.name} finished · ${count} sets`).first()).toBeVisible(live);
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
  await finish(ben);
  await expect(ben.app.getByText('You trained with Ana.')).toBeVisible();
  for (const person of [ana, ben]) {
    await expect(person.app.getByText('Still lifting')).toHaveCount(0, live);
    await expect(person.app.getByText('+150 XP', { exact: true })).toBeVisible(live);
  }

  await expect.poll(() => rows(ana, code), live).toMatchObject({ status: 'ended', host: ana.id, sets: 2, finishes: 2 });
  const session = await rows(ben, code);
  expect(sorted(session.members)).toEqual(memberOf([ana, ben], { sets: 1, volume: 760, finished: true }));
  for (const person of [ana, ben]) {
    await expect.poll(() => ownRows(person, session.id), live).toEqual({ workouts: [760], xp: { together: 150 } });
  }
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
  // Not only the latest: every chip is right on every phone at the same time.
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
    await expect(person.app.getByText('+225 XP', { exact: true })).toBeVisible(live);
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
  await expect(cam.app.getByText('Leave this Link Up?')).toBeVisible();
  await cam.button('Leave').click();
  await expect(cam.button('Start a Link Up')).toBeVisible();
  await expect.poll(async () => sorted((await rows(ana, code)).members), live)
    .toEqual(memberOf([ana, ben], { sets: 1, volume: 760, finished: false }));

  await ana.button('Add a set to Bench Press').click();
  await ana.check('Log set 2').click();
  await expect(ben.app.getByLabel('Ana: 2 sets')).toBeVisible(live);
  await finish(ana);
  await seeFinish([ben], ana, 2);
  await finish(ben);
  for (const person of [ana, ben]) {
    await expect(person.app.getByText('Still lifting')).toHaveCount(0, live);
    await expect(person.app.getByText('+150 XP', { exact: true })).toBeVisible(live);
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
      await expect(person.app.getByText('In this session · 6/6')).toBeVisible();
    }
  });

  await ana.addBench();
  await seeSet(guests, ana, 1);
  await expect.poll(async () => {
    const session = await rows(guests[4], code);
    return { status: session.status, sets: session.sets, ana: session.members.find(m => m.id === ana.id) };
  }, live).toEqual({ status: 'active', sets: 1, ana: { id: ana.id, sets: 1, volume: 760, finished: false } });
});
