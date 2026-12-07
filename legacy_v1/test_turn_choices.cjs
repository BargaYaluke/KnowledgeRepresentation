// Run with node --test test_turn_choices.cjs. No browser packages required.
const test = require('node:test');
const assert = require('node:assert/strict');
const choices = require('./web/assets/turn-choices.js');

const command = (command) => ({ command });
const item = (id) => ({ id, qty: 1 });
function dive(overrides = {}) {
  return { phase: 'ready', outcome: 'playing', room: 'archive', turn: 5, oxygen: 11, baseCost: 2,
    tides: [6, 3, 3], positions: { hauler: 'archive' }, inventory: [], floor: [],
    actions: ['wait'].map(command), signals: [], load: 0, capacity: 6, plan: [], zh: { plan: [] }, ...overrides };
}
test('the diver can take the box before the announced pickup', () => {
  const state = dive({ floor: [item('black_box')], actions: ['take(black_box)', 'wait'].map(command),
    nextTeamAction: { robot: 'hauler', kind: 'collect-box' } });
  const view = choices(state);
  assert.deepEqual(view.promoted, ['take(black_box)']);
  assert.equal(view.wait.danger, true);
  assert.match(view.wait.team, /本回合夹走/);
  assert.doesNotMatch(view.wait.team, /潜航结束/);
});
test('overweight pickup never appears, and dropping equipment is a charged action', () => {
  const v = choices(dive({ floor: [item('black_box')], load: 3, inventory: [item('jammer'),item('oxygen_tank')],
    actions: ['use(oxygen_tank)','drop(jammer)','wait'].map(command) }));
  assert.deepEqual(v.promoted, []);
  assert.deepEqual(v.gear, ['use(oxygen_tank)','drop(jammer)']);
  assert.match(v.notes.join(''), /还差 1 格/);
});
test('stationary ambush distinguishes arrival and imminent dispatch on an older live server', () => {
  const state = dive({ room: 'transfer', inventory: [item('jammer')], signals: ['Archive manifest copied'],
    objective: 'Recover the recorder at Transfer before freight dispatch.', plan: ['hauler moves to Transfer.'] });
  assert.equal(choices(state).wait.title, '等搬运机进站');
  state.positions.hauler = 'transfer';
  state.actions.push(command('intercept_cargo'));
  state.plan = ['hauler sends the recorder down the freight chute.'];
  const v = choices(state);
  assert.deepEqual(v.promoted, ['intercept_cargo']);
  assert.match(v.wait.team, /投入货线，潜航结束/);
});
test('waiting can save oxygen at a trench entrance but a cheaper tide cannot cancel an interception', () => {
  const state = dive({ room: 'transfer', inventory: [item('black_box')], signals: ['Tracking online'],
    actions: [command('wait'), { command: 's', target: 'trench' }] });
  assert.equal(choices(state).wait.title, '等候退潮');
  assert.match(choices(state).wait.tide, /共耗 5（等待 2，入沟 3）/);
  state.positions.hauler = 'transfer';
  state.plan = ['hauler attempts to capture the diver.'];
  state.actions.push(command('vent'));
  const v = choices(state);
  assert.equal(v.wait.title, '原地等待');
  assert.match(v.wait.team, /截停你，潜航结束/);
  assert.deepEqual(v.promoted, ['vent']);
});
test('lack of a tracking lock or same-room hauler prevents a capture warning', () => {
  const s = dive({ inventory: [item('black_box')], nextTeamAction: { kind: 'activate-tracking' },
    zh: { plan: ['工程机开启追踪阵列'] } });
  assert.equal(choices(s).wait.danger, false);
  assert.match(choices(s).wait.team, /开启追踪/);
  s.signals = ['Tracking online'];
  assert.doesNotMatch(choices(s).notes.join(''), /或遮断/);
});
test('air runs out before any robot acts; breathing alone cannot escape a queued interception', () => {
  const s = dive({ oxygen: 1, signals: ['Tracking online'], inventory: [item('black_box'),item('oxygen_tank')],
    actions: ['use(oxygen_tank)','wait'].map(command), nextTeamAction: { kind: 'intercept' } });
  const v = choices(s);
  assert.equal(v.wait.team, '');
  assert.match(v.wait.air, /氧气将耗尽/);
  assert.ok(!v.promoted.includes('use(oxygen_tank)'));
  assert.match(v.notes.join(''), /仍会截停你/);
});
test('instant extraction outranks time-passing even on the last breath', () => {
  const v = choices(dive({ room: 'bell', oxygen: 1, actions: ['escape','wait'].map(command) }));
  assert.deepEqual(v.promoted, ['escape']);
  assert.equal(v.wait.danger, true);
});
test('paused plan has no wait control and a missing plan is not a promise of safety', () => {
  assert.equal(choices(dive({ phase: 'pending', actions: [command('retry')] })).wait, null);
  assert.match(choices(dive({ nextTeamAction: null })).wait.team, /重新规划/);
});
