const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../date-logic.js');

test('月末の月次加算は存在しない日を月末へ丸める', () => {
  assert.equal(logic.addMonthsClamped('2024-01-31', 1), '2024-02-29');
  assert.equal(logic.addMonthsClamped('2023-01-31', 1), '2023-02-28');
  assert.equal(logic.addMonthsClamped('2024-03-31', -1), '2024-02-29');
});

test('うるう年の判定と2月の日数が正しい', () => {
  assert.equal(logic.isLeapYear(2024), true);
  assert.equal(logic.isLeapYear(1900), false);
  assert.equal(logic.isLeapYear(2000), true);
  assert.equal(logic.daysInMonth(2024, 2), 29);
  assert.equal(logic.daysInMonth(2023, 2), 28);
});

test('期限切れは負の残り日数と expired グループになる', () => {
  assert.equal(logic.daysUntil('2024-05-01', '2024-05-08'), -7);
  assert.equal(logic.classifyByDays(-1), 'expired');
  assert.equal(logic.itemWithDeadline({
    id: 'x',
    dueDate: '2024-05-01',
    cycle: 'once',
  }, '2024-05-08').group, 'expired');
});

test('残り日数の境界でグループ分けする', () => {
  assert.equal(logic.classifyByDays(0), 'within7');
  assert.equal(logic.classifyByDays(7), 'within7');
  assert.equal(logic.classifyByDays(8), 'within30');
  assert.equal(logic.classifyByDays(30), 'within30');
  assert.equal(logic.classifyByDays(31), 'later');
});

test('月次更新は基準日を過ぎた分だけ次回日へ進める', () => {
  assert.equal(logic.nextRenewalDate('2024-01-15', 'monthly', '2024-01-15'), '2024-01-15');
  assert.equal(logic.nextRenewalDate('2024-01-15', 'monthly', '2024-01-16'), '2024-02-15');
  assert.equal(logic.nextRenewalDate('2024-01-31', 'monthly', '2024-03-30'), '2024-03-31');
  assert.equal(logic.nextRenewalDate('2024-01-31', 'monthly', '2024-03-31'), '2024-03-31');
  assert.equal(logic.nextRenewalDate('2024-01-31', 'monthly', '2024-04-01'), '2024-04-30');
});

test('年次更新は基準日を過ぎた分だけ次回日へ進める', () => {
  assert.equal(logic.nextRenewalDate('2023-05-10', 'yearly', '2024-05-09'), '2024-05-10');
  assert.equal(logic.nextRenewalDate('2023-05-10', 'yearly', '2024-05-10'), '2024-05-10');
  assert.equal(logic.nextRenewalDate('2023-05-10', 'yearly', '2024-05-11'), '2025-05-10');
  assert.equal(logic.nextRenewalDate('2024-02-29', 'yearly', '2025-03-01'), '2026-02-28');
});

test('一回限りの期限は自動で繰り上げない', () => {
  assert.equal(logic.nextRenewalDate('2024-05-10', 'once', '2025-01-01'), '2024-05-10');
});

test('月額換算は通貨別に集計し一回限りと終了を除く', () => {
  const totals = logic.monthlyTotals([
    { amount: 1200, currency: 'JPY', cycle: 'monthly', status: 'active' },
    { amount: 12000, currency: 'JPY', cycle: 'yearly', status: 'cancelled' },
    { amount: 5000, currency: 'JPY', cycle: 'once', status: 'active' },
    { amount: 999, currency: 'JPY', cycle: 'monthly', status: 'ended' },
    { amount: 12, currency: 'USD', cycle: 'yearly', status: 'active' },
  ]);
  assert.deepEqual(totals, { JPY: 2200, USD: 1 });
});

test('日数の加算は月またぎと年またぎを処理する', () => {
  assert.equal(logic.addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(logic.addDays('2024-02-29', 1), '2024-03-01');
  assert.equal(logic.addDays('2024-12-31', 1), '2025-01-01');
  assert.equal(logic.addDays('2025-01-01', -1), '2024-12-31');
});

test('不正な日付文字列を検出する', () => {
  assert.equal(logic.isValidDateString('2024-02-29'), true);
  assert.equal(logic.isValidDateString('2023-02-29'), false);
  assert.equal(logic.isValidDateString('2024-13-01'), false);
  assert.equal(logic.isValidDateString('not-a-date'), false);
});
