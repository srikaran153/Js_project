// Run: node test.js
const assert = require("assert");
const { sharesFor, splitError, balances, settle } = require("./logic.js");
const eq = (amount, among) => ({ amount, paidBy: among[0], split: { method: "equal", among } });

assert.deepStrictEqual(Object.values(sharesFor(eq(100000, ["a", "b", "c"]))), [33334, 33333, 33333]);
assert.strictEqual(settle({ a: 50000, b: -30000, c: -20000 }).length, 2);
assert.match(splitError({ amount: 1000, split: { method: "exact", among: ["a"], exact: { a: 900 } } }), /short by ₹1.00/);

const ids = ["a", "b", "c", "d"], g = { members: ids.map(id => ({ id })), expenses: [], settlements: [] };
for (let i = 0; i < 20; i++) {
  const method = ["equal", "percent", "shares"][i % 3];
  g.expenses.push({ amount: 1001 + i * 997, paidBy: ids[i % 4], split: { method, among: ids,
    percent: { a: 33.33, b: 33.33, c: 33.33, d: 0.01 }, shares: { a: 2, b: 1, c: 1, d: 3 } } });
}
for (let i = 0; i < 3; i++) g.settlements.push({ from: "a", to: "b", amount: 100 + i });
const bal = balances(g); // throws unless the sum is zero
for (const t of settle(bal)) { bal[t.from] += t.amount; bal[t.to] -= t.amount; }
assert.ok(Object.values(bal).every(v => v === 0));
console.log("All tests passed");
