'use strict';
const assert = require('node:assert/strict');
const core = require('../reminders.js');

function bjMs(y, m, d, hh, mm) {
  return Date.UTC(y, m - 1, d, (hh || 0) - 8, mm || 0, 0, 0);
}

// 1. 08:00 not opened -> opens at 10:30 -> immediately due
const item = {
  id: 'rem_claude',
  title: 'Claude 订阅礼品卡充值',
  schedule_type: 'monthly',
  day_of_month: 19,
  remind_time: '08:00',
  next_due_date: '2026-12-19',
  snooze_until_date: '',
  confirm_phrase: '已续费',
  enabled: true,
  completed: false,
  history: [],
};
assert.equal(core.isItemDue(item, bjMs(2026, 12, 19, 7, 59)), false);
assert.equal(core.isItemDue(item, bjMs(2026, 12, 19, 8, 0)), true);
assert.equal(core.isItemDue(item, bjMs(2026, 12, 19, 10, 30)), true);

// 2. Non-matching reply -> snooze to tomorrow 08:00
const res1 = core.applyResponseLocal(item, '还没买卡，晚上看', bjMs(2026, 12, 19, 10, 30));
assert.equal(res1.outcome.matched, false);
assert.equal(res1.item.next_due_date, '2026-12-19');
assert.equal(res1.item.snooze_until_date, '2026-12-20');
assert.equal(core.isItemDue(res1.item, bjMs(2026, 12, 19, 23, 59)), false);
assert.equal(core.isItemDue(res1.item, bjMs(2026, 12, 20, 7, 59)), false);
assert.equal(core.isItemDue(res1.item, bjMs(2026, 12, 20, 8, 0)), true);
assert.equal(core.isItemDue(res1.item, bjMs(2026, 12, 20, 14, 15)), true);

// 3. Partial match must NOT count as 已续费
const resPartial = core.applyResponseLocal(res1.item, '我已续费了', bjMs(2026, 12, 20, 14, 15));
assert.equal(resPartial.outcome.matched, false);
assert.equal(resPartial.item.snooze_until_date, '2026-12-21');

// 4. Exact match "已续费" advances to next month and clears snooze
const res2 = core.applyResponseLocal(resPartial.item, ' 已续费 ', bjMs(2026, 12, 21, 9, 0));
assert.equal(res2.outcome.matched, true);
assert.equal(res2.item.snooze_until_date, '');
assert.equal(res2.item.next_due_date, '2027-01-19');
assert.equal(core.isItemDue(res2.item, bjMs(2026, 12, 21, 12, 0)), false);
assert.equal(core.isItemDue(res2.item, bjMs(2027, 1, 19, 7, 59)), false);
assert.equal(core.isItemDue(res2.item, bjMs(2027, 1, 19, 8, 0)), true);

// 5. Month-end day 31 clamping (Jan 31 -> Feb 28 -> Mar 31)
const endMonth = {
  id: 'rem_end',
  title: '月底 VPS',
  schedule_type: 'monthly',
  day_of_month: 31,
  remind_time: '08:00',
  next_due_date: '2027-01-31',
  snooze_until_date: '',
  confirm_phrase: '已续费',
  enabled: true,
  completed: false,
  history: [],
};
const feb = core.applyResponseLocal(endMonth, '已续费', bjMs(2027, 1, 31, 9, 0)).item;
assert.equal(feb.next_due_date, '2027-02-28');
const mar = core.applyResponseLocal(feb, '已续费', bjMs(2027, 2, 28, 9, 0)).item;
assert.equal(mar.next_due_date, '2027-03-31');

// 6. Interval days & once
const iv = {
  id: 'rem_iv',
  title: '30天周期',
  schedule_type: 'interval_days',
  interval_days: 30,
  remind_time: '08:00',
  next_due_date: '2026-12-01',
  snooze_until_date: '',
  confirm_phrase: '已续费',
  enabled: true,
  completed: false,
  history: [],
};
const ivNext = core.applyResponseLocal(iv, '已续费', bjMs(2027, 1, 5, 10, 0)).item;
assert.equal(ivNext.next_due_date, '2027-01-30');

const once = {
  id: 'rem_once',
  title: '单次续费',
  schedule_type: 'once',
  remind_time: '08:00',
  next_due_date: '2026-12-19',
  snooze_until_date: '',
  confirm_phrase: '已续费',
  enabled: true,
  completed: false,
  history: [],
};
const onceDone = core.applyResponseLocal(once, '已续费', bjMs(2026, 12, 19, 9, 0)).item;
assert.equal(onceDone.completed, true);
assert.equal(core.isItemDue(onceDone, bjMs(2027, 1, 1, 10, 0)), false);

console.log('reminders unit tests: OK');

// Rescheduling the current occurrence overrides a carry-over from its old date.
// Editing only the recurring day preserves the pending occurrence and history.
const pendingReschedule = core.applyResponseLocal(item, '稍后办理', bjMs(2026, 12, 19, 10, 30)).item;
const rescheduleHistory = JSON.stringify(pendingReschedule.history);
for (const schedule_type of ['once', 'monthly', 'yearly', 'interval_days']) {
  const changed = {...pendingReschedule, schedule_type, next_due_date: '2026-12-28', day_of_month: 28};
  assert.equal(core.effectiveTriggerDate(changed), '2026-12-28');
  assert.equal(core.isItemDue(changed, bjMs(2026, 12, 20, 8)), false);
  assert.equal(core.isItemDue(changed, bjMs(2026, 12, 28, 8) - 1), false);
  assert.equal(core.isItemDue(changed, bjMs(2026, 12, 28, 8)), true);
  assert.equal(core.describeStatus(changed, bjMs(2026, 12, 20, 8)).kind, 'upcoming');
  assert.equal(JSON.stringify(changed.history), rescheduleHistory);
  const stillPending = core.applyResponseLocal(changed, '稍后办理', bjMs(2026, 12, 28, 8)).item;
  assert.equal(stillPending.snooze_until_date, '2026-12-29');
  assert.equal(core.isItemDue(stillPending, bjMs(2026, 12, 29, 8)), true);
}
assert.equal(core.isItemDue({...pendingReschedule, day_of_month: 28}, bjMs(2026, 12, 20, 8)), true);
assert.equal(JSON.stringify(pendingReschedule.history), rescheduleHistory);
console.log('reminder reschedule and recurring-day regression: OK');

// 7. Menstrual two-phase cycle: advance trigger -> snooze -> start w/ date calibration -> end -> next cycle
const mBase = core.recomputeMenstrual({
  phase: 'waiting_start',
  last_period_start: '2026-11-21',
  cycle_length: 28,
  period_length: 5,
  advance_days: 2,
  track_end: true,
  end_confirm_phrase: '已结束',
  records: [{ start_date: '2026-11-21', end_date: '', duration_days: 0, cycle_days: 0 }],
}, '2026-12-10', false);
assert.equal(mBase.menstrual.predicted_next_start, '2026-12-19');
assert.equal(mBase.next_due_date, '2026-12-17');

const mItem = {
  id: 'rem_period',
  title: '月经周期强提醒',
  schedule_type: 'menstrual',
  remind_time: '08:00',
  next_due_date: mBase.next_due_date,
  snooze_until_date: '',
  confirm_phrase: '已来',
  enabled: true,
  completed: false,
  history: [],
  menstrual: mBase.menstrual,
};
assert.equal(core.isItemDue(mItem, bjMs(2026, 12, 17, 7, 59)), false);
assert.equal(core.isItemDue(mItem, bjMs(2026, 12, 17, 8, 0)), true);

// Non-matching reply "还没来" -> snooze to Dec 18 08:00
const mSnooze = core.applyResponseLocal(mItem, '还没来', bjMs(2026, 12, 17, 9, 0));
assert.equal(mSnooze.outcome.matched, false);
assert.equal(mSnooze.item.snooze_until_date, '2026-12-18');
assert.equal(mSnooze.item.menstrual.phase, 'waiting_start');

// Confirm "已来" on Dec 21 with event_date=Dec 20 (yesterday)
const mStart = core.applyResponseLocal(mSnooze.item, '已来', bjMs(2026, 12, 21, 9, 0), '2026-12-20');
assert.equal(mStart.outcome.matched, true);
assert.equal(mStart.item.menstrual.phase, 'on_period');
assert.equal(mStart.item.menstrual.current_period_start, '2026-12-20');
assert.equal(mStart.item.next_due_date, '2026-12-25');
assert.equal(core.activeConfirmPhrase(mStart.item), '已结束');

// Confirm "已结束" on Dec 26 with event_date=Dec 25
const mEnd = core.applyResponseLocal(mStart.item, '已结束', bjMs(2026, 12, 26, 9, 0), '2026-12-25');
assert.equal(mEnd.outcome.matched, true);
assert.equal(mEnd.item.menstrual.phase, 'waiting_start');
assert.equal(mEnd.item.menstrual.records[1].duration_days, 6);
assert.equal(mEnd.item.menstrual.records[1].cycle_days, 29);
assert(mEnd.item.next_due_date > '2026-12-26');

// 8. Adaptive prediction down-weights extreme outlier
const predOutlier = core.predictMenstrualCycle([
  { start_date: '2026-05-01', end_date: '2026-05-05' },
  { start_date: '2026-05-31', end_date: '2026-06-04' },
  { start_date: '2026-06-30', end_date: '2026-07-04' },
  { start_date: '2026-07-31', end_date: '2026-08-04' },
  { start_date: '2026-08-30', end_date: '2026-09-03' },
  { start_date: '2026-10-27', end_date: '2026-10-31' }, // 58-day outlier
], 30, 5);
assert.equal(predOutlier.valid_cycle_count, 5);
assert(predOutlier.predicted_cycle_length >= 29 && predOutlier.predicted_cycle_length <= 33);

// 9. Manual backfill & delete record
const bf = core.applyMenstrualLogLocal(mItem, {
  mode: 'backfill',
  start_date: '2026-10-22',
  end_date: '2026-10-26',
}, bjMs(2026, 12, 15, 9, 0));
assert.equal(bf.item.menstrual.records.length, 2);
const del = core.applyMenstrualLogLocal(bf.item, {
  mode: 'delete_record',
  start_date: '2026-10-22',
}, bjMs(2026, 12, 15, 9, 5));
assert.equal(del.item.menstrual.records.length, 1);

console.log('reminders + menstrual unit tests: OK');

// 10. Smart quick-add preset filtering: hide existing presets, show only unadded ones
assert.equal(core.getAvailablePresets([]).length, core.PRESETS.length);
const liveLikeItems = [
  { id: '1', title: 'Claude 订阅礼品卡充值', schedule_type: 'monthly' },
  { id: '2', title: '美国 VPS 提前续费', schedule_type: 'monthly' },
  { id: '3', title: '主域名 tlomcc.cc.cd 提前续期', schedule_type: 'yearly' },
  { id: '4', title: '备用域名 tlomcc.us.ci 提前续期', schedule_type: 'yearly' },
  { id: '5', title: '月经周期强提醒', schedule_type: 'menstrual' },
];
const remain = core.getAvailablePresets(liveLikeItems);
assert.deepEqual(remain.map((x) => x.key), ['cn_vps']);

const allAdded = liveLikeItems.concat([
  { id: '6', title: '国内 VPS 提前续费', schedule_type: 'monthly' },
]);
assert.deepEqual(core.getAvailablePresets(allAdded), []);

// Removing Claude reminder brings claude_giftcard preset back
const withoutClaude = allAdded.filter((x) => x.id !== '1');
assert.deepEqual(core.getAvailablePresets(withoutClaude).map((x) => x.key), ['claude_giftcard']);
console.log('reminders smart quick-add preset tests: OK');
