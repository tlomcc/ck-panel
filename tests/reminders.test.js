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
