import { cues, groups } from './ride.js';
import { stages, stageAt } from './route.js';
import prompts from './prompts.json' with { type: 'json' };

const labels = Object.fromEntries(cues);
const csvCell = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"';

export function csv(ride) {
  const rows = [
    ['骑行秒数', '本次里程(m)', '路线位置(m)', '路段', '任务', '事件', '说明', '速度(km/h)',
      '坡度(%)', '踏频(rpm)', '模拟心率(bpm)', '估算热量(kcal)'],
  ];
  const samples = ride.history.map(r => ({ ...r, event: '运动采样', detail: r.assist ? '辅助刹车' : '' }));
  for (const row of [...ride.timeline, ...samples].sort((a, b) => a.time - b.time)) {
    const taskStage = groups.findIndex(group => group.includes(row.task));
    const stage = ride.practice ?? (taskStage >= 0 ? taskStage : stageAt(row.s));
    rows.push([row.time.toFixed(3), (row.s - ride.from).toFixed(2), row.s.toFixed(2),
      stages[stage].name, labels[row.task], row.event, prompts[row.detail] ?? row.detail,
      row.speed.toFixed(1), Number(row.grade.toFixed(1)).toFixed(1), Math.round(row.cadence), Math.round(row.heart), row.energy.toFixed(2)]);
  }
  return '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
export function saveLog(ride) {
  const file = new Blob([csv(ride)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = '松风骑行-' + (ride.practice === null ? '全程' : stages[ride.practice].name) + '-' +
    new Date().toISOString().replace(/[:.]/g, '-') + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

