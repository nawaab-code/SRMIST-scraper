/** Guards for the rules of a public repository that handles student credentials. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function trackedFiles() {
  try {
    return execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch {
    return null; // not a git checkout (a packed copy): nothing to check
  }
}

test('no .env, cookie, session, capture or screenshot file is tracked or about to be', (t) => {
  const files = trackedFiles();
  if (!files) return t.skip('not a git checkout');
  const risky = files.filter((f) => /(^|\/)(\.env(\..*)?|cookies.*\.json|storage-state.*\.json|.*\.har|.*\.pem|.*\.key|error_.*\.(html|png))$/.test(f) && f !== '.env.example');
  assert.deepEqual(risky, []);
  assert.deepEqual(files.filter((f) => /\.(png|jpe?g|gif|webp)$/i.test(f)), [], 'no images: a screenshot of a signed-in page must never be committed');
});

test('.gitignore covers the credential and capture files', () => {
  const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split('\n');
  for (const pattern of ['.env', '.env.*', 'cookies*.json', 'storage-state*.json', '*-capture/', '*-captures/', 'error_*.html', 'error_*.png', '*.har']) {
    assert.ok(ignore.includes(pattern), `${pattern} must be in .gitignore`);
  }
});

test('every email address in the repository is made up (example.test) or a role address', (t) => {
  const files = trackedFiles();
  if (!files) return t.skip('not a git checkout');
  const allowed = /@(example\.test|srmist\.edu\.in|anthropic\.com|users\.noreply\.github\.com)$/i;
  const offenders = [];
  for (const file of files) {
    if (!/\.(js|json|md|yml|txt)$/.test(file) || file === 'package-lock.json') continue;
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const match of text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) {
      if (!allowed.test(match[0])) offenders.push(`${file}: ${match[0]}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('the library reads no environment variables and writes no files of its own', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        const text = fs.readFileSync(full, 'utf8');
        if (/process\.env/.test(text)) offenders.push(`${path.relative(ROOT, full)}: process.env`);
        // Only the CLI's captcha prompt writes a file (a private temporary one, deleted straight away).
        if (/writeFileSync|createWriteStream|appendFile|storageState|userDataDir|launchPersistentContext/.test(text) && !full.endsWith(path.join('cli', 'input.js'))) {
          offenders.push(`${path.relative(ROOT, full)}: writes to disk or keeps a profile`);
        }
      }
    }
  };
  walk(path.join(ROOT, 'src'));
  walk(path.join(ROOT, 'bin'));
  assert.deepEqual(offenders, []);
});
