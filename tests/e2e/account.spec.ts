import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { openPhone } from './phone';

// Today may still be loading when a test is done with it
test.afterEach(({ page }) => page.context().unrouteAll({ behavior: 'ignoreErrors' }));

test('a new account: sign up, five steps of setup, and Today with the answers saved', async ({ page }) => {
  const phone = await openPhone(page, { signIn: false });
  const { app, button, input, heading } = phone;
  const email = crypto.randomUUID() + '@example.test';
  const password = crypto.randomUUID();

  await button('Get started').click();
  await input('Email').fill(email);
  await input('Password').fill(password);
  await input('Password again').fill('something else');
  await button('Create account').click();
  await expect(app.getByText("Passwords don't match.", { exact: true })).toBeVisible();
  await input('Password again').fill(password);
  await input('Your age').fill('24');
  await button('Create account').click();

  await expect(heading('About you')).toBeVisible({ timeout: 20_000 });
  await expect(button('Next. Add your first name to continue')).toBeDisabled();
  await input('First name').fill('Rae');
  await input('Age in years').fill('24');
  await button('Next').click();

  await expect(heading('Your body')).toBeVisible();
  await input('Weight in pounds').fill('172.4');
  await button('Goal weight, more').click(); // starts from the weight above
  await button('Goal weight, more').click();
  await button('Height, more').click(); // starts from 5 ft 8
  await button('Height, more').click();
  await button('Next').click();

  await app.getByRole('radio', { name: /^Build muscle\./ }).click();
  await button('Next').click();
  await app.getByRole('radio', { name: /^Moderately active\./ }).click();
  await button('Next').click();

  await expect(heading("You're Redy, Rae")).toBeVisible();
  await expect(app.getByLabel(/^\d{4} calories a day$/)).toBeVisible();
  await button("Let's train").click();
  await phone.ready();

  const db = createClient('http://127.0.0.1:54321', process.env.LOCAL_ANON_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
  await expect.poll(async () => (await db.from('profiles').select('*').eq('id', data.user.id).maybeSingle()).data).toMatchObject({
    username: 'Rae', age: 24, current_weight: 172.4, goal_weight: 173.4, goal: 'build_muscle', activity_level: 'moderately_active', unit_system: 'imperial',
  });
});

test('signing out while your data still loads never shows it to the next account', async ({ page }) => {
  const phone = await openPhone(page, { name: 'Ana' });
  const { app, button, input, heading, id } = phone;
  const ben = { email: crypto.randomUUID() + '@example.test', password: crypto.randomUUID() };
  const other = createClient('http://127.0.0.1:54321', process.env.LOCAL_ANON_KEY!, { auth: { persistSession: false } });
  const { data, error } = await other.auth.signUp(ben);
  if (error) throw error;
  await other.from('profiles').insert({ id: data.user!.id, username: 'Ben', goal: 'muscle', activity_level: 'moderate' }).throwOnError();

  const held: (() => void)[] = [];
  await page.context().route(url => url.pathname.endsWith('/food_logs') && url.search.includes(id), async route => {
    await new Promise<void>(go => held.push(go));
    await route.fallback();
  });
  await app.getByRole('tab', { name: 'Today' }).click();
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await button('Account').click();
  await button('Sign out').click();

  await button('I have an account').click();
  await input('Email').fill(ben.email);
  await input('Password').fill(ben.password);
  await button('Sign in').click();
  await phone.ready();
  const late = page.waitForResponse(r => r.url().includes('/food_logs') && r.url().includes(id));
  held.forEach(go => go());
  await late;
  // Still on Today: opening another tab loads everything again
  await button('Account').click();
  await expect(heading('Ben')).toBeVisible();
});

test('a wrong password says so, and the right one signs in', async ({ page }) => {
  const phone = await openPhone(page, { signIn: false });
  const { app, button, input, credentials } = phone;
  await button('I have an account').click();
  await input('Email').fill(credentials.email);
  await input('Password').fill('not the password');
  await button('Sign in').click();
  await expect(app.getByText(/^That email or password doesn't look right/)).toBeVisible();
  await input('Password').fill(credentials.password);
  await button('Sign in').click();
  await phone.ready();
});
