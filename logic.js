// Money is always whole paise, so no decimal drift.
const sum = a => a.reduce((s, v) => s + v, 0);

// Rounding: equal -> leftover paise go 1 each to the first selected members.
// Percent/shares -> rounding difference goes to the largest share.
function sharesFor({ split, amount }) {
  const ids = split.among;
  if (split.method === "equal") {
    const base = Math.floor(amount / ids.length), rem = amount - base * ids.length;
    return Object.fromEntries(ids.map((id, i) => [id, base + (i < rem ? 1 : 0)]));
  }
  if (split.method === "exact") return { ...split.exact };
  const w = split.method === "percent" ? split.percent : split.shares;
  const total = split.method === "percent" ? 100 : sum(ids.map(id => w[id]));
  const raw = ids.map(id => ({ id, v: Math.round(amount * w[id] / total) }));
  const diff = amount - sum(raw.map(r => r.v));
  [...raw].sort((a, b) => b.v - a.v)[0].v += diff;
  return Object.fromEntries(raw.map(r => [r.id, r.v]));
}

// Returns an error message, or "" if the split is valid.
function splitError({ split, amount }) {
  const ids = split.among;
  if (!(amount > 0)) return "Enter an amount above zero.";
  if (!ids.length) return "Select at least one member.";
  const w = split[{ exact: "exact", percent: "percent", shares: "shares" }[split.method]];
  if (!w) return "";
  if (ids.some(id => !(w[id] >= 0))) return "Values cannot be negative.";
  const t = sum(ids.map(id => w[id]));
  if (split.method === "exact" && t !== amount)
    return `Exact amounts are ${t < amount ? "short" : "over"} by ₹${(Math.abs(amount - t) / 100).toFixed(2)}.`;
  if (split.method === "percent" && Math.round(t * 100) !== 10000)
    return `Percentages total ${+t.toFixed(2)}%, they must total 100%.`;
  if (split.method === "shares" && !(t > 0)) return "Give at least one member a share.";
  return "";
}

// Positive = should receive, negative = owes.
function balances(g) {
  const bal = Object.fromEntries(g.members.map(m => [m.id, 0]));
  g.expenses.forEach(e => {
    bal[e.paidBy] += e.amount;
    for (const [id, v] of Object.entries(sharesFor(e))) bal[id] -= v;
  });
  g.settlements.forEach(s => { bal[s.from] += s.amount; bal[s.to] -= s.amount; });
  if (sum(Object.values(bal)) !== 0) throw new Error("Balances do not sum to zero");
  return bal;
}

// Greedy: largest debtor pays largest creditor. At most n-1 transfers.
function settle(bal) {
  const list = sign => Object.entries(bal).filter(([, v]) => v * sign > 0).map(([id, v]) => ({ id, amt: v * sign }));
  const debt = list(-1), cred = list(1), out = [];
  while (debt.length && cred.length) {
    debt.sort((a, b) => b.amt - a.amt); cred.sort((a, b) => b.amt - a.amt);
    const pay = Math.min(debt[0].amt, cred[0].amt);
    out.push({ from: debt[0].id, to: cred[0].id, amount: pay });
    debt[0].amt -= pay; cred[0].amt -= pay;
    if (!debt[0].amt) debt.shift();
    if (!cred[0].amt) cred.shift();
  }
  return out;
}

if (typeof module !== "undefined") module.exports = { sharesFor, splitError, balances, settle };
