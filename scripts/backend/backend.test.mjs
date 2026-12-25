import assert from 'node:assert/strict';
import {
  fetchFoodLogsForDate, fetchLastWorkoutLogByName, fetchProfile, fetchWeightLogsSince,
  insertFoodLog, insertWorkoutLog, logWeight, upsertProfile,
} from '../../lib/database.ts';
import { localClient, supabase } from './local-client.mjs';

async function register(client) {
  const credentials = { email: `${crypto.randomUUID()}@example.com`, password: crypto.randomUUID() };
  const { data, error } = await client.auth.signUp(credentials);
  assert.ifError(error);
  assert.ok(data.session);
  return { id: data.user.id, credentials };
}

Deno.test('Register, sign out and sign back in with the same account', async () => {
  const client = localClient();
  const { id, credentials } = await register(client);
  assert.ifError((await client.auth.signOut()).error);
  assert.equal((await client.auth.getSession()).data.session, null);
  const login = await client.auth.signInWithPassword(credentials);
  assert.ifError(login.error);
  assert.equal(login.data.session.user.id, id);
});

Deno.test('Save and reload a workout with its sets', async () => {
  const { id } = await register(supabase);
  await upsertProfile({ id });
  const workout = {
    user_id: id, workout_name: 'Leg day', duration: 900, exercises: 1, total_volume: 400,
    sets_detail: [{
      exercise_id: 'squat', name: 'Squat', muscle: 'Legs',
      sets: [{ type: 'normal', weight: '50', reps: '8' }],
    }],
  };
  await insertWorkoutLog(workout);
  const saved = await fetchLastWorkoutLogByName(id, workout.workout_name);
  assert.ok(saved?.id);
  assert.partialDeepStrictEqual(saved, workout);
});

Deno.test('Save and reload food, weight history and current profile weight', async () => {
  const { id } = await register(supabase);
  await logWeight(id, 166);
  await logWeight(id, 165.5);
  assert.equal((await fetchProfile(id)).current_weight, 165.5);
  const weights = await fetchWeightLogsSince(id, 1);
  assert.deepEqual(weights.map(row => row.weight_lbs), [166, 165.5]);

  const meal = {
    user_id: id, food_name: 'Oats', meal_type: 'breakfast',
    calories: 150, protein: 5, carbs: 27, fat: 2.5,
  };
  const saved = await insertFoodLog(meal);
  const meals = await fetchFoodLogsForDate(id, new Date(saved.logged_at));
  assert.equal(meals.length, 1);
  assert.partialDeepStrictEqual(meals[0], { ...meal, id: saved.id });
});

Deno.test('Private records stay with their owner', async (t) => {
  const { id } = await register(supabase);
  const other = localClient();
  const second = await register(other);
  assert.notEqual(id, second.id);
  const rows = {
    profiles: { username: 'Owner' },
    food_logs: { food_name: 'Toast', calories: 90, protein: 3, carbs: 15, fat: 2, meal_type: 'snack' },
    workout_logs: { workout_name: 'Leg day' },
    weight_logs: { weight_lbs: 170 },
    recovery_logs: { sleep_hours: 8, energy_level: 4, soreness: 1, mood: 3, score: 80 },
    workout_templates: { name: 'Push' },
    custom_exercises: { name: 'Cable curl' },
    exercise_favorites: { exercise_id: 'squat' },
  };

  for (const [table, fields] of Object.entries(rows)) {
    await t.step(table, async () => {
      const key = table === 'profiles' ? 'id' : 'user_id';
      const row = { [key]: id, ...fields };
      const foreign = other.from(table);

      // A second account cannot create a record in the owner's name.
      const { error } = await foreign.insert(row);
      assert.equal(error?.code, '42501', 'Expected a row security violation');
      const { data: record } = await supabase.from(table).insert(row).select().single().throwOnError();
      const match = query => query.eq('id', record.id).throwOnError();

      // Row policies hide the record, so each operation must affect zero rows.
      assert.deepEqual((await match(foreign.select())).data, []);
      const change = table === 'profiles' ? { username: 'Changed' } : { user_id: second.id };
      assert.deepEqual((await match(foreign.update(change).select())).data, []);
      assert.deepEqual((await match(foreign.delete().select())).data, []);
      const remaining = await match(supabase.from(table).select());
      assert.deepEqual(remaining.data, [record]);
    });
  }
});

/** Something to log for each daily goal. */
const GOAL_LOGS = {
  recovery: ['recovery_logs', { sleep_hours: 8, energy_level: 4, soreness: 1, mood: 3, score: 80 }],
  nutrition: ['food_logs', { food_name: 'Toast', calories: 90, protein: 3, carbs: 15, fat: 2, meal_type: 'snack' }],
  training: ['workout_logs', { workout_name: 'Leg day' }],
};
const claim = async (client, goal, utc_offset = 0) => {
  const { data, error } = await client.rpc('claim_daily_goal', { goal, utc_offset });
  return error ? error.message : data;
};
const xpOf = async (client) => (await client.from('xp_logs').select('amount, source').throwOnError()).data;

Deno.test('A daily goal pays 100 XP once a day, and only for something logged that day', async (t) => {
  const me = localClient();
  const friend = localClient();
  const { id } = await register(me);
  const { id: friendId } = await register(friend);
  await me.from('profiles').insert({ id }).throwOnError();
  await friend.from('profiles').insert({ id: friendId }).throwOnError();

  for (const [goal, [table, fields]] of Object.entries(GOAL_LOGS)) {
    await t.step(goal, async () => {
      assert.equal(await claim(me, goal), 'nothing_logged');
      const old = new Date(Date.now() - 26 * 3_600_000).toISOString();
      await me.from(table).insert({ user_id: id, ...fields, logged_at: old }).throwOnError();
      assert.equal(await claim(me, goal), 'nothing_logged', 'Yesterday does not count');

      await me.from(table).insert({ user_id: id, ...fields }).throwOnError();
      assert.equal(await claim(friend, goal), 'nothing_logged', 'Somebody else logged it');
      // Taps from two phones at once still pay once
      const paid = await Promise.all(Array.from({ length: 6 }, () => claim(me, goal)));
      assert.deepEqual(paid.sort((a, b) => b - a), [100, 0, 0, 0, 0, 0]);
    });
  }
  assert.equal(await claim(me, 'anything'), 'nothing_logged');
  assert.deepEqual((await xpOf(me)).map(x => x.amount), [100, 100, 100]);
  assert.deepEqual(await xpOf(friend), []);
  assert.match(String(await claim(localClient(), 'training')), /permission denied/);
});

Deno.test('A daily goal goes by the day where you are', async (t) => {
  for (const [place, offset] of [['Honolulu', -600], ['Chicago', -300], ['Mumbai', 330], ['Kiritimati', 840]]) {
    await t.step(place, async () => {
      const me = localClient();
      const { id } = await register(me);
      await me.from('profiles').insert({ id }).throwOnError();
      const ahead = offset * 60_000;
      const midnight = Math.floor((Date.now() + ahead) / 86_400_000) * 86_400_000 - ahead;
      const log = at => me.from('workout_logs')
        .insert({ user_id: id, workout_name: 'Leg day', logged_at: new Date(at).toISOString() }).throwOnError();

      await log(midnight - 1000);
      assert.equal(await claim(me, 'training', offset), 'nothing_logged');
      await log(midnight);
      assert.equal(await claim(me, 'training', offset), 100);
      const day = new Date(midnight + ahead).toISOString().slice(0, 10);
      assert.deepEqual(await xpOf(me), [{ amount: 100, source: `goal_training:${day}` }]);
    });
  }
});

Deno.test('Nobody can write XP themselves', async () => {
  const me = localClient();
  const { id } = await register(me);
  await me.from('profiles').insert({ id }).throwOnError();
  await me.from('workout_logs').insert({ user_id: id, workout_name: 'Leg day' }).throwOnError();
  assert.equal(await claim(me, 'training'), 100);
  const before = await xpOf(me);

  const xp = me.from('xp_logs');
  const denied = [
    await xp.insert({ user_id: id, amount: 5000, source: 'workout' }),
    await xp.update({ amount: 5000 }).eq('user_id', id),
    await xp.delete().eq('user_id', id),
  ];
  assert.deepEqual(denied.map(r => r.error?.code), ['42501', '42501', '42501']);
  assert.deepEqual(await xpOf(me), before);
});

Deno.test('A friend request can be accepted, but not changed into somebody else', async () => {
  const [me, asker, stranger] = [localClient(), localClient(), localClient()];
  const [mine, theirs, strangers] = await Promise.all([me, asker, stranger].map(async (client) => {
    const { id } = await register(client);
    await client.from('profiles').insert({ id }).throwOnError();
    return id;
  }));
  await asker.rpc('send_friend_request', { target: mine }).throwOnError();
  const request = me.from('friendships');

  const forged = await request.update({ requester_id: strangers, status: 'accepted' }).eq('addressee_id', mine);
  assert.equal(forged.error?.code, '42501');
  const { data } = await request.update({ status: 'accepted' }).eq('addressee_id', mine).select('requester_id, status').throwOnError();
  assert.deepEqual(data, [{ requester_id: theirs, status: 'accepted' }]);
  assert.deepEqual((await stranger.rpc('my_friends').throwOnError()).data, []);
});

// ─── Link Up ───────────────────────────────────────────────────────────────────

const account = async () => {
  const db = localClient();
  const { id } = await register(db);
  await db.from('profiles').insert({ id }).throwOnError();
  return { db, id };
};
const bench = (weight, reps = '8') => [{
  exercise_id: 'bench', name: 'Bench Press', muscle: 'Chest', sets: [{ type: 'WS', weight: String(weight), reps }],
}];
const DAY_MS = 86_400_000;
const saveWorkout = ({ db, id }, sets_detail, logged_at = new Date()) => db.from('workout_logs')
  .insert({ user_id: id, workout_name: 'Push', duration: 1800, sets_detail, logged_at: logged_at.toISOString() }).throwOnError();
/** What the phone writes on its own row when you finish. It can claim anything here. */
const report = ({ db, id }, sid, pr_count = 0) => db.from('linkup_members')
  .update({ sets_done: 3, volume: 760, pr_count, finished_at: new Date().toISOString() })
  .eq('session_id', sid).eq('user_id', id).throwOnError();
const linkUp = async (host, ...guests) => {
  const { data } = await host.db.rpc('create_linkup', { p_plan: null }).throwOnError();
  for (const guest of guests) await guest.db.rpc('join_linkup', { p_code: data.code }).throwOnError();
  return data.id;
};
const claimLinkUp = async ({ db }, sid, utc_offset = 0) => (await db.rpc('claim_linkup_xp', { sid, utc_offset }).throwOnError()).data;
const rewardsOf = async ({ db }, sid) => Object.fromEntries((await xpOf(db))
  .filter(x => x.source.startsWith(`linkup:${sid}:`)).map(x => [x.source.split(':')[2], x.amount]));

Deno.test('A Link Up pays for saved workouts, not for what a phone reports', async () => {
  const [ana, ben] = [await account(), await account()];
  const sid = await linkUp(ana, ben);
  await report(ana, sid, 5);
  await report(ben, sid, 5);
  assert.deepEqual([await claimLinkUp(ana, sid), await claimLinkUp(ben, sid)], [0, 0], 'Nobody saved a workout');

  await saveWorkout(ana, bench(95));
  await report(ana, sid, 5);
  assert.equal(await claimLinkUp(ana, sid), 0, 'Ben has not saved one yet');
  await saveWorkout(ben, bench(95));
  await report(ben, sid, 5);
  // Both phones ask several times at once; it is paid once, without the made-up records
  const paid = await Promise.all(Array.from({ length: 5 }, () => claimLinkUp(ana, sid)));
  assert.deepEqual(paid.sort((a, b) => b - a), [150, 0, 0, 0, 0]);
  assert.equal(await claimLinkUp(ben, sid), 150);
  assert.deepEqual(await rewardsOf(ana, sid), { together: 150 });

  const { data: session } = await ana.db.from('linkup_sessions').select('status').eq('id', sid).single().throwOnError();
  assert.equal(session.status, 'ended');
  assert.equal((await ana.db.from('linkup_workouts').select()).error?.code, '42501', 'Only the database sees what it counted');
});

Deno.test('Link Up records come from your own saved history', async () => {
  const squad = [await account(), await account(), await account()];
  const [ana, ben, cam] = squad;
  const yesterday = new Date(Date.now() - DAY_MS);
  await saveWorkout(ana, bench(90), yesterday);
  await saveWorkout(ben, bench(90), yesterday);
  await saveWorkout(cam, bench(100), yesterday);
  const sid = await linkUp(ana, ben, cam);
  for (const person of squad) {
    await saveWorkout(person, bench(95));
    await report(person, sid);
  }
  for (const person of squad) await claimLinkUp(person, sid);
  const both = { together: 150, prs: 50, double_pr: 100, full_squad: 75 };
  assert.deepEqual(await rewardsOf(ana, sid), both);
  assert.deepEqual(await rewardsOf(ben, sid), both);
  assert.deepEqual(await rewardsOf(cam, sid), { together: 150, full_squad: 75 }, 'Less than last time is no record');
});

Deno.test('One Link Up a day pays, and a workout counts for one Link Up', async (t) => {
  const [ana, ben, cam] = [await account(), await account(), await account()];
  await t.step('a second one with new workouts', async () => {
    for (const expected of [150, 0]) {
      const sid = await linkUp(ana, ben);
      for (const person of [ana, ben]) {
        await saveWorkout(person, bench(95));
        await report(person, sid);
      }
      assert.deepEqual([await claimLinkUp(ana, sid), await claimLinkUp(ben, sid)], [expected, expected]);
    }
    assert.equal((await ana.db.rpc('claim_recent_linkup_xp').throwOnError()).data, 0, 'Not later either');
  });
  await t.step('it goes by the calendar day where you are', async () => {
    const day = offset => new Date(Date.now() + offset * 60_000).toISOString().slice(0, 10);
    // Somewhere on earth it is always another day than in London
    const elsewhere = [-720, 840].find(offset => day(offset) !== day(0));
    const [fay, gus] = [await account(), await account()];
    const finishTogether = async () => {
      const sid = await linkUp(fay, gus);
      for (const person of [fay, gus]) {
        await saveWorkout(person, bench(95));
        await report(person, sid);
      }
      return sid;
    };
    const [first, second, third] = [await finishTogether(), await finishTogether(), await finishTogether()];
    assert.equal(await claimLinkUp(fay, first), 150);
    assert.equal(await claimLinkUp(fay, second), 0, 'The same day');
    assert.equal(await claimLinkUp(fay, second, elsewhere), 150, 'Another day');
    assert.equal(await claimLinkUp(fay, third, elsewhere), 0, 'That day is taken too');
    // Both phones of one person, with one Link Up each
    const both = await Promise.all([first, second, third].flatMap(sid => [claimLinkUp(gus, sid), claimLinkUp(gus, sid)]));
    assert.equal(both.reduce((a, b) => a + b, 0), 150);
  });
  await t.step('one workout in two sessions, or one from before', async () => {
    const [dee, eli] = [await account(), await account()];
    await saveWorkout(eli, bench(95), new Date(Date.now() - DAY_MS));
    const [first, second] = [await linkUp(cam, dee), await linkUp(cam, eli)];
    await saveWorkout(cam, bench(95));
    await saveWorkout(dee, bench(95));
    for (const [person, sid] of [[cam, first], [dee, first], [cam, second], [eli, second]]) await report(person, sid);
    assert.equal(await claimLinkUp(eli, second), 0, 'Eli trained yesterday');
    assert.equal(await claimLinkUp(dee, first), 0, 'Cam’s workout went to the other one');
  });
});

Deno.test('A broken workout from a partner does not break your Link Up', async () => {
  for (const broken of [{ a: 1 }, 'x', [1, null, { name: 5, sets: 'x' }], [{ name: 'Bench Press', sets: [7, { weight: '-1e99', reps: {} }] }]]) {
    const [ana, ben] = [await account(), await account()];
    const sid = await linkUp(ana, ben);
    await saveWorkout(ana, bench(95));
    await saveWorkout(ben, broken);
    for (const person of [ana, ben]) await report(person, sid);
    assert.ok([0, 150].includes(await claimLinkUp(ana, sid)));
  }
});
