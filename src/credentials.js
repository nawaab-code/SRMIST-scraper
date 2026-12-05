/**
 * Validation of the credentials a caller passes in.
 *
 * The portal signs a student in with a NetID and a password. The page says to
 * enter the NetID without `@srmist.edu.in` (a student whose mail address is
 * `abcd@srmist.edu.in` has the NetID `abcd`) and limits the field to six
 * letters and digits. The password is the student's mail password.
 *
 * Nothing here stores them: `validateCredentials` returns a small frozen
 * object that hides the password from `JSON.stringify`, `console.log` and
 * `util.inspect`, so an accidental log line cannot print it.
 */
const { InvalidCredentialsError } = require('./errors');

/** The sign-in page sets `maxlength="6"` on the NetID field. */
const MAX_NETID_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 256;
const MAIL_DOMAIN = '@srmist.edu.in';
const NETID_SHAPE = /^[A-Za-z0-9]+$/;

const inspectSymbol = Symbol.for('nodejs.util.inspect.custom');

/**
 * @param {{ netid?: unknown, password?: unknown }} input
 * @returns {Readonly<{ netid: string, password: string }>} password is non-enumerable
 */
function validateCredentials(input) {
  if (!input || typeof input !== 'object') throw new InvalidCredentialsError('Credentials must be an object with a netid and a password.');
  const { netid, password } = input;
  if (typeof netid !== 'string' || netid.trim() === '') throw new InvalidCredentialsError('A NetID is required.');
  let id = netid.trim();
  if (id.toLowerCase().endsWith(MAIL_DOMAIN)) id = id.slice(0, -MAIL_DOMAIN.length);
  if (!NETID_SHAPE.test(id)) throw new InvalidCredentialsError('The NetID must be letters and digits only, without the mail domain.');
  if (id.length > MAX_NETID_LENGTH) throw new InvalidCredentialsError(`The NetID is longer than the ${MAX_NETID_LENGTH} characters the sign-in page allows.`);
  if (typeof password !== 'string' || password === '') throw new InvalidCredentialsError('A password is required.');
  if (password.length > MAX_PASSWORD_LENGTH) throw new InvalidCredentialsError('The password is too long.');

  const credentials = { netid: id };
  Object.defineProperty(credentials, 'password', { value: password, enumerable: false });
  Object.defineProperty(credentials, inspectSymbol, { value: () => '[Credentials netid=<hidden> password=<hidden>]', enumerable: false });
  return Object.freeze(credentials);
}

module.exports = { validateCredentials, MAX_NETID_LENGTH, MAX_PASSWORD_LENGTH, MAIL_DOMAIN };
