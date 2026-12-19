import test from 'node:test';
import assert from 'node:assert/strict';
import { previewBrickEconomy } from '../../apps/web/src/lib/collection/brick-economy.ts';
import { allocateMinorUnits } from '../../apps/web/src/lib/collection/money.ts';

const header = 'Number,Name,Status,Paid,Date,Condition,Notes\r\n';

test('preserves copies, multiline notes, wanted rows and unknown prices', () => {
  const result = previewBrickEconomy('\uFEFF' + header +
    '123-1,"Set, one",Owned,12.34,2/29/2024,UsedIncomplete,"Missing ""part""\r\nBox"\r\n' +
    '123-1,Set,Owned,0.00,2/30/2026,New,\r\n' +
    '456-1,Other,Wanted,,,,\r\n');
  assert.equal(result.owned, 2);
  assert.equal(result.wanted, 1);
  assert.equal(result.repeatedSetNumbers, 1);
  assert.equal(result.rows[0].paidCents, 1234n);
  assert.equal(result.rows[0].notes, 'Missing "part"\r\nBox');
  assert.equal(result.rows[0].date, '2024-02-29');
  assert.equal(result.rows[1].date, null);
  assert.equal(result.rows[1].issues.length, 2);
  assert.equal(result.rows[2].paidCents, null);
});

test('rejects invalid CSV and missing fields', () => {
  assert.throws(() => previewBrickEconomy('Number,Name\n1,foo'));
  assert.throws(() => previewBrickEconomy(header + '1,"unclosed'));
  assert.throws(() => previewBrickEconomy(header + '1,x,Owned'));
});

test('allocates cents exactly and consistently regardless of input order', () => {
  const lines = [{ id: 'b', weight: 1n }, { id: 'a', weight: 1n }, { id: 'c', weight: 1n }];
  const expected = [{ id: 'a', amount: 4n }, { id: 'b', amount: 3n }, { id: 'c', amount: 3n }];
  assert.deepEqual(allocateMinorUnits(10n, lines), expected);
  assert.deepEqual(allocateMinorUnits(10n, [...lines].reverse()), expected);
  assert.throws(() => allocateMinorUnits(1n, []));
  assert.throws(() => allocateMinorUnits(1n, [{ id: 'a', weight: -1n }]));
  assert.throws(() => allocateMinorUnits(1n, [{ id: 'a', weight: 1n }, { id: 'a', weight: 1n }]));
});
