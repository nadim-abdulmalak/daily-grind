import { emptyState, makeGoal, makeHabit } from './model.js';

const H = [
  ['Sleep 8 hours', 3, 'Body', 'morning'],
  ['Water', 2, 'Body', 'any', { type: 'count', target: 3, unit: 'L', step: 0.5 }],
  ['Steps', 2, 'Body', 'any', { type: 'count', target: 8000, unit: 'steps', step: 1000 }],
  ['Study', 3, 'Academic', 'afternoon', { type: 'count', target: 60, unit: 'min', step: 10, days: [1, 2, 3, 4, 5] }],
  ['Read', 2, 'Mind', 'evening', { type: 'count', target: 20, unit: 'min', step: 5 }],
  ['Screens off by 11', 1, 'Habits', 'evening'],
];
export function starterState(today, name = '') {
  const s = emptyState();
  s.habits = H.map(([label, w, cat, slot, x], i) => makeHabit({ id: `start_${i}`, label, w, cat, slot, order: i + 1, since: today, u: 1, ...x }));
  s.goals = [makeGoal({ id: 'start_gym', label: 'Gym sessions', target: 3, order: 1, u: 1 })];
  s.profile = { ...s.profile, name, onboarded: true, u: Date.now() };
  return s;
}
