import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

// The CLI uses the directory name as the project ID. Keep tests separate
// from any linked project and its Docker volumes.
const project = mkdtempSync(join(tmpdir(), 'redy-test-'));
const migrations = join(project, 'supabase', 'migrations');
const local = { cwd: project, stdio: ['ignore', 'pipe', 'inherit'] };

try {
  execSync('supabase init', local);
  cpSync('lib/migrations', migrations, { recursive: true });
  copyFileSync('lib/schema.sql', join(migrations, '000_schema.sql'));

  const web = process.argv[2] === '--web';
  // Link Up pushes sets and finishes over Realtime, so only the browser suite starts it.
  const skip = (web ? '' : 'realtime,')
    + 'storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor';
  try {
    // Keep CLI output containing local credentials out of the CI log.
    execSync(`supabase start -x ${skip}`, { cwd: project, stdio: ['ignore', 'ignore', 'inherit'] });
    const { ANON_KEY, API_URL } = JSON.parse(execSync('supabase status -o json', local));
    if (API_URL !== 'http://127.0.0.1:54321' || !ANON_KEY) throw new Error('Expected local Supabase');
    const options = { stdio: 'inherit', env: { ...process.env, LOCAL_ANON_KEY: ANON_KEY } };
    if (web) {
      const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
      execFileSync(process.execPath, [cli, 'test', ...process.argv.slice(3)], options);
    } else {
      execFileSync('deno', [
        'test', '--no-lock', '--import-map=scripts/backend/import-map.json',
        '--allow-env=LOCAL_ANON_KEY', '--allow-net=127.0.0.1:54321',
        'scripts/backend/backend.test.mjs',
      ], options);

      // First what the README says to do after running 003 again, so the rules must survive that too.
      const input = [
        'lib/migrations/003_friends_and_link_up.sql', 'lib/migrations/004_reports_and_blocks.sql',
        'lib/migrations/010_link_up_xp_from_saved_workouts.sql', 'scripts/backend/rules.sql',
      ].map(file => readFileSync(file, 'utf8')).join('\n');
      const { stderr } = spawnSync('docker', [
        'exec', '-i', `supabase_db_${basename(project)}`, 'psql', '-qU', 'postgres', '-v', 'ON_ERROR_STOP=1',
      ], { input, encoding: 'utf8' });
      const result = /PURPOSE\. (\d+ checks, 0 bad)/.exec(stderr);
      if (!result) throw new Error(`Database rules failed\n${stderr}`);
      console.log(`Database rules: ${result[1]}`);
    }
  } finally {
    execSync('supabase stop --no-backup', local);
  }
} finally {
  rmSync(project, { recursive: true, force: true });
}
