// MAHSR Connect test runner. Runs every file in tests/*.js and reports PASS/FAIL counts.
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'run.js').sort();

let total = 0, pass = 0, fail = 0;
(async () => {
  for (const f of files) {
    total++;
    const mod = path.join(dir, f);
    // Each test file runs its own process via require; capture exit code by spawning.
    const { spawnSync } = require('child_process');
    const res = spawnSync(process.execPath, [mod], {
      cwd: __dirname,
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, MAHSR_DISABLE_LLM: '1' },
    });
    process.stdout.write(res.stdout || '');
    if (res.stderr) process.stderr.write(res.stderr);
    const ok = res.status === 0;
    console.log((ok ? 'PASS' : 'FAIL') + ' test file: ' + f + (ok ? '' : ` (exit ${res.status})`));
    if (ok) pass++; else fail++;
  }
  console.log(`\n== ${pass}/${total} test files passed, ${fail} failed ==`);
  process.exit(fail === 0 ? 0 : 1);
})();
