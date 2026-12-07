// Turning a ZIP code into the leaders an advocate is asked to call.
// Pure functions only (no page access), so they can be unit tested.

export const STATE_NAMES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'the District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  AS: 'American Samoa', GU: 'Guam', MP: 'the Northern Mariana Islands',
  PR: 'Puerto Rico', VI: 'the U.S. Virgin Islands',
};

/** A state's name, for sentences: "Kentucky", "the District of Columbia". */
export function stateName(code) {
  return STATE_NAMES[code] || code;
}

/** The same name with a leading "the" capitalized, for the start of a line. */
export function stateTitle(code) {
  const name = stateName(code);
  return name.startsWith('the ') ? `The ${name.slice(4)}` : name;
}

/** True for a five-digit ZIP code. */
export function isZip(value) {
  return /^\d{5}$/.test(String(value || '').trim());
}

/** "KY2|KY4" -> [{ state: "KY", district: "2" }, { state: "KY", district: "4" }] */
export function parseDistricts(value) {
  if (!value) return [];
  return String(value)
    .split('|')
    .filter(Boolean)
    .map((key) => ({ state: key.slice(0, 2), district: key.slice(2) }));
}

/** The states a ZIP code touches, in the order they appear. */
export function statesOf(districts) {
  return [...new Set(districts.map((d) => d.state))];
}

/**
 * How the advocate stands with one leader.
 *   'constituent'  a senator from their state, or a House member whose district
 *                  holds the whole ZIP code
 *   'partial'      a House member whose district holds part of the ZIP code
 *   'resident'     a House member from their state whose district does not
 *                  hold the ZIP code
 */
export function relationTo(target, districts) {
  const inState = districts.filter((d) => d.state === target.state);
  if (target.chamber === 'senate') return 'constituent';
  const matches = inState.filter((d) => d.district === String(target.district));
  if (matches.length && matches.length === inState.length) return 'constituent';
  if (matches.length) return 'partial';
  return 'resident';
}

const ORDER = { constituent: 0, partial: 1, resident: 2 };

/**
 * The leaders to call for a ZIP code's districts, each with how the advocate
 * stands with them. A leader marked listFirst in data/targets.json comes first
 * (Jeffries, above Schumer). After that, the advocate's own Member of Congress
 * comes first.
 * Returns [] when the ZIP code is not in any target state.
 */
export function callsFor(districts, targets) {
  const states = statesOf(districts);
  return targets
    .filter((t) => states.includes(t.state))
    .map((t, i) => ({ target: t, relation: relationTo(t, districts), i }))
    .sort((a, b) => (b.target.listFirst === true) - (a.target.listFirst === true) || ORDER[a.relation] - ORDER[b.relation] || a.i - b.i)
    .map(({ target, relation }) => ({ target, relation }));
}

/** Every state with at least one leader to call, sorted by name. */
export function targetStates(targets) {
  return [...new Set(targets.map((t) => t.state))].sort((a, b) => stateName(a).localeCompare(stateName(b)));
}

/** "Idaho, Kentucky, and South Dakota" */
export function listStates(codes) {
  const names = codes.map(stateName);
  if (names.length <= 1) return names.join('');
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

/** "202-225-3501" -> "(202) 225-3501" */
export function formatPhone(phone) {
  const digits = String(phone).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (digits.length !== 10) return String(phone);
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/** "202-225-3501" -> "tel:+12022253501" */
export function telLink(phone) {
  const digits = String(phone).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return `tel:+1${digits}`;
}

/** "Kentucky's 2nd District", or "South Dakota (at-large)" style wording. */
export function districtName(state, district) {
  const n = Number(district);
  if (!n) return `${stateName(state)} (at-large)`;
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${stateName(state)}'s ${n}${suffix} District`;
}
