import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The CLI uses the directory name as the project ID. Keep tests separate
// from any linked project and its Docker volumes.
const project = mkdtempSync(join(tmpdir(), 'redy-test-'));
const migrations = join(project, 'supabase', 'migrations');
const local = { cwd: project, stdio: ['ignore', 'pipe', 'inherit'] };

try {
  execSync('supabase init', local);
  cpSync('lib/migrations', migrations, { recursive: true });
  copyFileSync('lib/schema.sql', join(migrations, '000_schema.sql'));

  try {
    // Keep CLI output containing local credentials out of the CI log.
    execSync(
      'supabase start -x realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor',
      { cwd: project, stdio: ['ignore', 'ignore', 'inherit'] },
    );
    const { ANON_KEY } = JSON.parse(execSync('supabase status -o json', local));
    execFileSync('deno', [
      'test', '--no-lock', '--import-map=scripts/backend/import-map.json',
      '--allow-env=LOCAL_ANON_KEY', '--allow-net=127.0.0.1:54321',
      'scripts/backend/backend.test.mjs',
    ], { stdio: 'inherit', env: { ...process.env, LOCAL_ANON_KEY: ANON_KEY } });
  } finally {
    execSync('supabase stop --no-backup', local);
  }
} finally {
  rmSync(project, { recursive: true, force: true });
}
