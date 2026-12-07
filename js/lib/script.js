// Building the call script for one leader. Pure functions only, so they can be
// unit tested. The words themselves live in js/config.js.

import { stateName } from './lookup.js';

/**
 * Split a template line into pieces: plain text, and filled-in or blank slots.
 *   fill(key) returns { text, blank } for {key}, or null to leave it as written.
 * Returns [{ text, kind: 'text' | 'filled' | 'blank' }]
 */
export function fillLine(line, fill) {
  const parts = [];
  const re = /\{(\w+)\}/g;
  let last = 0;
  let m;
  while ((m = re.exec(line))) {
    if (m.index > last) parts.push({ text: line.slice(last, m.index), kind: 'text' });
    const value = fill(m[1]);
    if (value === null) parts.push({ text: m[0], kind: 'text' });
    else parts.push({ text: value.text, kind: value.blank ? 'blank' : 'filled' });
    last = re.lastIndex;
  }
  if (last < line.length) parts.push({ text: line.slice(last), kind: 'text' });
  return parts;
}

/**
 * The script for one leader, as paragraphs of pieces.
 *   target    an entry from data/targets.json
 *   relation  'constituent', 'partial' or 'resident' (see relationTo)
 *   caller    { name, town, story } typed by the advocate, any of them empty
 *   config    CONFIG from js/config.js
 * A paragraph made only of an empty optional slot ({story} with nothing typed)
 * is kept as a blank, so the caller sees where their sentence would go.
 */
export function buildScript(target, relation, caller, config) {
  const { script, bills } = config;
  const state = stateName(target.state);
  const name = (caller.name || '').trim();
  const town = (caller.town || '').trim();
  const story = (caller.story || '').trim();

  const fill = (key) => {
    switch (key) {
      case 'name':
        return name ? { text: name } : { text: script.blanks.name, blank: true };
      case 'place':
        return town ? { text: `${town}, ${state}` } : { text: script.blanks.place.replace('{state}', state), blank: true };
      case 'story':
        return story ? { text: story } : { text: script.blanks.story, blank: true };
      case 'callName':
        return { text: target.callName };
      case 'bill':
        return { text: bills[target.chamber] || bills.house };
      case 'state':
        return { text: state };
      default:
        return null;
    }
  };

  const opening = relation === 'constituent' ? script.opening.constituent : script.opening.resident;
  return [opening, ...script.body].map((line) => fillLine(line, fill));
}

/** The script as plain text, for the copy button. Optional blanks are dropped. */
export function scriptText(paragraphs, blanks) {
  return paragraphs
    .filter((p) => !(p.length === 1 && p[0].kind === 'blank' && p[0].text === blanks.story))
    .map((p) => p.map((piece) => piece.text).join(''))
    .join('\n\n');
}
