const { test } = require('node:test');
const assert = require('node:assert/strict');
const { stripNonContent, parseAttributes, extractForms, extractScriptSources } = require('../src/html');

test('comments, scripts, styles and noscript blocks are removed, however they are nested or malformed', () => {
  const html = '<p>a</p><!-- <form id="x"></form> --><script>var f = "<form>";</script><style>x{}</style><noscript><form></form></noscript><p>b</p>';
  assert.equal(stripNonContent(html), '<p>a</p><p>b</p>');
  assert.equal(stripNonContent('<p>a<!-- never closed <form>'), '<p>a');
  assert.equal(stripNonContent('<!-<!-- x -->- <form> -->'), '');
  assert.equal(stripNonContent('<SCRIPT >x</SCRIPT  ><p>y</p>'), '<p>y</p>');
});

test('large hostile input is handled in linear time', () => {
  const started = Date.now();
  stripNonContent('<!--'.repeat(50_000));
  stripNonContent('<script>'.repeat(50_000));
  extractForms('<form '.repeat(20_000));
  assert.ok(Date.now() - started < 2_000);
});

test('attributes: quoted, unquoted, valueless, entities, stray quotes', () => {
  assert.deepEqual(parseAttributes(' type="text" NAME=\'a&amp;b\' required id=dname" '), { type: 'text', name: 'a&b', required: '', id: 'dname' });
});

test('forms keep named and unnamed inputs, with their types', () => {
  const [form] = extractForms('<form method="post" action="/go"><input name="a"><input type="hidden" id="h" value="1"><input type="password" name="p"><textarea name="t"></textarea><select name="s"></select></form>');
  assert.equal(form.attrs.action, '/go');
  assert.deepEqual(form.fields.map((f) => [f.name, f.type, f.id]), [['a', 'text', ''], ['', 'hidden', 'h'], ['p', 'password', ''], ['t', 'textarea', ''], ['s', 'select', '']]);
});

test('script sources skip scripts inside comments', () => {
  assert.deepEqual(extractScriptSources('<script src="/a.js"></script><!-- <script src="/b.js"></script> --><script>x</script><script src=\'/c.js\'></script>'), ['/a.js', '/c.js']);
});
