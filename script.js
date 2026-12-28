const KEY = "billSplitter";
const $ = (id) => document.getElementById(id);
// Money is stored in paise (whole numbers) to avoid decimal errors.
const money = (p) => "₹" + (p / 100).toFixed(2);

let state = { people: [], bills: [] };
try {
  state = JSON.parse(localStorage.getItem(KEY)) || state;
} catch (e) { /* start empty */ }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function removeButton(label, onClick) {
  const b = el("button", "✕", "plain");
  b.type = "button";
  b.setAttribute("aria-label", "Remove " + label);
  b.onclick = onClick;
  return b;
}

function getBalances() {
  const bal = Object.fromEntries(state.people.map((p) => [p, 0]));
  state.bills.forEach((bill) => {
    bal[bill.paidBy] += bill.total;
    const share = Math.floor(bill.total / bill.among.length);
    let extra = bill.total - share * bill.among.length; // leftover paise
    bill.among.forEach((p) => {
      bal[p] -= share + (extra > 0 ? 1 : 0);
      extra--;
    });
  });
  return bal;
}

// Match the biggest debtor with the biggest creditor until all are settled.
function getSettlements(bal) {
  const owes = [], gets = [];
  for (const [name, v] of Object.entries(bal)) {
    if (v < 0) owes.push({ name, v: -v });
    if (v > 0) gets.push({ name, v });
  }
  const result = [];
  while (owes.length && gets.length) {
    owes.sort((a, b) => b.v - a.v);
    gets.sort((a, b) => b.v - a.v);
    const pay = Math.min(owes[0].v, gets[0].v);
    result.push({ from: owes[0].name, to: gets[0].name, amount: pay });
    owes[0].v -= pay;
    gets[0].v -= pay;
    if (!owes[0].v) owes.shift();
    if (!gets[0].v) gets.shift();
  }
  return result;
}

function fill(id, items, emptyText) {
  $(id).replaceChildren(...(items.length ? items : [el("li", emptyText)]));
}

function render() {
  fill("people", state.people.map((name) => {
    const li = el("li", name);
    li.append(removeButton(name, () => removePerson(name)));
    return li;
  }), "No friends added yet");

  $("paidBy").replaceChildren(...state.people.map((p) => new Option(p, p)));
  $("shareWith").replaceChildren(...state.people.map((p) => {
    const label = el("label");
    const box = el("input");
    box.type = "checkbox";
    box.value = p;
    box.checked = true;
    label.append(box, " " + p);
    return label;
  }));

  fill("bills", state.bills.map((bill, i) => {
    const li = el("li");
    const info = el("div", bill.title);
    info.append(el("small", `${bill.paidBy} paid, split between ${bill.among.join(", ")}` + (bill.tip ? ` (includes ${money(bill.tip)} tip/tax)` : "")));
    const right = el("span", money(bill.total));
    right.append(removeButton(bill.title, () => {
      state.bills.splice(i, 1);
      update();
    }));
    li.append(info, right);
    return li;
  }), "No bills yet. Add one above.");

  $("total").textContent = money(state.bills.reduce((s, b) => s + b.total, 0));

  const bal = getBalances();
  fill("balances", Object.entries(bal).map(([name, v]) => {
    const li = el("li", name);
    const text = v > 0 ? "gets " + money(v) : v < 0 ? "owes " + money(-v) : "settled";
    li.append(el("span", text, v > 0 ? "plus" : v < 0 ? "minus" : ""));
    return li;
  }), "Add friends to see balances");

  fill("settlements", getSettlements(bal).map((s) => {
    const li = el("li", `${s.from} pays ${s.to}`);
    li.append(el("strong", money(s.amount)));
    return li;
  }), "Nothing to settle");
}

function update() {
  $("message").textContent = "";
  save();
  render();
}

function removePerson(name) {
  if (state.bills.some((b) => b.paidBy === name || b.among.includes(name))) {
    $("message").textContent = `${name} is part of a bill. Remove that bill first.`;
    return;
  }
  state.people = state.people.filter((p) => p !== name);
  update();
}

$("personForm").onsubmit = (e) => {
  e.preventDefault();
  const name = $("personName").value.trim();
  if (!name) return;
  if (state.people.some((p) => p.toLowerCase() === name.toLowerCase())) {
    $("message").textContent = `${name} is already added.`;
    return;
  }
  state.people.push(name);
  e.target.reset();
  update();
};

$("billForm").onsubmit = (e) => {
  e.preventDefault();
  const among = [...document.querySelectorAll("#shareWith input:checked")].map((c) => c.value);
  const amount = Number($("amount").value);
  const tip = Number($("tip").value) || 0;
  const title = $("title").value.trim();
  if (state.people.length < 2) return ($("message").textContent = "Add at least two friends first.");
  if (!among.length) return ($("message").textContent = "Choose who shares this bill.");
  if (!title || !(amount > 0) || tip < 0) return ($("message").textContent = "Enter a bill name and a valid amount.");
  state.bills.push({ title, total: Math.round(amount * 100) + Math.round(tip * 100), tip: Math.round(tip * 100), paidBy: $("paidBy").value, among });
  e.target.reset();
  update();
};

$("reset").onclick = () => {
  // A second click confirms
  if ($("reset").dataset.sure) {
    state = { people: [], bills: [] };
    delete $("reset").dataset.sure;
    $("reset").textContent = "Clear everything";
    update();
  } else {
    $("reset").dataset.sure = "1";
    $("reset").textContent = "Click again to clear everything";
  }
};

render();
