// Hittar alla texter som går genom t() i appens källkod: t('…'), t("…") och t`… ${x} …`.
// Även t(villkor ? 'a' : 'b') och strängar i listor som skickas vidare till t(namn) behöver finnas,
// därför tas alla strängar inuti t( … ) med.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'lang' || f === 'vendor' ? [] : files(p);
    return p.endsWith('.js') && f !== 'i18n.js' ? [p] : [];
  });
}

// Läser en strängliteral som börjar vid src[i] (', " eller `). Returnerar [text, slutindex, delar].
function readString(src, i) {
  const q = src[i];
  let out = '';
  const parts = [];
  let j = i + 1;
  while (j < src.length) {
    const c = src[j];
    if (c === '\\') { out += src[j + 1] === 'n' ? '\n' : src[j + 1]; j += 2; continue; }
    if (c === q) return [out, j + 1, parts];
    if (q === '`' && c === '$' && src[j + 1] === '{') {
      // hoppa över uttrycket, med nästlade mallar
      let depth = 1; j += 2;
      while (j < src.length && depth) {
        const d = src[j];
        if (d === '{') depth++;
        else if (d === '}') depth--;
        else if (d === "'" || d === '"' || d === '`') { j = readString(src, j)[1]; continue; }
        j++;
      }
      out += `{${parts.length}}`;
      parts.push(true);
      continue;
    }
    out += c; j++;
  }
  return [out, j, parts];
}

export function extract(src) {
  const keys = new Set();
  const re = /(?<![\w.$])tn?(`|\()/g;
  let m;
  while ((m = re.exec(src))) {
    const start = m.index + m[0].length - 1;
    if (m[1] === '`') {
      const [text] = readString(src, start);
      // "t`" kan också vara slutet av en mall som slutar på bokstaven t, t.ex. `${h} t`: hoppa över dem.
      if (!text.startsWith('}')) keys.add(text);
      continue;
    }
    // t( … ): ta alla strängar på översta nivån inuti parentesen
    let j = start + 1, depth = 1;
    while (j < src.length && depth) {
      const c = src[j];
      if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') depth--;
      else if (c === "'" || c === '"' || c === '`') {
        const [text, end] = readString(src, j);
        if (depth === 1 && c !== '`' && /[A-Za-zÅÄÖåäö]/.test(text)) keys.add(text);
        if (depth === 1 && c === '`') keys.add(text);
        j = end; continue;
      }
      j++;
    }
  }
  return keys;
}

export function allKeys(root) {
  const keys = new Set();
  for (const f of files(root)) for (const k of extract(readFileSync(f, 'utf8'))) keys.add(k);
  return keys;
}
