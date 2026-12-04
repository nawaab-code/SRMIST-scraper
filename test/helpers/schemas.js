/** Loads every schema in schema/ into one strict Ajv instance. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');

const SCHEMA_DIR = path.join(__dirname, '..', '..', 'schema');
const schemas = Object.fromEntries(
  fs.readdirSync(SCHEMA_DIR)
    .filter((name) => name.endsWith('.schema.json'))
    .map((name) => [name.replace('.schema.json', ''), JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, name), 'utf8'))]),
);

const ajv = new Ajv2020({ strict: true, allErrors: true, allowUnionTypes: true });
addFormats(ajv);
ajv.addKeyword({ keyword: 'x-status' });
for (const schema of Object.values(schemas)) ajv.addSchema(schema);

const validator = (name) => ajv.getSchema(schemas[name].$id);

function validate(name, document) {
  const check = validator(name);
  assert.equal(check(document), true, `${name} should validate: ${ajv.errorsText(check.errors)}`);
}

function rejects(name, document, message) {
  assert.equal(validator(name)(document), false, message || `${name} should have refused this document`);
}

module.exports = { schemas, validate, rejects, validator, SCHEMA_DIR };
