'use strict';

const $ = (id) => document.getElementById(id);
const overlay = $('overlay');
const body = $('dialog-body');
const rooms = {
  dock: '潜艇泊位',
  hub: '中央枢纽',
  archive: '档案室',
  supply: '补给舱',
  control: '控制室',
  transfer: '转运舱',
  trench: '海沟',
  bell: '救生钟',
  relay: '继电室',
  manifold: '调压舱',
  infirmary: '医务舱'
};
const items = { oxygen_tank: '氧气瓶', black_box: '黑匣子', jammer: '干扰器' };
const direction = {
  w: { key: 'A', name: '西', dx: -1, dy: 0 },
  e: { key: 'D', name: '东', dx: 1, dy: 0 },
  n: { key: 'W', name: '北', dx: 0, dy: -1 },
  s: { key: 'S', name: '南', dx: 0, dy: 1 }
};
const ending = {
  won: '成功撤离',
  box_lost: '货运舱已封闭',
  captured: '遭到拦截',
  oxygen_lost: '氧气耗尽'
};
const glyphs = {
  sonar: [
    '000010000',
    '001010100',
    '010010010',
    '100010001',
    '100010001',
    '100111001',
    '010000010',
    '001111100'
  ],
  play: ['010000', '011000', '011100', '011110', '011100', '011000', '010000'],
  gear: [
    '00011000',
    '01011010',
    '01111110',
    '11100111',
    '11100111',
    '01111110',
    '01011010',
    '00011000'
  ],
  restart: [
    '00011110',
    '00100001',
    '10100000',
    '11111000',
    '00000001',
    '01000010',
    '00111100'
  ],
  book: [
    '11100111',
    '10011001',
    '10011001',
    '10011001',
    '10011001',
    '11100111',
    '00011000'
  ],
  pin: [
    '0011100',
    '0110110',
    '1100011',
    '1100011',
    '0110110',
    '0011100',
    '0001000'
  ],
  scan: [
    '111000111',
    '100000001',
    '100010001',
    '000111000',
    '100010001',
    '100000001',
    '111000111'
  ],
  radio: [
    '0001000',
    '0000100',
    '1111111',
    '1000001',
    '1011101',
    '1000001',
    '1111111'
  ],
  map: ['1110111', '1011101', '1010101', '1010101', '1010101', '1110111'],
  case: [
    '0011100',
    '0010100',
    '1111111',
    '1000001',
    '1110111',
    '1000001',
    '1111111'
  ],
  file: [
    '1111100',
    '1000110',
    '1000111',
    '1010001',
    '1011101',
    '1010001',
    '1111111'
  ]
};
function glyph(name) {
  const rows = glyphs[name] || glyphs.file;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + rows[0].length + ' ' + rows.length);
  svg.setAttribute('class', 'pixel-icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const path = document.createElementNS(ns, 'path');
  let pixels = '';
  rows.forEach((row, y) =>
    Array.from(row).forEach((p, x) => {
      if (p === '1') pixels += 'M' + x + ',' + y + 'h1v1h-1z';
    })
  );
  path.setAttribute('d', pixels);
  svg.append(path);
  return svg;
}
document
  .querySelectorAll('[data-glyph]')
  .forEach((icon) => icon.append(glyph(icon.dataset.glyph)));
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
function button(text, handler, cls) {
  const el = node('button', text, cls);
  el.type = 'button';
  el.addEventListener('click', handler);
  return el;
}
function stored(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}
function save(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    /* Session and settings remain usable in memory. */
  }
}
const options = Object.assign(
  {
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    big: false,
    audio: false
  },
  stored(localStorage, 'abyss.pixel.options')
);
let state,
  revision,
  pending = false,
  offline = false,
  screen = 'title',
  panel = '',
  step = 0;
let titleArtReady = false,
  roomScene,
  titleScene,
  audioCtx,
  log = [],
  noticeTimer;
const briefHistoryKey = 'abyss.pixel.room-briefs.v1';
let briefHistory, displayedBrief;

// The server revision increases even when a player restarts with the same seed.
// Keep read receipts in the browser, separate from turn-consuming commands.
function syncBriefHistory(started) {
  const prior = stored(localStorage, briefHistoryKey) || briefHistory;
  const newOpening = state.turn === 0 && revision !== prior?.latest;
  if (
    started ||
    !prior ||
    prior.seed !== state.seed ||
    newOpening ||
    revision < prior.start
  ) {
    briefHistory = {
      seed: state.seed,
      start: revision,
      latest: revision,
      rooms: []
    };
  } else {
    briefHistory = { ...prior, latest: revision };
  }
  save(localStorage, briefHistoryKey, briefHistory);
}

function markBriefRead() {
  const current = stored(localStorage, briefHistoryKey) || briefHistory;
  if (
    displayedBrief &&
    current.seed === displayedBrief.seed &&
    current.start === displayedBrief.start
  ) {
    if (!current.rooms.includes(displayedBrief.room))
      current.rooms.push(displayedBrief.room);
    briefHistory = current;
    save(localStorage, briefHistoryKey, current);
  }
  displayedBrief = null;
}

function offerRoomBrief() {
  if (
    pending ||
    offline ||
    overlay.open ||
    screen !== 'play' ||
    state.outcome !== 'playing'
  )
    return;
  if (state.phase === 'pending' || briefHistory.rooms.includes(state.room))
    return;
  if (window.roomBriefing(state)) openPanel('roomBrief');
}
function roomName(id) {
  return state?.zh?.rooms?.[id] || rooms[id] || '舱室';
}
function itemName(id) {
  return state?.zh?.items?.[id] || items[id] || '物品';
}
function label(action) {
  const zh = state?.zh?.actions?.[action.command];
  if (zh) return zh;
  if (action.target) return '前往' + roomName(action.target);
  const match = /^(take|drop|use)\((\w+)\)$/.exec(action.command);
  if (match)
    return (
      { take: '拾取', drop: '放下', use: '使用' }[match[1]] + itemName(match[2])
    );
  return (
    {
      wait: '等待一回合',
      escape: '启动撤离',
      rescue: '营救技师',
      authorize: '签发离港许可',
      retry: '重连规划器',
      intercept_cargo: '截停货运',
      vent: '排放气瓶',
      'equalize(tank)': '用气瓶均压',
      'equalize(pump)': '启动均压泵',
      'equalize(manifold)': '调节歧管',
      'divert(freight)': '切断货运供电',
      'divert(medical)': '接通医疗电源'
    }[action.command] || '执行操作'
  );
}
function sound(note = 470) {
  if (!options.audio) return;
  try {
    audioCtx ||= new AudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const oscillator = audioCtx.createOscillator(),
      gain = audioCtx.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = note;
    gain.gain.setValueAtTime(0.045, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
    oscillator.connect(gain).connect(audioCtx.destination);
    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.085);
  } catch {
    /* Sound is optional. */
  }
}
function updateScenes() {
  const api = window.AbyssScene;
  if (!api) return;
  if (!titleScene && !titleArtReady && screen === 'title')
    titleScene = api.mount($('title-canvas'), {
      mode: 'title',
      motion: options.motion
    });
  titleScene?.update({
    motion:
      options.motion &&
      !titleArtReady &&
      screen === 'title' &&
      !overlay.open &&
      !document.hidden
  });
  if (!state || screen !== 'play') {
    roomScene?.update({ motion: false });
    return;
  }
  const data = {
    ...state,
    mode: 'room',
    motion: options.motion && !overlay.open && !document.hidden
  };
  if (roomScene) roomScene.update(data);
  else roomScene = api.mount($('room-canvas'), data);
}
function titleImage(ready) {
  titleArtReady = ready;
  $('title-art').hidden = !ready;
  updateScenes();
}
$('title-art').addEventListener('load', () => titleImage(true));
$('title-art').addEventListener('error', () => titleImage(false));
if ($('title-art').complete) titleImage($('title-art').naturalWidth > 0);
document.addEventListener('visibilitychange', updateScenes);
function toast(text) {
  $('notice').textContent = text;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    $('notice').hidden = true;
  }, 2300);
}
function switchScreen(next) {
  screen = next;
  for (const name of ['title', 'play', 'end'])
    $(name + '-screen').hidden = name !== next;
  updateScenes();
  window.scrollTo(0, 0);
}
function syncControls() {
  document.querySelectorAll('[data-command]').forEach((b) => {
    b.disabled = pending || offline;
  });
  $('start').disabled = !state || pending || offline;
  $('sync').disabled = pending;
  const connected = Boolean(state) && !offline;
  $('connection').classList.toggle('live', connected);
  $('connection').lastElementChild.textContent = offline
    ? '连接中断'
    : connected
      ? '信号已连接'
      : '连接中';
  const start = $('start').querySelector('span');
  const ongoing =
    state?.turn > 0 ||
    (stored(sessionStorage, 'abyss.pixel.active')?.seed === state?.seed &&
      Boolean(state));
  start.textContent =
    state?.outcome && state.outcome !== 'playing'
      ? '查看潜航报告'
      : ongoing
        ? '继续潜航'
        : '开始潜航';
  $('new-game').hidden = !state || (!ongoing && state.outcome === 'playing');
  $('new-game').disabled = pending || offline;
}
function remember(logZh, kind, cmd) {
  if (kind === 'load') {
    const prev = stored(sessionStorage, 'abyss.pixel.log');
    if (
      prev?.seed === state.seed &&
      prev.revision === revision &&
      Array.isArray(prev.log)
    ) {
      log = prev.log;
      return;
    }
  }
  if (kind !== 'action') log = [];
  const strings = Array.isArray(logZh)
    ? logZh.filter((s) => typeof s === 'string' && s)
    : [];
  if (!strings.length && kind === 'action') strings.push(cmd + '。');
  if (!strings.length && state.turn === 0) strings.push('潜航就绪。');
  if (strings.length)
    log = [{ turn: state.turn, lines: strings }, ...log].slice(0, 30);
  save(sessionStorage, 'abyss.pixel.log', { seed: state.seed, revision, log });
}
function showError(msg) {
  $('error-panel').hidden = !msg;
  $('error-message').textContent = msg || '';
}
async function request(kind, values = {}, commandLabel = '') {
  if (pending || (kind !== 'load' && (!state || offline))) return false;
  pending = true;
  showError('');
  syncControls();
  try {
    const write = kind !== 'load';
    const response = await fetch('/api/' + (write ? kind : 'state'), {
      method: write ? 'POST' : 'GET',
      cache: 'no-store',
      headers: write ? { 'Content-Type': 'application/json' } : {},
      body: write ? JSON.stringify({ ...values, revision }) : undefined
    });
    const data = await response.json();
    if (
      (!response.ok && response.status !== 409) ||
      !data.state ||
      !Number.isInteger(data.revision)
    )
      throw new Error();
    state = data.state;
    revision = data.revision;
    offline = false;
    syncBriefHistory(response.ok && kind === 'start');
    remember(data.logZh, response.status === 409 ? 'load' : kind, commandLabel);
    render();
    if (response.status === 409) {
      if (overlay.open) overlay.close();
      toast('另一窗口已推进潜航，已同步到最新回合。');
      return false;
    }
    return true;
  } catch {
    offline = true;
    if (overlay.open) overlay.close();
    showError('连接中断，请同步本次潜航进度。');
    return false;
  } finally {
    pending = false;
    syncControls();
    if (kind !== 'start') offerRoomBrief();
  }
}
function setActive(currentStep = null) {
  save(sessionStorage, 'abyss.pixel.active', {
    seed: state.seed,
    screen,
    step: currentStep
  });
}
function menu() {
  if (overlay.open) overlay.close();
  switchScreen('title');
  if (state) setActive();
  syncControls();
  $('start').focus();
}
function play(withGuide, guideStep = 0) {
  if (!state) return;
  if (state.outcome !== 'playing') {
    showEnding();
    return;
  }
  switchScreen('play');
  renderPlay();
  setActive();
  if (withGuide) {
    step = guideStep;
    openPanel('tutorial');
  } else {
    $('room-name').focus({ preventScroll: true });
    offerRoomBrief();
  }
}
function start() {
  if (!state || offline || pending) return;
  sound();
  const live = stored(sessionStorage, 'abyss.pixel.active');
  play(!state.turn && live?.seed !== state.seed);
}
function showEnding() {
  if (overlay.open) overlay.close();
  switchScreen('end');
  const [headline, place, resources, ...details] = state.zh?.report || [];
  $('end-title').textContent = headline || ending[state.outcome] || '潜航结束';
  $('end-stat').textContent =
    resources ||
    '行动 ' + state.turn + ' 回合　剩余氧气 ' + state.oxygen + ' / 20';
  $('end-report').replaceChildren(
    ...[place, ...details].filter(Boolean).map((line) => node('p', line))
  );
  setActive();
  $('end-title').focus({ preventScroll: true });
}
async function act(action) {
  if (pending || offline || screen !== 'play') return;
  const accepted = state.actions.find((a) => a.command === action.command);
  if (!accepted) return;
  if (overlay.open) overlay.close();
  sound(310);
  await request('action', { command: accepted.command }, label(accepted));
}
function actionButton(action) {
  const b = button(
    label(action),
    () => act(action),
    action.group === 'wait' ? 'wait' : ''
  );
  b.dataset.command = action.command;
  if (action.group === 'move') {
    const d = direction[action.direction];
    b.replaceChildren(
      node('kbd', d.key),
      node('span', roomName(action.target))
    );
    b.setAttribute(
      'aria-label',
      d.key + ' 向' + d.name + '，前往' + roomName(action.target)
    );
    if (action.target === 'trench') {
      const cost = '耗氧 ' + state.tides[0];
      b.append(node('small', cost, 'entry-cost'));
      b.setAttribute('aria-label', b.getAttribute('aria-label') + '，' + cost);
    }
    // Moving is the diver's paid action. If the hauler already occupies the
    // destination it can spend its reply intercepting instead of travelling.
    const moveCost = action.target === 'trench' ? state.tides[0] : state.baseCost;
    const danger = state.oxygen <= moveCost ? '余氧不足'
      : state.positions.hauler === action.target &&
        state.inventory.some(item => item.id === 'black_box') &&
        state.signals.includes('Tracking online') ? '搬运机可截停' : '';
    if (danger) {
      b.append(node('small', danger, 'move-risk'));
      b.setAttribute('aria-label', b.getAttribute('aria-label') + '，' + danger);
    }
  }
  return b;
}
function waitDisclosure(preview, action) {
  const details = node('details', undefined, 'wait-preview');
  const summary = node('summary', preview.title);
  summary.append(node('small', '耗氧 ' + preview.cost));
  details.append(summary);
  if (preview.danger) details.classList.add('wait-danger');
  for (const text of [preview.air, preview.team, preview.tide].filter(Boolean))
    details.append(node('p', text));
  const confirm = actionButton(action);
  confirm.textContent = preview.danger ? '仍然等待一回合' : '确认等待一回合';
  details.append(confirm);
  return details;
}
function renderActions() {
  const advice = window.abyssTurnChoices(state);
  const area = $('actions');
  const notes = state.room === 'bell'
    ? window.roomBriefing(state).rows.map((entry) => entry.text).concat(advice.notes)
    : advice.notes;
  area.replaceChildren(...notes.map((text) => node('p', text, 'local-action-note')));
  const actions = state.actions.filter((a) => a.group === 'interact' || advice.gear.includes(a.command));
  actions.sort((a, b) => Number(advice.promoted.includes(b.command)) - Number(advice.promoted.includes(a.command)));
  for (const action of actions) {
    const b = actionButton(action);
    if (advice.promoted.includes(action.command)) b.classList.add('action-priority');
    area.append(b);
  }
  if (advice.wait) {
    const wait = state.actions.find((a) => a.command === 'wait');
    area.append(waitDisclosure(advice.wait, wait));
  }
}
function renderPlay() {
  const moves = state.actions.filter((a) => a.group === 'move');
  $('room-name').textContent = roomName(state.room);
  $('room-canvas').setAttribute(
    'aria-label',
    roomName(state.room) +
      '现场，' +
      Object.entries(state.positions)
        .filter(([k, v]) => v === state.room && k !== 'diver')
        .map(([k]) => (k === 'engineer' ? '工程机器人在场' : '搬运机器人在场'))
        .join('，')
  );
  $('turn').textContent = String(state.turn).padStart(2, '0');
  $('oxygen').textContent = state.oxygen;
  $('oxygen').parentElement.classList.toggle('danger', state.oxygen <= 5);
  $('air-meter').value = state.oxygen;
  const outsidePursuit = ['bell', 'trench'].includes(state.room)
    && state.phase === 'ready' && state.plan.length === 0
    && state.inventory.some((item) => item.id === 'black_box');
  $('forecast').textContent = outsidePursuit
    ? '机器人无法沿舱外引导绳进入海沟和救生钟，追捕已中断。'
    : state.zh?.forecast || state.zh?.objective || '取回黑匣子后，寻找出口。';
  $('moves').replaceChildren(...moves.map(actionButton));
  if (!moves.length) $('moves').append(node('span', '当前无法通行', 'small'));
  renderActions();
  $('announcement').textContent =
    '第' +
    state.turn +
    '回合，' +
    roomName(state.room) +
    '，剩余氧气' +
    state.oxygen;
  updateScenes();
}
function render() {
  if (screen === 'play' && state.outcome !== 'playing') showEnding();
  else if (screen === 'play') renderPlay();
  else if (screen === 'end' && state.outcome === 'playing') play(false);
  syncControls();
}

// Two read-at-your-own-pace title cards share the tutorial's resume cursor.
// Replaying the dossier never writes that cursor or sends a turn to Prolog.
const opponents = [
  {
    id: 'engineer', number: '01', name: '工程机', task: '开舱 · 追踪',
    art: '蓝色工程机，肩部装有信号阵列，机械臂配有检修工具',
    duty: '你要把黑匣子带回海面。站内的两台货运机器人却要把它送进深水货线。工程机从控制室打开装载口，搬运机的货钳才能取出箱子。',
    trigger: '你拿到黑匣子后，它能在控制室开启追踪，把你的位置交给搬运机。工程机自己无法截停你。',
    detail: '控制室 / 追踪阵列'
  },
  {
    id: 'hauler', number: '02', name: '搬运机', task: '运箱 · 截停',
    art: '橙色搬运机，正面装有宽大的货钳',
    duty: '它从档案室夹走黑匣子，运往转运站。黑匣子落入滑槽，这次打捞就失败了。',
    trigger: '只有你带着箱子、信号已被锁定，它才能截停你。它刚进舱，你还能先走。若是你走进它守着的舱室，它当回合就能截停你。',
    detail: '转运站 / 货运滑槽'
  }
];
const tutorial = [
  ...opponents,
  {
    icon: 'map',
    heading: '第一站，中央枢纽',
    copy: '把档案室的黑匣子带回海面。先从泊位向东进入中央枢纽，那里有潜水员舱锁。到达后点「勘察」，随时可重读开锁说明。',
    example:
      '点击舱名即可移动。键盘也可以操作，W 向北，A 向西，S 向南，D 向东。'
  },
  {
    icon: 'sonar',
    heading: '先看预报，再行动',
    copy: '每回合你先行动，两台机器人随后合计最多行动一次。若预报搬运机就要取箱，箱子还在你脚边、背包也装得下，这一回合就能先拾取。',
    example: '移动、操作设备和原地等候都会耗氧。看舱图、读说明、查看装备不耗氧。拿到黑匣子后，带它到符合条件的出口，选择「启动撤离」。'
  }
];
const titles = {
  settings: '游戏设置',
  tutorial: '第一次潜航',
  dossier: '对手机体档案',
  roomBrief: '舱室说明',
  guide: '潜水手册',
  equipment: '随身装备',
  map: '观测站舱图',
  comms: '通信记录',
  inspect: '现场勘察',
  restart: '新的潜航'
};
function openPanel(name) {
  if (!['settings', 'guide', 'dossier'].includes(name) && !state) return;
  if (pending && ['restart', 'tutorial'].includes(name)) return;
  panel = name;
  overlay.dataset.view = name;
  delete overlay.dataset.film;
  delete overlay.dataset.motion;
  $('dialog-heading').textContent = titles[name];
  body.replaceChildren();
  const views = {
    tutorial: drawTutorial,
    dossier: () => drawEntryCard(false),
    roomBrief: drawRoomBrief,
    guide: drawGuide,
    settings: drawSettings,
    equipment: drawEquipment,
    map: drawMap,
    comms: drawComms,
    inspect: drawInspect,
    restart: drawRestart
  };
  views[name]();
  if (!overlay.open) overlay.showModal();
  overlay.scrollTop = 0;
  updateScenes();
  if (name === 'tutorial' || name === 'dossier') $('guide-next').focus({ preventScroll: true });
  if (name === 'roomBrief') $('brief-done').focus();
}
function drawRoomBrief() {
  const brief = window.roomBriefing(state);
  $('dialog-heading').textContent = roomName(state.room);
  displayedBrief = {
    seed: state.seed,
    start: briefHistory.start,
    room: state.room
  };
  const content = node('section', undefined, 'room-brief');
  content.id = 'room-brief-content';
  content.append(node('h3', brief.title));
  const rows = node('dl');
  for (const row of brief.rows) {
    rows.append(node('dt', row.label), node('dd', row.text));
  }
  content.append(rows);
  const done = button('返回现场', () => overlay.close(), 'primary');
  done.id = 'brief-done';
  done.setAttribute('aria-describedby', content.id);
  body.append(content, done);
}
let dossierStep = 0, dossierReturn = 'guide';
function replayDossier() {
  dossierStep = 0;
  dossierReturn = panel === 'settings' ? 'settings' : 'guide';
  openPanel('dossier');
}
function endEntryCard() {
  if (panel === 'tutorial') {
    step = opponents.length;
    openPanel('tutorial');
  } else {
    openPanel(dossierReturn);
    $('dossier-replay')?.focus({ preventScroll: true });
  }
}
function drawEntryCard(inTutorial) {
  const index = inTutorial ? step : dossierStep;
  const role = opponents[index];
  const last = index === opponents.length - 1;
  overlay.dataset.film = role.id;
  overlay.dataset.motion = String(options.motion);
  $('dialog-heading').textContent = '敌对货运组 · ' + role.name;
  const card = node('article', undefined, 'entry-card');
  const head = node('header', undefined, 'entry-header');
  const station = node('span', ' 观测站 / 机体识别');
  station.prepend(glyph('sonar'));
  head.append(station, button(inTutorial ? '跳过出场 ×' : '结束回放 ×', endEntryCard, 'entry-skip'));
  const frame = node('div', undefined, 'entry-frame');
  const plate = node('div', undefined, 'entry-plate');
  const stamp = node('span', role.number, 'entry-stamp');
  stamp.setAttribute('aria-hidden', 'true');
  const art = node('img', undefined, 'entry-hero');
  art.src = '/assets/entry-' + role.id + '.svg';
  art.alt = role.art;
  const assetMark = node('span', role.detail, 'entry-asset-mark');
  const sweep = node('span', undefined, 'entry-sweep');
  sweep.setAttribute('aria-hidden', 'true');
  plate.append(stamp, art, sweep, assetMark);
  const bio = node('section', undefined, 'entry-bio');
  const title = node('h3', role.name);
  const rule = node('div', undefined, 'entry-rule');
  rule.id = 'entry-rule';
  rule.append(node('strong', index === 0 ? '取得黑匣子后' : '在同一舱室时'), node('p', role.trigger));
  bio.append(node('div', '敌对货运组　/　' + role.number, 'entry-unit'),
    title, node('div', role.task, 'entry-task'), node('p', role.duty, 'entry-duty'), rule);
  frame.append(plate, bio);
  const foot = node('footer', undefined, 'entry-footer');
  const count = node('div', undefined, 'entry-progress');
  count.setAttribute('aria-label', '第 ' + (index + 1) + ' 幕，共两幕');
  const segments = node('span', undefined, 'entry-segments');
  for (let i = 0; i < opponents.length; i++) {
    const segment = node('i');
    if (i === index) segment.className = 'current';
    segments.append(segment);
  }
  count.append(segments, node('span', role.number + ' / 02'));
  const controls = node('div', undefined, 'entry-buttons');
  if (last) controls.append(button('上一幕', () => {
    if (inTutorial) step--; else dossierStep--;
    openPanel(panel);
  }, 'entry-prev'));
  const next = button(last ? (inTutorial ? '查看潜航任务' : '结束回放') : '下一幕 · 搬运机', () => {
    sound(index === 0 ? 340 : 450);
    if (last) endEntryCard();
    else {
      if (inTutorial) step++; else dossierStep++;
      openPanel(panel);
    }
  }, 'entry-next');
  next.id = 'guide-next';
  next.setAttribute('aria-describedby', 'entry-rule');
  controls.append(next);
  foot.append(count, controls);
  card.append(head, frame, foot);
  body.append(card);
  if (inTutorial) setActive(step);
}
function drawTutorial() {
  if (step < opponents.length) {
    drawEntryCard(true);
    return;
  }
  const { icon, heading, copy, example } = tutorial[step];
  const sample = node('div', undefined, 'guide-example');
  sample.append(glyph(icon), node('h3', heading));
  const footer = node('div', undefined, 'dialog-footer');
  const last = step === tutorial.length - 1;
  const next = button(
    last ? '进入现场' : '下一步',
    () => {
      sound();
      if (last) overlay.close();
      else {
        step++;
        openPanel('tutorial');
      }
    },
    'primary'
  );
  next.id = 'guide-next';
  footer.append(
    node(
      'span',
      '任务简报　' + (step - opponents.length + 1) + ' / ' + (tutorial.length - opponents.length),
      'step-count'
    ),
    next
  );
  const lesson = node('div');
  lesson.id = 'tutorial-lesson';
  lesson.append(sample, node('p', copy));
  if (example) lesson.append(node('p', example, 'tutorial-example'));
  next.setAttribute('aria-describedby', lesson.id);
  body.append(lesson, footer);
  setActive(step);
}
function drawGuide() {
  const sections = [
    ['任务', '取回档案室的黑匣子，带到可用的出口，选择「启动撤离」。'],
    [
      '货运机器人',
      '工程机开货舱门，也能从控制室锁定你携带的黑匣子。搬运机负责取箱和投送。它只有在你带着箱子、信号已锁定、双方同舱时，才可以用一次行动截停你。每回合你先行动。'
    ],
    [
      '行动与氧气',
      '点舱名移动，在「现场行动」操作设备或拾取物品。你先行动，机器人随后行动。查看舱图、装备和设备说明都不耗氧。'
    ],
    [
      '装备',
      '黑匣子占四格负重，背包最多装六格。氧气瓶既能给潜水服补氧，也能留到撤离时使用。'
    ],
    [
      '撤离',
      '潜艇需要控制室签发的离站许可。救生钟需要一整瓶氧气。医务舱的救生舱需要先到继电室接通电源。'
    ]
  ];
  sections.forEach(([h, p]) => body.append(node('h3', h), node('p', p)));
  body.append(dossierButton());
  if (screen === 'play')
    body.append(
      button('重看「第一次潜航」', () => {
        step = 0;
        openPanel('tutorial');
      })
    );
}
function dossierButton() {
  const btn = button('重看机器人出场', replayDossier);
  btn.id = 'dossier-replay';
  return btn;
}
function drawSettings() {
  for (const [key, text] of [
    ['motion', '场景动态'],
    ['audio', '操作音效'],
    ['big', '放大正文与行动按钮']
  ]) {
    const labelEl = node('label', undefined, 'setting-row');
    const input = node('input');
    input.type = 'checkbox';
    input.checked = options[key];
    input.id = 'setting-' + key;
    input.addEventListener('change', () => {
      options[key] = input.checked;
      save(localStorage, 'abyss.pixel.options', options);
      document.body.classList.toggle('big', options.big);
      updateScenes();
      sound();
    });
    labelEl.append(node('span', text), input);
    body.append(labelEl);
  }
  const links = node('div', undefined, 'dialog-actions');
  links.append(button('潜水手册', () => openPanel('guide')), dossierButton());
  if (screen === 'play') links.append(button('返回主菜单', menu));
  body.append(links);
}
function drawRestart() {
  const form = node('form');
  const labelEl = node('label', '潜航种子', 'seed-label');
  labelEl.htmlFor = 'seed';
  const input = node('input');
  input.id = 'seed';
  input.type = 'number';
  input.min = '0';
  input.max = '4294967295';
  input.step = '1';
  input.placeholder = '留空随机生成';
  const buttons = node('div', undefined, 'dialog-actions');
  const confirm = node('button', '开始新潜航', 'primary');
  confirm.type = 'submit';
  buttons.append(
    confirm,
    button('取消', () => overlay.close())
  );
  form.append(
    node(
      'p',
      state.outcome === 'playing'
        ? '新航次会替换当前对局。相同种子会产生相同的潮汐。'
        : '选择同一枚种子重试，或留空探索新的潮汐。'
    ),
    labelEl,
    input,
    node('span', '本局种子 ' + state.seed, 'small'),
    buttons
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity() || pending) return;
    const seed = input.value === '' ? null : input.valueAsNumber;
    confirm.disabled = true;
    const ok = await request('start', { seed });
    confirm.disabled = false;
    if (ok) {
      if (overlay.open) overlay.close();
      play(true);
    }
  });
  body.append(form);
}
function drawEquipment() {
  body.append(
    node('p', '背包负重 ' + state.load + ' / ' + state.capacity, 'hint')
  );
  if (!state.inventory.length) body.append(node('p', '背包为空。'));
  for (const item of state.inventory) {
    const row = node('div', undefined, 'slot'),
      name = node('div');
    name.append(
      node('strong', itemName(item.id)),
      node('span', '×' + item.qty + ' · 每件重 ' + item.weight, 'small')
    );
    const controls = node('div', undefined, 'slot-controls');
    for (const a of state.actions.filter(
      (a) => a.group === 'gear' && a.command.endsWith('(' + item.id + ')')
    ))
      controls.append(actionButton(a));
    row.append(name, controls);
    body.append(row);
  }
}
function drawInspect() {
  body.append(
    node('h3', roomName(state.room)),
    node('p', state.zh?.description || '')
  );
  body.append(
    node('h3', '当前任务'),
    node('p', state.zh?.objective || '取回黑匣子并撤离。')
  );
  body.append(
    node('h3', '现场物品'),
    node(
      'p',
      state.floor.map((i) => itemName(i.id) + ' ×' + i.qty).join('，') ||
        '地面没有散落物品。'
    )
  );
  body.append(
    node('h3', '环境读数'),
    node(
      'p',
      '下次基础耗氧 ' +
        state.baseCost +
        '。现在、下一回合、两回合后进入海沟，分别消耗 ' +
        state.tides.join('、') +
        ' 点氧气。'
    )
  );
  if (state.zh?.signals?.length)
    body.append(
      node('h3', '潜水服信号'),
      list(state.zh.signals, 'signal-list')
    );
  if (window.roomBriefing(state)) {
    const reopen = button('查看本舱操作说明', () => openPanel('roomBrief'));
    reopen.id = 'brief-reopen';
    body.append(reopen);
  }
}
function list(lines, cls, ordered = false) {
  const out = node(ordered ? 'ol' : 'ul', undefined, cls);
  for (const text of lines) out.append(node('li', text));
  return out;
}
function drawComms() {
  body.append(node('h3', '对手的任务'), node('p', state.zh?.teamGoal || '等待机器人计划'));
  const plan = state.zh?.plan || [];
  if (plan.length) body.append(list(plan, 'plan-list', true));
  else
    body.append(
      node(
        'p',
        state.phase === 'pending'
          ? '规划器暂停。请在现场行动中重试。'
          : '当前没有可执行的计划。'
      )
    );
  body.append(node('h3', '航行日志'));
  if (!log.length) body.append(node('p', '尚未收到记录。'));
  else
    body.append(
      list(
        log.flatMap((entry) =>
          entry.lines.map((line) => '〔' + entry.turn + '〕 ' + line)
        ),
        'log-list'
      )
    );
}
const legacyCoords = {
  dock: [0, 1],
  hub: [1, 1],
  archive: [2, 1],
  supply: [0, 2],
  control: [1, 2],
  transfer: [2, 2],
  bell: [1, 3],
  trench: [2, 3],
  relay: [0, 0],
  manifold: [1, 0],
  infirmary: [2, 0]
};
function positionsForChart() {
  const positions = new Map([['dock', [0, 0]]]),
    queue = ['dock'];
  while (queue.length) {
    const here = queue.shift();
    const [x, y] = positions.get(here);
    for (const link of state.links) {
      const forward = link.from === here;
      if (!forward && link.to !== here) continue;
      const target = forward ? link.to : link.from,
        dir = direction[link.direction];
      if (!dir || positions.has(target)) continue;
      const sign = forward ? 1 : -1;
      positions.set(target, [x + dir.dx * sign, y + dir.dy * sign]);
      queue.push(target);
    }
  }
  if (positions.size !== state.rooms.length)
    return new Map(state.rooms.map((r) => [r.id, legacyCoords[r.id]]));
  return positions;
}
function drawMap() {
  const positions = positionsForChart(),
    coords = [...positions.values()];
  const xs = coords.map((c) => c[0]),
    ys = coords.map((c) => c[1]);
  const minX = Math.min(...xs),
    minY = Math.min(...ys);
  const cols = Math.max(...xs) - minX + 1,
    rows = Math.max(...ys) - minY + 1;
  const chart = node('div', undefined, 'chart');
  chart.style.gridTemplateColumns = 'repeat(' + cols + ',1fr)';
  chart.style.gridTemplateRows = 'repeat(' + rows + ', minmax(63px,1fr))';
  const norm = (id) => {
    const [x, y] = positions.get(id);
    return [x - minX, y - minY];
  };
  for (const link of state.links) {
    const [x, y] = norm(link.from),
      [u, v] = norm(link.to);
    const edge = node(
      'div',
      undefined,
      'graph-edge ' + link.kind + (v === y ? ' horizontal' : '')
    );
    edge.style.left = ((Math.min(x, u) + 0.5) / cols) * 100 + '%';
    edge.style.top = ((Math.min(y, v) + 0.5) / rows) * 100 + '%';
    edge.style.width = u === x ? '2px' : (Math.abs(u - x) / cols) * 100 + '%';
    edge.style.height = y === v ? '2px' : (Math.abs(v - y) / rows) * 100 + '%';
    chart.append(edge);
  }
  for (const r of state.rooms) {
    const [x, y] = norm(r.id);
    const move = state.actions.find(
      (a) => a.group === 'move' && a.target === r.id
    );
    const cell = move
      ? button(roomName(r.id), () => act(move), 'choice-node reachable')
      : node('div', roomName(r.id), 'choice-node');
    if (move) cell.dataset.command = move.command;
    cell.style.gridColumn = String(x + 1);
    cell.style.gridRow = String(y + 1);
    if (r.id === state.room) cell.classList.add('current');
    const labels = [];
    if (r.id === 'archive' && state.locked) labels.push('封锁');
    const titles = { diver: '你', engineer: '工程机', hauler: '搬运机' };
    for (const [role, where] of Object.entries(state.positions))
      if (where === r.id) labels.push(titles[role]);
    if (labels.length) cell.append(node('span', labels.join('·'), 'markers'));
    chart.append(cell);
  }
  body.append(
    node('p', '青框是你的位置，点击金字舱室即可移动。', 'hint'),
    chart,
    node('p', '━━　机器人可通行　　 ┄┄　潜水员专用', 'small'),
    node(
      'p',
      '种子 ' + state.seed + '　·　' + state.rooms.length + ' 间舱室',
      'small'
    )
  );
}
overlay.addEventListener('close', () => {
  if (overlay.open) return;
  if (panel === 'roomBrief') markBriefRead();
  if (panel === 'tutorial' && screen === 'play' && state) setActive();
  panel = '';
  updateScenes();
  offerRoomBrief();
});
overlay.addEventListener('cancel', (event) => {
  if (overlay.dataset.film) {
    event.preventDefault();
    endEntryCard();
  }
});
$('close').addEventListener('click', () => overlay.close());
$('start').addEventListener('click', start);
$('end-menu').addEventListener('click', menu);
$('title-guide').addEventListener('click', () => openPanel('guide'));
$('replay').addEventListener('click', () => openPanel('restart'));
$('new-game').addEventListener('click', () => openPanel('restart'));
$('sync').addEventListener('click', () => request('load'));
document
  .querySelectorAll('[data-open]')
  .forEach((b) => b.addEventListener('click', () => openPanel(b.dataset.open)));
document.addEventListener('keydown', (event) => {
  if (
    event.repeat ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  if (overlay.open || pending) return;
  if (event.target.matches('input,textarea,select')) return;
  if (
    screen === 'title' &&
    event.key === 'Enter' &&
    !event.target.closest('button')
  ) {
    event.preventDefault();
    start();
    return;
  }
  if (screen !== 'play' || !state) return;
  const key = event.key.toLowerCase();
  const panels = { m: 'map', i: 'equipment', c: 'comms', escape: 'settings' };
  if (panels[key]) {
    event.preventDefault();
    openPanel(panels[key]);
    return;
  }
  const dir = {
    a: 'w',
    d: 'e',
    w: 'n',
    s: 's',
    arrowleft: 'w',
    arrowright: 'e',
    arrowup: 'n',
    arrowdown: 's'
  }[key];
  if (!dir) return;
  event.preventDefault();
  if (offline) return;
  const move = state.actions.find(
    (a) => a.group === 'move' && a.direction === dir
  );
  if (move) act(move);
  else toast('此刻无法向' + direction[dir].name + '通行。');
});
document.body.classList.toggle('big', options.big);
request('load').then((ok) => {
  if (!ok) return;
  const prev = stored(sessionStorage, 'abyss.pixel.active');
  if (prev?.seed === state.seed && prev.screen === 'play') {
    const resumeTutorial =
      Number.isInteger(prev.step) &&
      prev.step >= 0 &&
      prev.step < tutorial.length;
    play(resumeTutorial, resumeTutorial ? prev.step : 0);
  } else if (
    prev?.seed === state.seed &&
    prev.screen === 'end' &&
    state.outcome !== 'playing'
  )
    showEnding();
});
