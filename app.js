const KEY = "split:groups", CATS = ["food", "travel", "stay", "rent", "other"];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = p => (p < 0 ? "−" : "") + "₹" + (Math.abs(p) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });
const paise = v => Math.round(Number(v) * 100);
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => new Date().toLocaleDateString("en-CA");
const opts = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(t)}</option>`).join("");

let groups = [], gid = null, tab = "expenses", filter = {}, writable = true;
try { groups = JSON.parse(localStorage.getItem(KEY)) || []; groups.forEach(balances); }
catch { groups = []; writable = false; }

const group = () => groups.find(g => g.id === gid);
const nameOf = id => group().members.find(m => m.id === id)?.name ?? "?";
function save() {
  try { if (writable) localStorage.setItem(KEY, JSON.stringify(groups)); else throw 0; }
  catch { say("Not saved: browser storage is unavailable or damaged. Restore a backup."); }
}
function say(t) { $("msg").textContent = t; }
function commit() { say(""); save(); render(); }

function home() {
  return `<form id="newGroup" class="panel row">
    <input name="name" placeholder="New group, e.g. Hostel Sept" required maxlength="40" aria-label="Group name">
    <select name="cat" aria-label="Type">${opts(["trip", "hostel", "dinner", "other"].map(c => [c, c]))}</select><button>Create group</button></form>
  ${groups.map(g => {
    const spent = g.expenses.reduce((s, e) => s + e.amount, 0), me = g.members[0], b = me ? balances(g)[me.id] : 0;
    return `<button class="card" data-a="open" data-id="${esc(g.id)}"><b>${esc(g.name)}</b>
      <span>${esc(g.category)}, ${g.members.length} members, spent ${money(spent)}</span>
      <span>${me ? `${esc(me.name)} (you): <em class="${b < 0 ? "minus" : "plus"}">${money(b)}</em>` : "No members yet"}</span></button>`;
  }).join("") || "<p>No groups yet. Create one or load the demo.</p>"}
  <p class="row"><button data-a="demo">Load demo group</button><button data-a="backup">Download backup</button>
  <label class="file">Restore backup <input type="file" id="restore" accept=".json"></label></p>`;
}

function matches(x) {
  const f = filter, amt = x.amount / 100;
  const people = x.from ? [x.from, x.to] : [x.paidBy, ...x.split.among];
  return (!f.member || people.includes(f.member)) && (!f.cat || x.category === f.cat) &&
    (!f.from || x.date >= f.from) && (!f.to || x.date <= f.to) &&
    (!f.min || amt >= +f.min) && (!f.max || amt <= +f.max) &&
    (!f.q || (x.desc || x.note || "").toLowerCase().includes(f.q.toLowerCase()));
}

const expenseRow = e => `<li><details><summary><span>${esc(e.desc)}<small>${esc(e.date)}, ${esc(e.category)}, ${esc(nameOf(e.paidBy))} paid, ${e.split.method}</small></span><b>${money(e.amount)}</b></summary>
  <p>${Object.entries(sharesFor(e)).map(([id, v]) => `${esc(nameOf(id))}: ${money(v)}`).join("<br>")}</p>
  <button class="del" data-a="delExpense" data-id="${esc(e.id)}">Delete expense</button></details></li>`;
const settleRow = s => `<li><span>${esc(nameOf(s.from))} paid ${esc(nameOf(s.to))}<small>${esc(s.date)} ${esc(s.note)}</small></span><b>${money(s.amount)}</b>
  <button class="del" data-a="delSettle" data-id="${esc(s.id)}">Undo</button></li>`;

function expensesTab(g) {
  if (!g.members.length) return "<p>Add members first.</p>";
  const people = g.members.map(m => [m.id, m.name]);
  return `<form id="expense" class="panel"><h2>Add expense</h2>
    <input name="desc" placeholder="Description" required maxlength="60" aria-label="Description">
    <div class="row"><input name="amount" type="number" step="0.01" min="0.01" placeholder="Amount ₹" required aria-label="Amount">
    <input name="date" type="date" value="${today()}" required aria-label="Date"></div>
    <div class="row"><label>Paid by <select name="paidBy">${opts(people)}</select></label>
    <label>Category <select name="category">${opts(CATS.map(c => [c, c]))}</select></label>
    <label>Split <select name="method">${opts([["equal", "Equally"], ["exact", "Exact amounts"], ["percent", "Percentage"], ["shares", "Shares"]])}</select></label></div>
    ${g.members.map(m => `<div class="who"><label><input type="checkbox" value="${esc(m.id)}" checked> ${esc(m.name)}</label>
      <input type="number" min="0" step="0.01" data-v="${esc(m.id)}" aria-label="Value for ${esc(m.name)}" hidden><output></output></div>`).join("")}
    <p id="hint" aria-live="polite"></p><button>Add expense</button></form>
    <ul>${g.expenses.map(expenseRow).join("") || "<li>No expenses yet.</li>"}</ul>`;
}

function readExpense(f) {
  const method = f.method.value, among = [...f.querySelectorAll(".who :checked")].map(c => c.value);
  const vals = Object.fromEntries(among.map(id => {
    const v = f.querySelector(`[data-v="${id}"]`).value;
    return [id, method === "exact" ? paise(v) : Number(v)];
  }));
  return { id: uid("e"), desc: f.desc.value.trim(), amount: paise(f.amount.value), category: f.category.value,
    paidBy: f.paidBy.value, date: f.date.value, split: { method, among, ...(method !== "equal" && { [method]: vals }) } };
}

function preview() {
  const f = $("expense"); if (!f) return;
  const e = readExpense(f), err = splitError(e), sh = err ? {} : sharesFor(e);
  f.querySelectorAll(".who").forEach(row => {
    const box = row.querySelector("[type=checkbox]"), input = row.querySelector("[data-v]");
    input.hidden = e.split.method === "equal" || !box.checked;
    row.querySelector("output").textContent = box.value in sh ? money(sh[box.value]) : "";
  });
  $("hint").textContent = err;
}

function settleTab(g) {
  const bal = balances(g), plan = settle(bal);
  return `<h2>Balances</h2><ul>${g.members.map(m => {
    const items = g.expenses.filter(e => m.id in sharesFor(e));
    return `<li><details><summary><span>${esc(m.name)}</span><b class="${bal[m.id] < 0 ? "minus" : "plus"}">${bal[m.id] ? (bal[m.id] > 0 ? "gets " : "owes ") + money(Math.abs(bal[m.id])) : "settled"}</b></summary>
    <p>Paid ${money(g.expenses.filter(e => e.paidBy === m.id).reduce((s, e) => s + e.amount, 0))}<br>${items.map(e => `${esc(e.desc)}: share ${money(sharesFor(e)[m.id])}`).join("<br>")}</p></details></li>`;
  }).join("")}</ul><h2>Settle up</h2><ul>${plan.map((t, i) => `<li><span>${esc(nameOf(t.from))} pays ${esc(nameOf(t.to))}</span><b>${money(t.amount)}</b>
    <button data-a="paid" data-id="${i}">Mark as paid</button></li>`).join("") || "<li>Everyone is settled.</li>"}</ul>`;
}

function historyTab(g) {
  const ex = g.expenses.filter(matches), st = filter.cat ? [] : g.settlements.filter(matches);
  const inp = (k, type, label) => `<label>${label} <input data-f="${k}" type="${type}" value="${esc(filter[k])}"></label>`;
  return `<div class="panel row filters">${inp("q", "search", "Search")}
    <label>Member <select data-f="member">${opts([["", "All"], ...g.members.map(m => [m.id, m.name])], filter.member)}</select></label>
    <label>Category <select data-f="cat">${opts([["", "All"], ...CATS.map(c => [c, c])], filter.cat)}</select></label>
    ${inp("from", "date", "From")}${inp("to", "date", "To")}${inp("min", "number", "Min ₹")}${inp("max", "number", "Max ₹")}</div>
    <h2>Expenses</h2><ul>${ex.map(expenseRow).join("") || "<li>No matches.</li>"}</ul>
    <h2>Settlements</h2><ul>${st.map(settleRow).join("") || "<li>None.</li>"}</ul>
    <p class="row"><button data-a="print">Print summary</button><button data-a="csv">Export CSV</button></p>`;
}

function groupView(g) {
  return `<button data-a="home">All groups</button><h2 class="title">${esc(g.name)}</h2>
  <p>Total spent ${money(g.expenses.reduce((s, e) => s + e.amount, 0))}
  <button data-a="editGroup">Edit group</button> <button class="del" data-a="delGroup">Delete group</button></p>
  <ul class="chips">${g.members.map(m => `<li><button data-a="editMember" data-id="${esc(m.id)}" title="${esc(m.email)}">${esc(m.name)}</button><button class="del" data-a="delMember" data-id="${esc(m.id)}" aria-label="Remove ${esc(m.name)}">×</button></li>`).join("")}</ul>
  <form id="member" class="row"><input name="name" placeholder="Member name" required maxlength="30" aria-label="Member name">
  <input name="email" type="email" placeholder="Email (optional)" aria-label="Email"><button>Add member</button></form>
  <nav>${[["expenses", "Expenses"], ["settle", "Settle up"], ["history", "History"]].map(([k, t]) => `<button data-a="tab" data-id="${k}" aria-pressed="${tab === k}">${t}</button>`).join("")}</nav>
  ${{ expenses: expensesTab, settle: settleTab, history: historyTab }[tab](g)}`;
}

function summary(g) {
  const bal = balances(g);
  const list = a => `<ul>${a.map(x => `<li>${x}</li>`).join("")}</ul>`;
  return `<h1>${esc(g.name)}</h1><p>Members: ${g.members.map(m => esc(m.name)).join(", ")}</p>
  <h2>Expenses</h2>${list(g.expenses.map(e => `${esc(e.date)} ${esc(e.desc)}: ${money(e.amount)}, paid by ${esc(nameOf(e.paidBy))}`))}
  <h2>Payments made</h2>${list(g.settlements.map(s => `${esc(s.date)} ${esc(nameOf(s.from))} to ${esc(nameOf(s.to))}: ${money(s.amount)}`))}
  <h2>Balances</h2>${list(g.members.map(m => `${esc(m.name)}: ${money(bal[m.id])}`))}
  <h2>To settle</h2>${list(settle(bal).map(t => `${esc(nameOf(t.from))} pays ${esc(nameOf(t.to))} ${money(t.amount)}`))}`;
}

function render() {
  $("app").innerHTML = group() ? groupView(group()) : home();
  $("print").innerHTML = group() ? summary(group()) : "";
  preview();
}

function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
function csv() {
  const g = group(), cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [["type", "date", "description", "category", "from/payer", "to/shares", "amount"],
    ...g.expenses.filter(matches).map(e => ["expense", e.date, e.desc, e.category, nameOf(e.paidBy), Object.entries(sharesFor(e)).map(([id, v]) => `${nameOf(id)} ${v / 100}`).join("; "), e.amount / 100]),
    ...(filter.cat ? [] : g.settlements.filter(matches)).map(s => ["settlement", s.date, s.note, "", nameOf(s.from), nameOf(s.to), s.amount / 100])];
  download("split.csv", "\ufeff" + rows.map(r => r.map(cell).join(",")).join("\n"));
}

function demo() {
  const members = ["Arjun", "Priya", "Karthik", "Divya", "Rahul"].map((name, i) => ({ id: "m" + (i + 1), name, email: "" }));
  const all = members.map(m => m.id);
  const rows = [["Van", 600000], ["Homestay", 900000], ["Lunch", 185000], ["Boating", 75000], ["Tickets", 30000], ["Dinner", 224050], ["Snacks", 42000], ["Fuel", 260000], ["Breakfast", 68000], ["Cycle hire", 40000], ["Chocolates", 100000], ["Tolls", 21000]];
  const expenses = rows.map(([desc, amount], i) => ({ id: uid("e"), desc, amount, category: ["travel", "stay", "food", "other"][i % 4], paidBy: all[i % 5], date: `2026-09-${20 + (i >> 2)}`, split: { method: "equal", among: all } }));
  expenses[2].split = { method: "exact", among: ["m1", "m2", "m3"], exact: { m1: 80000, m2: 60000, m3: 45000 } };
  expenses[5].split = { method: "percent", among: ["m1", "m2", "m3"], percent: { m1: 50, m2: 25, m3: 25 } };
  expenses[7].split = { method: "shares", among: ["m3", "m4", "m5"], shares: { m3: 2, m4: 1, m5: 1 } };
  groups.push({ id: uid("G"), name: "Trip to Kodaikanal", category: "trip", createdAt: today(), members, expenses, settlements: [] });
}

const actions = {
  home: () => { gid = null; },
  open: id => { gid = id; tab = "expenses"; filter = {}; },
  tab: id => { tab = id; },
  demo,
  editGroup: () => { const g = group(), n = prompt("Group name", g.name)?.trim(); if (n) g.name = n; const c = prompt("Type", g.category)?.trim(); if (c) g.category = c; },
  delGroup: () => { if (confirm("Delete this group and all its records?")) { groups = groups.filter(g => g.id !== gid); gid = null; } },
  editMember: id => { const m = group().members.find(m => m.id === id), n = prompt("Name", m.name)?.trim(); if (n) m.name = n; const e = prompt("Email (optional)", m.email); if (e !== null) m.email = e.trim(); },
  delMember: id => {
    const g = group();
    if (g.expenses.some(e => e.paidBy === id || e.split.among.includes(id)) || g.settlements.some(s => s.from === id || s.to === id))
      return "This member has records. Delete those first.";
    g.members = g.members.filter(m => m.id !== id);
  },
  delExpense: id => { if (confirm("Delete this expense?")) group().expenses = group().expenses.filter(e => e.id !== id); },
  delSettle: id => { group().settlements = group().settlements.filter(s => s.id !== id); },
  paid: i => { const t = settle(balances(group()))[i], note = prompt("Note, e.g. UPI", "UPI"); if (note !== null) group().settlements.push({ id: uid("s"), ...t, date: today(), note }); }
};

document.addEventListener("click", ev => {
  const b = ev.target.closest("[data-a]"); if (!b) return;
  const { a, id } = b.dataset;
  if (a === "print") return window.print();
  if (a === "csv") return csv();
  if (a === "backup") return download("split-backup.json", JSON.stringify(groups));
  const err = actions[a](id);
  if (err) return say(err);
  commit();
});
document.addEventListener("submit", ev => {
  ev.preventDefault();
  const f = ev.target;
  if (f.id === "newGroup") {
    const name = f.elements.name.value.trim(); if (!name) return;
    gid = uid("G");
    groups.push({ id: gid, name, category: f.cat.value, createdAt: today(), members: [], expenses: [], settlements: [] });
  } else if (f.id === "member") {
    const name = f.elements.name.value.trim(), g = group();
    if (!name || g.members.some(m => m.name.toLowerCase() === name.toLowerCase())) return say("Enter a name not already in the group.");
    g.members.push({ id: uid("m"), name, email: f.email.value.trim() });
  } else {
    const e = readExpense(f), err = !e.desc ? "Enter a description." : splitError(e);
    if (err) return say(err);
    group().expenses.push(e);
  }
  commit();
});
document.addEventListener("input", ev => { if (ev.target.closest("#expense")) preview(); });
document.addEventListener("change", async ev => {
  const t = ev.target;
  if (t.dataset.f) { filter[t.dataset.f] = t.value; render(); }
  if (t.id === "restore" && t.files[0]) {
    try {
      const data = JSON.parse(await t.files[0].text());
      data.forEach(g => { balances(g); if (typeof g.name !== "string" || g.expenses.some(e => splitError(e))) throw 0; });
      if (!confirm("Replace all current groups with this backup?")) return;
      groups = data; writable = true; commit();
    } catch { say("That file is not a valid backup. Nothing was changed."); }
  }
});
render();
if (!writable) say("Saved data could not be read. It has been left untouched.");
