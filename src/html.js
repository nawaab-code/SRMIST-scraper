/**
 * A tiny, tolerant reader for the few HTML shapes the sign-in code needs
 * (forms and their fields). It is not a general parser, and it is not used for
 * the pages behind the login, which have not been seen yet.
 *
 * Known limit: a tag's attributes are matched up to the first `>`, so a `>`
 * inside a quoted attribute value would cut a tag short. The sign-in form's
 * tags do not do that.
 */

/**
 * Removes every region that starts at `open` and runs to the next `close`
 * (or to the end of the text when it never closes). Linear: it scans with
 * `indexOf` and never backtracks. `open` and `close` are lower case and are
 * matched case-insensitively.
 */
function removeRegions(text, open, close, closeSkipsToTagEnd = false) {
  const lower = text.toLowerCase();
  let out = '';
  let from = 0;
  for (;;) {
    const start = lower.indexOf(open, from);
    if (start === -1) return out + text.slice(from);
    out += text.slice(from, start);
    const closeAt = lower.indexOf(close, start + open.length);
    if (closeAt === -1) return out;
    from = closeAt + close.length;
    if (closeSkipsToTagEnd) {
      // A closing tag may carry spaces or other junk before its `>`.
      const tagEnd = lower.indexOf('>', from);
      if (tagEnd === -1) return out;
      from = tagEnd + 1;
    }
  }
}

/**
 * Removes comments, scripts, styles and `<noscript>` blocks, so commented-out
 * or scripted markup is never read as real. It repeats until nothing changes,
 * because removing one region can join the text on either side into a new one.
 */
function stripNonContent(html) {
  let text = String(html);
  for (let previous = null; previous !== text;) {
    previous = text;
    text = removeRegions(text, '<!--', '-->');
    text = removeRegions(text, '<script', '</script', true);
    text = removeRegions(text, '<style', '</style', true);
    text = removeRegions(text, '<noscript', '</noscript', true);
  }
  return text;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };

function decodeEntities(text) {
  return text.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, name) => ENTITIES[name]);
}

/** Attributes of one tag's attribute text, names lower-cased. */
function parseAttributes(text) {
  const attrs = {};
  const pattern = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[match[1].toLowerCase()] = decodeEntities(value);
  }
  return attrs;
}

/**
 * Opening tags with one of `names`, found with `indexOf` scans (linear: a tag
 * with no closing `>` ends the scan, since no later one can have it either).
 * @returns {{ name: string, attrs: string, start: number, end: number }[]} `end` is just after the `>`
 */
function openingTags(text, names) {
  const out = [];
  const lower = text.toLowerCase();
  const pattern = new RegExp(`^<(${names.join('|')})(?![a-z0-9_-])`);
  for (let at = lower.indexOf('<'); at !== -1; at = lower.indexOf('<', at + 1)) {
    const match = pattern.exec(lower.slice(at, at + 12));
    if (!match) continue;
    const close = lower.indexOf('>', at);
    if (close === -1) break;
    out.push({ name: match[1], attrs: text.slice(at + match[0].length, close), start: at, end: close + 1 });
  }
  return out;
}

/**
 * Every `<form>` in the page with its attributes and its inputs
 * (`input`, `textarea` and `select` elements). Inputs without a name are kept
 * (`name` is `''`), because the sign-in page has unnamed hidden inputs. A form
 * runs to the next `</form>`, or to the end of the page when it never closes.
 * @returns {{ attrs: Record<string,string>, fields: { tag: string, id: string, name: string, type: string, value: string, attrs: Record<string,string> }[] }[]}
 */
function extractForms(html) {
  const clean = stripNonContent(html);
  const lower = clean.toLowerCase();
  const forms = [];
  for (const open of openingTags(clean, ['form'])) {
    if (forms.length && open.start < forms[forms.length - 1].end) continue; // a form inside a form is part of the outer one
    const closeAt = lower.indexOf('</form', open.end);
    const end = closeAt === -1 ? clean.length : closeAt;
    const fields = openingTags(clean.slice(open.end, end), ['input', 'textarea', 'select']).map((tag) => {
      const attrs = parseAttributes(tag.attrs);
      const type = tag.name === 'input' ? (attrs.type || 'text').toLowerCase() : tag.name;
      return { tag: tag.name, id: attrs.id ?? '', name: attrs.name ?? '', type, value: attrs.value ?? '', attrs };
    });
    forms.push({ attrs: parseAttributes(open.attrs), fields, end });
  }
  return forms.map(({ attrs, fields }) => ({ attrs, fields }));
}

/** The `src` of every `<script src=...>` that is not inside a comment, in page order. */
function extractScriptSources(html) {
  const clean = removeRegions(String(html), '<!--', '-->');
  return openingTags(clean, ['script']).map((tag) => parseAttributes(tag.attrs).src).filter(Boolean);
}

module.exports = { stripNonContent, parseAttributes, extractForms, extractScriptSources, decodeEntities };
