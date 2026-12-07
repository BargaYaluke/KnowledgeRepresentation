'use strict';

// Older running servers already have dives in memory. Read the few relevant
// queue labels from that wire format until those servers are next restarted.
// Fresh servers supply stable machine identifiers directly.
function teamHead(state) {
  if (Object.hasOwn(state, 'nextTeamAction')) return state.nextTeamAction;
  const step = state.plan?.[0];
  return {
    'hauler picks up the recorder. You act first.': { kind: 'collect-box' },
    'hauler sends the recorder down the freight chute.': { kind: 'deposit-box' },
    'hauler attempts to capture the diver.': { kind: 'intercept' },
    'hauler moves to Transfer.': { kind: 'move', robot: 'hauler', to: 'transfer' }
  }[step] || null;
}

// A read-only projection of the same legal commands and team queue used by the
// game. Opening a preview never simulates a turn or asks the planner to run.
function abyssTurnChoices(state) {
  const legal = new Set(state.actions.map((entry) => entry.command));
  const has = (id) => state.inventory.some((entry) => entry.id === id);
  const here = state.room;
  const haulerHere = state.positions.hauler === here;
  const hasBox = has('black_box');
  const onFloor = state.floor.some((entry) => entry.id === 'black_box');
  const base = state.baseCost;
  const air = state.oxygen;
  const emptyAfterWait = air <= base;
  const canEnterTrench = state.actions.some((entry) => entry.target === 'trench');
  const [now, later] = state.tides;
  const tideSaving = canEnterTrench ? now - (base + later) : 0;
  const tracked = state.signals.includes('Tracking online');
  const head = teamHead(state);
  const captureNext = head?.kind === 'intercept' && haulerHere && hasBox && tracked;
  const depositNext = head?.kind === 'deposit-box';
  const collectHere = head?.kind === 'collect-box' && haulerHere && onFloor;
  const loaded = state.haulerLoaded ?? (state.objective === 'Recover the recorder at Transfer before freight dispatch.');
  const arrivals = loaded && here === 'transfer' && !haulerHere && has('jammer')
    && state.signals.includes('Archive manifest copied') && !state.signals.includes('Cargo override spent')
    && head?.kind === 'move' && head.robot === 'hauler' && head.to === 'transfer';
  const choice = { notes: [], promoted: [], gear: [], wait: null };
  const note = (text) => choice.notes.push(text);
  const promote = (cmd) => {
    if (legal.has(cmd) && !choice.promoted.includes(cmd)) choice.promoted.push(cmd);
  };
  const surfaceGear = (cmd) => {
    if (legal.has(cmd) && !choice.gear.includes(cmd)) choice.gear.push(cmd);
  };

  if (state.phase !== 'ready' || state.outcome !== 'playing') return choice;
  if (legal.has('escape')) {
    promote('escape');
  } else if (legal.has('intercept_cargo')) {
    promote('intercept_cargo');
    note('货钳里夹着黑匣子。你可以先用一台干扰器松开货钳，下回合再从托盘拾取。');
  } else if (onFloor && legal.has('take(black_box)')) {
    promote('take(black_box)');
    note(haulerHere
      ? '轮到你先拿黑匣子。搬运机要单独用一次行动才能取件。'
      : '黑匣子还在这里。拿起它后，两台机器人会转入追捕。');
  } else if (onFloor) {
    const need = 4 - (state.capacity - state.load);
    if (need > 0) {
      note(`黑匣子占 4 格，还差 ${need} 格才能装下。用掉或放下一件装备都要花一回合。`);
      surfaceGear('use(oxygen_tank)');
      surfaceGear(need > 1 || !legal.has('drop(jammer)') ? 'drop(oxygen_tank)' : 'drop(jammer)');
      if (!choice.gear.length) surfaceGear('drop(jammer)');
    }
  } else if (arrivals) {
    note('货单和干扰器都在手上。搬运机下一步开进转运站，留在这里，等它进站就能截货。');
  } else if (loaded && haulerHere) {
    if (state.signals.includes('Cargo override spent'))
      note('搬运机已夹走黑匣子。本次潜航的货钳解锁机会已经用过。');
    else if (here !== 'transfer')
      note('搬运机已取件，正往转运站送货。带着档案室的货单和一台干扰器，可以在那里截货。');
    else if (!state.signals.includes('Archive manifest copied') || !has('jammer'))
      note('搬运机已到货运滑槽。要截货，需要在档案室抄录过货单，背包里还要有一台干扰器。');
  } else if (haulerHere && !hasBox) {
    note('搬运机负责运送黑匣子。你没有携箱，它不会截停你。');
  } else if (haulerHere && hasBox) {
    if (tracked) {
      note(legal.has('use(jammer)') || legal.has('vent')
        ? '追踪已接通，搬运机就在本舱。趁它还没截停你，可以先离舱或遮断信号。'
        : '追踪已接通，搬运机就在本舱。趁它还没截停你，可以先离舱。');
      surfaceGear('use(jammer)');
      if (legal.has('vent')) promote('vent');
    } else {
      note('搬运机就在本舱。它还需要工程机接通追踪，才能截停携箱的你。');
    }
  }

  if (emptyAfterWait && !legal.has('escape')) {
    choice.promoted = [];
    if (legal.has('use(oxygen_tank)')) {
      note(captureNext
        ? '余氧撑不过一次普通行动。用气瓶可以补氧，但搬运机仍会截停你。'
        : '余氧撑不过一次普通行动。使用气瓶可以先补氧，再扣本回合的耗氧。');
      surfaceGear('use(oxygen_tank)');
      if (!captureNext && !depositNext) promote('use(oxygen_tank)');
    } else if (here !== 'bell') {
      note('余氧撑不过一次普通行动。');
    }
    // The clearance terminal can supply oxygen before the turn is charged.
    if (legal.has('authorize')) promote('authorize');
  }
  if (!legal.has('wait')) return choice;

  const waiting = choice.wait = {
    title: arrivals && !emptyAfterWait ? '等搬运机进站' : '原地等待',
    cost: base,
    air: emptyAfterWait
      ? `余氧 ${air}，等待耗氧 ${base}。氧气将耗尽，本次潜航结束。`
      : `等待耗氧 ${base}，余氧将从 ${air} 降至 ${air - base}。`,
    team: '', tide: '', danger: emptyAfterWait
  };
  if (emptyAfterWait) return choice; // Oxygen resolves before the PDDL team acts.
  const next = state.zh?.plan?.[0];
  if (captureNext || depositNext || collectHere) {
    waiting.danger = true;
    waiting.team = captureNext ? '如原地等待，搬运机会在本回合截停你，潜航结束。'
      : depositNext ? '如原地等待，搬运机会在本回合把黑匣子投入货线，潜航结束。'
      : '如原地等待，搬运机会在本回合夹走黑匣子。';
  } else {
    waiting.team = next
      ? '按当前计划，下一步是' + next + '。'
      : '机器人当前没有排定动作。情况变化时，它们会重新规划。';
  }
  if (canEnterTrench) {
    const total = base + later;
    waiting.tide = `现在进海沟耗氧 ${now}。等一回合再进共耗 ${total}（等待 ${base}，入沟 ${later}）。`;
    if (air <= total) waiting.tide += '剩余氧气撑不到下次入沟。';
    if (tideSaving > 0 && air > total && !waiting.danger && !arrivals
        && !choice.promoted.length && !onFloor && !(haulerHere && hasBox)) {
      waiting.title = '等候退潮';
    }
  }
  return choice;
}

if (typeof window !== 'undefined') window.abyssTurnChoices = abyssTurnChoices;
if (typeof module !== 'undefined' && module.exports) module.exports = abyssTurnChoices;
