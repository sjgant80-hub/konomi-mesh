// template.mjs — the by-name template codec for the mind's structured output. Both ends hold the same templates by NAME, so a record on the wire is the
// template's number and the values that change, packed to the bit; the field names, the quotation marks, the braces and the spaces are never sent.
// This is the estate's "templates by name" route of LIGHT, made for the answer records the mind hands out.
//   template(name, fields) → a template, or null     fields: [{ k, t: 'enum', v: [...] } | { k, t: 'uint', bits } | { k, t: 'flag' }]
//   registry(templates) → { byName, list }           encode(reg, name, rec) → bytes · decode(reg, bytes) → { name, rec }
//   plainBytes(rec) → the bytes of the record as pretty JSON, the way a person would hand it over
// Lossless on every record the template can hold; a value it cannot hold (an unknown word, a number too large) makes encode refuse (null), never truncate.
// Pure and total: a bad input yields null, never an exception.
const isInt = (x) => Number.isInteger(x) && x >= 0;

/** template(name, fields) → a checked template */
export function template(name, fields) {
  if (typeof name !== 'string' || !name || !Array.isArray(fields) || !fields.length) return null;
  const seen = new Set();
  for (const f of fields) {
    if (!f || typeof f.k !== 'string' || !f.k || seen.has(f.k)) return null;
    seen.add(f.k);
    if (f.t === 'enum') { if (!Array.isArray(f.v) || f.v.length < 2 || f.v.length > 65536 || new Set(f.v).size !== f.v.length) return null; }
    else if (f.t === 'uint') { if (!Number.isInteger(f.bits) || f.bits < 1 || f.bits > 32) return null; }
    else if (f.t !== 'flag') return null;
  }
  return { name, fields: fields.map((f) => ({ ...f })) };
}

/** widthOf(field) → the bits one value of the field takes */
export const widthOf = (f) => (f.t === 'flag' ? 1 : f.t === 'uint' ? f.bits : Math.max(1, Math.ceil(Math.log2(f.v.length))));

/** registry(templates) → the templates held by name (at most 255 of them), or null */
export function registry(templates) {
  if (!Array.isArray(templates) || !templates.length || templates.length > 255 || templates.some((t) => !t || !Array.isArray(t.fields))) return null;
  const byName = new Map(templates.map((t, i) => [t.name, i]));
  return byName.size === templates.length ? { byName, list: templates } : null;
}

/** encode(reg, name, rec) → bytes: [template number][the values, packed, most significant bit first]; null when a value does not fit */
export function encode(reg, name, rec) {
  if (!reg || !rec || typeof rec !== 'object' || !reg.byName.has(name)) return null;
  const t = reg.list[reg.byName.get(name)], bits = [];
  for (const f of t.fields) {
    const x = rec[f.k], w = widthOf(f);
    let n;
    if (f.t === 'flag') { if (typeof x !== 'boolean') return null; n = x ? 1 : 0; }
    else if (f.t === 'uint') { if (!isInt(x) || x >= 2 ** f.bits) return null; n = x; }
    else { n = f.v.indexOf(x); if (n < 0) return null; }
    for (let b = w - 1; b >= 0; b--) bits.push(Math.floor(n / 2 ** b) % 2);
  }
  const out = new Uint8Array(1 + Math.ceil(bits.length / 8));
  out[0] = reg.byName.get(name);
  bits.forEach((b, i) => { if (b) out[1 + (i >> 3)] |= 0x80 >> (i & 7); });
  return out;
}

/** decode(reg, bytes) → { name, rec }, or null when the bytes are not one record of a template held here */
export function decode(reg, bytes) {
  if (!reg || !(bytes instanceof Uint8Array) || !bytes.length || bytes[0] >= reg.list.length) return null;
  const t = reg.list[bytes[0]], total = t.fields.reduce((a, f) => a + widthOf(f), 0);
  if (bytes.length !== 1 + Math.ceil(total / 8)) return null;
  let at = 0;
  const rec = {};
  for (const f of t.fields) {
    let n = 0;
    for (let b = 0; b < widthOf(f); b++, at++) n = n * 2 + ((bytes[1 + (at >> 3)] >> (7 - (at & 7))) & 1);
    if (f.t === 'flag') rec[f.k] = n === 1;
    else if (f.t === 'uint') rec[f.k] = n;
    else { if (n >= f.v.length) return null; rec[f.k] = f.v[n]; }
  }
  return { name: t.name, rec };
}

/** plainBytes(rec) → the bytes of the record as indented JSON */
export const plainBytes = (rec) => new TextEncoder().encode(JSON.stringify(rec, null, 2)).length;
