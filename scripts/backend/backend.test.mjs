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
    xp_logs: { amount: 5, source: 'workout' },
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
