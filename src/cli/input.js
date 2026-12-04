/**
 * Where the command line gets credentials and the captcha answer: stdin or an
 * interactive prompt. Never argv, never the environment, never a file.
 *
 * - Piped stdin: one JSON object, `{"netid": "...", "password": "..."}`.
 * - A terminal: it asks for the NetID and then the password (not echoed).
 * - Captcha, `--captcha prompt` only: the captcha picture is saved to a
 *   private temporary folder, its path is printed, and the answer is asked for
 *   in the terminal. The picture is deleted straight afterwards.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { InvalidCredentialsError } = require('../errors');

const SHAPE_MESSAGE = 'stdin must be one JSON object: {"netid": "...", "password": "..."}.';

/** Reads all of a stream as text. */
async function readAll(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

/** Parses the JSON a caller piped in. The error never echoes the input. */
function parseCredentialsJson(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new InvalidCredentialsError(SHAPE_MESSAGE);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InvalidCredentialsError(SHAPE_MESSAGE);
  return { netid: value.netid, password: value.password };
}

/** Asks one question on stderr; `secret` hides what is typed. */
function ask(question, { secret = false, input = process.stdin, output = process.stderr } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input, output, terminal: true });
    if (secret) {
      rl._writeToOutput = (text) => { if (text.includes(question)) output.write(text); };
    }
    rl.question(question, (answer) => {
      if (secret) output.write('\n');
      rl.close();
      resolve(answer.trim());
    });
  });
}

/** Credentials from piped stdin, or from the terminal when stdin is one. */
async function readCredentials({ stdin = process.stdin, stderr = process.stderr } = {}) {
  if (stdin.isTTY) {
    const netid = await ask('NetID (without @srmist.edu.in): ', { input: stdin, output: stderr });
    const password = await ask('Password: ', { secret: true, input: stdin, output: stderr });
    return { netid, password };
  }
  return parseCredentialsJson(await readAll(stdin));
}

/**
 * A captcha function for `--captcha prompt`: saves the picture to a private
 * temporary folder, says where it is, asks for the text, and deletes the
 * picture whatever happens.
 */
function promptForCaptcha({ stdin = process.stdin, stderr = process.stderr, tmpdir = os.tmpdir() } = {}) {
  return async (png) => {
    const dir = fs.mkdtempSync(path.join(tmpdir, 'srmist-captcha-'));
    const file = path.join(dir, 'captcha.png');
    try {
      fs.writeFileSync(file, png, { mode: 0o600 });
      stderr.write(`The captcha picture is at ${file}\n`);
      return await ask('Captcha text: ', { input: stdin, output: stderr });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

module.exports = { readCredentials, parseCredentialsJson, readAll, promptForCaptcha };
