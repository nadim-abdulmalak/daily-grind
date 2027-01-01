import { EVERY_DAY } from './model.js';

const DAYS = { mon: 1, monday: 1, mondays: 1, tue: 2, tues: 2, tuesday: 2, tuesdays: 2, wed: 3, wednesday: 3, wednesdays: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, thursdays: 4, fri: 5, friday: 5, fridays: 5, sat: 6, saturday: 6, saturdays: 6, sun: 7, sunday: 7, sundays: 7 };
const UNITS = { min: 'min', mins: 'min', minute: 'min', minutes: 'min', h: 'h', hr: 'h', hrs: 'h', hour: 'h', hours: 'h', l: 'L', litre: 'L', litres: 'L', liter: 'L', liters: 'L', page: 'pages', pages: 'pages', step: 'steps', steps: 'steps', rep: 'reps', reps: 'reps', glass: 'glasses', glasses: 'glasses', km: 'km', word: 'words', words: 'words', meal: 'meals', meals: 'meals' };
const CAT_WORDS = {
  Body: /\b(run|walk|gym|water|steps?|stretch|mobility|sleep|meals?|protein|yogurt|push.?ups?|cardio|neck|core|swim|workout|yoga)\b/i,
  Academic: /\b(study|exam|sat|maths?|physics|homework|revis\w+|bac|chem\w*|essay|class|course)\b/i,
  Mind: /\b(read|chess|german|learn|guitar|meditat\w+|journal|language|book|code|coding|rubik\S*|write|piano)\b/i,
};
export const stepFor = (unit, target) => {
  if (unit === 'steps') return 1000;
  if (unit === 'L') return 0.5;
  if (unit === 'min') return target > 30 ? 10 : 5;
  if (unit === 'h') return 0.5;
  if (unit === 'words') return 100;
  return target >= 50 ? 10 : target >= 20 ? 5 : 1;
};

/** "Read 20 min weekday evenings !!!" → a habit. Whatever isn't understood stays in the name. */
export function parseQuickAdd(text) {
  let t = ` ${text.trim()} `;
  const out = { type: 'check', days: EVERY_DAY, slot: 'any', w: 2 };
  const eat = (re, fn) => { t = t.replace(re, (...m) => { const r = fn(...m); return r === false ? m[0] : ' '; }); };

  eat(/\s(!{1,3})(?=\s)/, (_, b) => { out.w = b.length; });
  eat(/\s(?:in the |every |each )?(morning|afternoon|evening|night)s?(?=\s)/i, (_, x) => { out.slot = x.toLowerCase() === 'night' ? 'evening' : x.toLowerCase(); });
  eat(/\s(?:on |every |each )?weekdays?(?=\s)/i, () => { out.days = [1, 2, 3, 4, 5]; });
  eat(/\s(?:on |every |each )?weekends?(?=\s)/i, () => { out.days = [6, 7]; });
  eat(/\s(?:every ?day|daily)(?=\s)/i, () => {});
  const picked = [];
  const names = Object.keys(DAYS).sort((a, b) => b.length - a.length).join('|');
  // Bare "sat"/"sun" are also a test and a star, so short names need "on"/"every" or a list.
  eat(new RegExp(`\\s(?:(on|every|each) )?((?:${names})(?:(?:\\s*,\\s*|\\s+and\\s+|\\s*/\\s*|\\s+)(?:${names}))*)(?=\\s)`, 'i'), (_, lead, list) => {
    const words = list.toLowerCase().split(/[\s,/]+|and/).filter(Boolean);
    if (!lead && words.length === 1 && words[0].length < 6) return false;
    words.forEach((w) => DAYS[w] && picked.push(DAYS[w]));
  });
  if (picked.length) out.days = [...new Set(picked)].sort();
  const units = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|');
  eat(new RegExp(`\\s(\\d+(?:[.,]\\d+)?)(k)?\\s*(${units})(?=\\s)`, 'i'), (_, n, k, u) => {
    out.type = 'count'; out.unit = UNITS[u.toLowerCase()];
    out.target = Number(n.replace(',', '.')) * (k ? 1000 : 1);
    out.step = stepFor(out.unit, out.target);
    if (!/[a-z]/i.test(t.replace(_, ''))) out.fallback = u;
  });
  const label = t.replace(/\s+/g, ' ').replace(/\s+(for|of|on|every|at)$/i, '').trim();
  out.cat = Object.entries(CAT_WORDS).find(([, re]) => re.test(text))?.[0] || 'Habits';
  out.label = (label || out.fallback || '').replace(/^./, (c) => c.toUpperCase());
  delete out.fallback;
  return out;
}
