'use strict';

(() => {
  const row = (label, text) => ({ label, text });
  const card = (title, ...rows) => ({ title, rows });
  const can = (state, command) =>
    state.actions.some((action) => action.command === command);
  const carries = (state, item) =>
    state.inventory.some((entry) => entry.id === item);
  const onFloor = (state, item) =>
    state.floor.some((entry) => entry.id === item);

  function relay({ devices }) {
    if (devices.medical_power) {
      return card(
        '医疗回路已接通',
        row('医务舱', '熔丝已接入医疗回路。带黑匣子到医务舱即可启动撤离。')
      );
    }
    if (devices.freight_diverted) {
      return card(
        '熔丝已用于货运回路',
        row(
          '货运电源',
          devices.grid_offline
            ? '货运已断电。工程机必须回到这里修好线路，搬运机才能取件或投送。'
            : '工程机已修好线路，货运恢复。'
        ),
        row('医疗电源', '分流开关已锁定。本次潜航只能从潜艇泊位或救生钟撤离。')
      );
    }
    return card(
      '分流开关只有一枚熔丝',
      row(
        '熔断货运回路',
        '断电会拖延货运。工程机修好线路前，搬运机无法取件或投送。代价是用掉唯一的熔丝，医疗救生舱将无法启动。'
      ),
      row(
        '为医疗救生舱供电',
        '也可保留熔丝，拿到黑匣子后回到这里，用箱内的事故编号接通医疗电源。医务舱随即成为撤离点。'
      )
    );
  }

  function manifold(state) {
    if (!state.locked) {
      return card(
        '档案室压力已平衡',
        row('舱门已开', '档案室已经可以进入。无需再操作泄压阀。')
      );
    }
    const cost = state.baseCost + 2;
    return card(
      '泄压阀通往档案室',
      row(
        '手动泄压',
        '消耗潜水服里的氧气，直接打开档案室舱门。背包里的整瓶氧气可以留作补给或供救生钟上浮。'
      ),
      row(
        '本次耗氧',
        `操作本身需 2 点氧气，加上本回合的 ${state.baseCost} 点，共需 ${cost} 点。` +
          (state.oxygen <= cost ? '当前余氧不足，无法操作。' : '')
      )
    );
  }

  function hub(state) {
    if (!state.locked) {
      return card('档案室入口', row('舱门已开', '中央枢纽东侧直通档案室。'));
    }
    return card(
      '档案室入口',
      row(
        '用一瓶氧气开锁',
        '将整瓶氧气接入舱门，门两侧压力平衡后即可向东进入。开锁和进入各用一回合。'
      ),
      row('保留气瓶', '南面的控制室有压力泵，可以用站内电力开启同一扇门。')
    );
  }

  function control(state) {
    let permit;
    if (state.signals.includes('Dock clearance filed')) {
      permit = '许可已签发。带黑匣子回潜艇泊位即可撤离。';
    } else if (can(state, 'authorize')) {
      permit =
        '扫描已受干扰，现在可以办理许可。终端还会给潜水服补充最多 5 点氧气。';
    } else {
      permit =
        '带黑匣子到控制室，启动干扰器，再趁扫描中断时办理许可。凭许可可乘泊位的潜艇撤离。';
    }
    return card(
      '压力泵与许可终端',
      row(
        '启动压力泵',
        state.locked
          ? '用站内电力打开档案室舱门。操作占一回合，保留整瓶氧气。'
          : '档案室舱门已开，压力泵无需再启动。'
      ),
      row('签发泊位许可', permit)
    );
  }

  function dock(state) {
    const rows = [];
    if (onFloor(state, 'jammer')) {
      rows.push(
        row(
          '拾取干扰器',
          '泊位有一台干扰器。带上它可暂时避开追踪，也可在控制室办理返航许可。拾取消耗一回合。'
        )
      );
    }
    rows.push(
      row(
        '启动撤离',
        can(state, 'escape')
          ? '黑匣子已装入背包，返航许可已签发。潜艇可以起航。'
          : '潜艇起航需要黑匣子和泊位许可。许可由控制室签发。'
      )
    );
    return card('返航潜艇', ...rows);
  }

  function archive(state) {
    let tray = '托盘已空。「勘察」中的当前任务会提示去哪里取回黑匣子。';
    if (onFloor(state, 'black_box')) {
      tray =
        '黑匣子占 4 格负重。' +
        (state.capacity - state.load < 4
          ? '背包空间不足，在装备中放下物品后才能拾取。'
          : '拾取后，工程机会启动追踪，搬运机会尝试截停携箱的潜水员。');
    } else if (carries(state, 'black_box')) {
      tray = '黑匣子已在背包中。接下来的任务是把它带到撤离点。';
    }
    return card(
      '黑匣子托盘',
      row('拾取黑匣子', tray),
      row(
        '货单已抄录',
        '潜水服在进门时自动抄录货单。若搬运机先取走箱子，可凭货单在转运站截货。'
      )
    );
  }

  function rack(state) {
    if (!state.devices.rack_full) return '转运站和海沟共用的备用瓶架已空。';
    if (!state.devices.rack_released)
      return '瓶架仍上锁。工程机开启货舱门或干扰器生效时，锁扣会松开。';
    return '瓶架上有一整瓶氧气。可取走备用瓶，也可排空它，用气泡遮挡这一回合的扫描。';
  }

  function transfer(state) {
    let freight;
    if (onFloor(state, 'black_box')) {
      freight = row(
        '拾取黑匣子',
        '箱子在托盘上。腾出 4 格负重后拾取，拾取需要单独一回合。'
      );
    } else if (carries(state, 'black_box')) {
      freight = row(
        '海沟入口',
        '南侧引导绳通往海沟，机器人无法跟进。进入海沟的耗氧量随潮汐变化。'
      );
    } else if (state.signals.includes('Cargo override spent')) {
      freight = row('货钳', '手动解锁已经用过，本次潜航无法再次截货。');
    } else {
      freight = row(
        '干扰货钳并截货',
        can(state, 'intercept_cargo')
          ? '载有黑匣子的搬运机正在这里。消耗一台干扰器，货钳就会松开。箱子落在托盘上，还需单独拾取。'
          : '先到档案室抄录货单。载有黑匣子的搬运机到站后，可消耗一台干扰器松开货钳。每次潜航只能截货一次。'
      );
    }
    return card('货运滑槽', freight, row('舱壁备用瓶', rack(state)));
  }

  function trench(state) {
    const cost = state.baseCost + 2;
    const rescue =
      '与技师共用供氧管并接上救援绳。' +
      `本回合共耗 ${cost} 点氧气。带技师上浮才能完成救援。` +
      (state.oxygen <= cost ? '当前余氧不足。' : '');
    return card(
      '海沟救援',
      row(
        '接上技师的救援绳',
        state.devices.crew_tethered ? '救援绳已接好。技师将随你撤离。' : rescue
      ),
      row(
        '引导绳',
        '向西可到救生钟。上浮需要一整瓶氧气，转运站与海沟共用同一个备用瓶架。'
      )
    );
  }

  function bell(state) {
    const missing = [];
    if (!carries(state, 'black_box')) missing.push('黑匣子');
    if (!carries(state, 'oxygen_tank')) missing.push('一整瓶氧气');
    const ready = can(state, 'escape');
    let launch = '装备已齐，等本回合的机器人计划恢复后即可撤离。';
    if (ready) {
      launch = '黑匣子和整瓶氧气已就位。点「启动撤离」给浮囊充气，立即上浮。';
    } else if (missing.length) {
      launch = '尚缺' + missing.join('和') + '。';
      if (!carries(state, 'oxygen_tank')) launch += '浮囊需要背包里的整瓶氧气。';
    }
    const rows = [row('启动撤离', launch)];
    if (!ready && state.oxygen <= state.tides[0]) {
      let warning = '返回海沟要耗氧 ' + state.tides[0] + '，你只剩 ' + state.oxygen + '，现在出发会耗尽氧气。';
      if (state.oxygen <= state.baseCost) warning += '等待也会耗尽氧气。';
      rows.push(row('余氧', warning));
    }
    if (state.devices.crew_tethered) rows.push(row('随行人员', '系着救援绳的是海沟技师。'));
    return card('救生钟浮囊', ...rows);
  }

  function infirmary(state) {
    let power = '救生舱尚未通电。带黑匣子到继电室，将熔丝接入医疗回路。';
    if (state.devices.medical_power)
      power =
        '医疗回路已接通。携带黑匣子即可在这里启动撤离，无需气瓶或泊位许可。';
    else if (state.devices.freight_diverted)
      power =
        '熔丝已用于货运回路，本次潜航无法从这里撤离。可改走潜艇泊位或救生钟。';
    return card('医疗救生舱', row('救生舱电源', power));
  }

  function supply() {
    return card(
      '应急补给',
      row(
        '氧气瓶',
        '每瓶占 2 格负重。在装备中使用可补回最多 6 点氧气。回程乘救生钟需要保留一整瓶。'
      ),
      row(
        '干扰器',
        '每台占 1 格负重。启动后阻断本回合和下一回合的机器人扫描。背包限重 6 格，黑匣子要占 4 格。'
      )
    );
  }

  const rooms = {
    dock,
    hub,
    archive,
    supply,
    control,
    transfer,
    trench,
    bell,
    relay,
    manifold,
    infirmary
  };
  window.roomBriefing = (state) =>
    Object.hasOwn(rooms, state.room) ? rooms[state.room](state) : null;
})();
