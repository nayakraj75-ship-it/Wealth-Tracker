/* ================= STATE ================= */
const LS_KEY = "wealth-tracker-final-v1";

const defaultState = {
  budgets: [],                  // {id, category, source, amount}
  expenses: [],                 // {id, desc, category, source, amount, date, done}
  salary: { inflows: [] },      // {id, date, amount}
  cash:   { inflows: [] },      // {id, date, amount}
  transfers: {
    salaryToBank: [],           // {id, bank, amount, date}
    salaryToInv: [],            // {id, platform, amount, date}
    cashToBank: [],             // {id, bank, amount, date}
    cashToInv: []               // {id, platform, amount, date}
  },
  // Keep initial banks/invest so UI has options; these are still dynamic (you can add more)
  banks: {
    icici: { manual: 0 },
    sbi:   { manual: 0 },
    idfc:  { manual: 0 }
  },
  invest: {
    upstox:  { manual: 0 },
    indmoney:{ manual: 0 },
    mutual:  { manual: 0 }
  }
};

let state = load();
function load(){
  try{
    const raw = localStorage.getItem(LS_KEY);
    if(!raw) return structuredClone(defaultState);
    const parsed = JSON.parse(raw);
    return deepMerge(structuredClone(defaultState), parsed);
  }catch{ return structuredClone(defaultState); }
}
function save(){ localStorage.setItem(LS_KEY, JSON.stringify(state)); }
function deepMerge(a,b){ for(const k in b){ a[k] = (b[k] && typeof b[k]==="object" && !Array.isArray(b[k])) ? deepMerge(a[k]??{}, b[k]) : b[k]; } return a; }
const uid = () => Math.random().toString(36).slice(2,10);

/* ================= HELPERS ================= */
const sum = arr => arr.reduce((a,b)=>a+Number(b||0),0);
const fmt = n => "₹" + (Number(n||0)).toLocaleString(undefined,{maximumFractionDigits:2});
const today = () => new Date().toISOString().slice(0,10);
const $ = id => document.getElementById(id);

function isThisMonth(dateStr){
  if(!dateStr) return false;
  const d = new Date(dateStr); const now = new Date();
  return d.getMonth()===now.getMonth() && d.getFullYear()===now.getFullYear();
}

/* Balances & breakups */
const salaryInflows = () => sum(state.salary.inflows.map(x=>x.amount));
const cashInflows   = () => sum(state.cash.inflows.map(x=>x.amount));
const spentFrom = src => sum(state.expenses.filter(e=>e.done && e.source===src).map(e=>e.amount));
const pendingFrom = src => sum(state.expenses.filter(e=>!e.done && e.source===src).map(e=>e.amount));

function transfersOut(src){
  if(src==="salary"){
    return sum(state.transfers.salaryToBank.map(t=>t.amount)) + sum(state.transfers.salaryToInv.map(t=>t.amount));
  } else {
    return sum(state.transfers.cashToBank.map(t=>t.amount)) + sum(state.transfers.cashToInv.map(t=>t.amount));
  }
}

function salaryBalance(){ return salaryInflows() - spentFrom("salary") - transfersOut("salary"); }
function cashBalance(){   return cashInflows()   - spentFrom("cash")   - transfersOut("cash"); }

function bankTotals(){
  const fromSalary = {};
  const fromCash   = {};
  state.transfers.salaryToBank.forEach(t=>fromSalary[t.bank] = (fromSalary[t.bank]||0) + t.amount);
  state.transfers.cashToBank.forEach(t=>fromCash[t.bank] = (fromCash[t.bank]||0) + t.amount);
  const totals = {};
  Object.keys(state.banks).forEach(k=>{
    const manual = (state.banks[k] && state.banks[k].manual) || 0;
    totals[k] = manual + (fromSalary[k]||0) + (fromCash[k]||0);
  });
  return { totals, parts: {fromSalary, fromCash} };
}
function investTotals(){
  const fromSalary = {};
  const fromCash   = {};
  state.transfers.salaryToInv.forEach(t=>fromSalary[t.platform] = (fromSalary[t.platform]||0) + t.amount);
  state.transfers.cashToInv.forEach(t=>fromCash[t.platform] = (fromCash[t.platform]||0) + t.amount);
  const totals = {};
  Object.keys(state.invest).forEach(k=>{
    const manual = (state.invest[k] && state.invest[k].manual) || 0;
    totals[k] = manual + (fromSalary[k]||0) + (fromCash[k]||0);
  });
  return { totals, parts: {fromSalary, fromCash} };
}
function usedFor(category, source){
  return sum(state.expenses.filter(e=>e.done && e.category.toLowerCase()===category.toLowerCase() && e.source===source).map(e=>e.amount));
}

/* ================= RENDER ALL ================= */
function renderAll(){
  renderChips();
  renderDashboard();
  renderBudget();
  renderSalary();
  renderCash();
  renderBank();
  renderInvest();
  renderTransferOptions();
  save();
}
function renderChips(){
  $("chip-salary").textContent = `Salary: ${fmt(salaryBalance())}`;
  $("chip-cash").textContent   = `Cash: ${fmt(cashBalance())}`;
  const b = bankTotals();
  $("chip-bank").textContent   = `Bank: ${fmt(sum(Object.values(b.totals||{})))}`;
  const i = investTotals();
  $("chip-invest").textContent = `Investment: ${fmt(sum(Object.values(i.totals||{})))}`;
}

/* DASHBOARD */
function renderDashboard(){
  $("db-salary").textContent = fmt(salaryBalance());
  $("db-cash").textContent   = fmt(cashBalance());
  const b = bankTotals();
  $("db-bank").textContent   = fmt(sum(Object.values(b.totals||{})));
  const iv = investTotals();
  $("db-invest").textContent = fmt(sum(Object.values(iv.totals||{})));

  // Budget summary by category
  const wrap = $("db-budget-summary"); wrap.innerHTML = "";
  if(state.budgets.length===0){
    wrap.innerHTML = `<p class="muted">No budgets yet.</p>`;
  } else {
    state.budgets.forEach(bu=>{
      const used = usedFor(bu.category, bu.source);
      const left = Math.max(0, bu.amount - used);
      const pct = Math.min(100, Math.round(100*used/(bu.amount||1)));
      const div = document.createElement("div");
      div.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong>${bu.category}</strong>
          <span class="badge ${bu.source}">${bu.source.toUpperCase()}</span>
        </div>
        <small>${fmt(used)} used / ${fmt(bu.amount)} • Left ${fmt(left)}</small>
        <div class="progress"><div style="width:${pct}%"></div></div>
      `;
      wrap.appendChild(div);
    });
  }

  // Month transfers
  const list = [];
  state.transfers.salaryToBank.filter(t=>isThisMonth(t.date)).forEach(t=>list.push(`Salary → ${t.bank.toUpperCase()}: ${fmt(t.amount)}`));
  state.transfers.cashToBank.filter(t=>isThisMonth(t.date)).forEach(t=>list.push(`Cash → ${t.bank.toUpperCase()}: ${fmt(t.amount)}`));
  state.transfers.salaryToInv.filter(t=>isThisMonth(t.date)).forEach(t=>list.push(`Salary → ${t.platform}: ${fmt(t.amount)}`));
  state.transfers.cashToInv.filter(t=>isThisMonth(t.date)).forEach(t=>list.push(`Cash → ${t.platform}: ${fmt(t.amount)}`));
  $("db-month-transfers").innerHTML = list.length ? list.map(x=>`<li>${x}</li>`).join("") : `<li class="muted">No transfers this month.</li>`;

  // Recent done
  const last5 = state.expenses.filter(e=>e.done).slice(-5).reverse();
  $("db-recent-expenses").innerHTML = last5.length
    ? last5.map(e=>`<li>${e.desc} • ${e.category} • ${fmt(e.amount)} <span class="badge ${e.source}">${e.source.toUpperCase()}</span> <small class="muted">${e.date||""}</small></li>`).join("")
    : `<li class="muted">No completed expenses yet.</li>`;
}

/* BUDGET */
function renderBudget(){
  // datalist categories
  const dl = $("budget-cats"); dl.innerHTML="";
  state.budgets.forEach(bu=>{ const op=document.createElement("option"); op.value=bu.category; dl.appendChild(op); });

  // allocations table
  const tb = $("tbl-budgets").querySelector("tbody"); tb.innerHTML="";
  state.budgets.forEach(bu=>{
    const used = usedFor(bu.category, bu.source);
    const left = Math.max(0, bu.amount - used);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${bu.category}</td>
      <td>${fmt(bu.amount)}</td>
      <td><span class="badge ${bu.source}">${bu.source.toUpperCase()}</span></td>
      <td>${fmt(used)}</td>
      <td>${fmt(left)}</td>
      <td><button class="secondary" data-act="del-budget" data-id="${bu.id}">Delete</button></td>
    `;
    tb.appendChild(tr);
  });

  // unified expenses list (with Done + Delete)
  const te = $("tbl-expenses").querySelector("tbody"); te.innerHTML="";
  state.expenses.forEach(e=>{
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${e.done ? "✓" : `<button title="Mark Done" data-act="done-exp" data-id="${e.id}">Done</button>`}</td>
      <td>${e.desc}</td>
      <td>${e.category}</td>
      <td>${fmt(e.amount)}</td>
      <td><span class="badge ${e.source}">${e.source.toUpperCase()}</span></td>
      <td>${e.date||""}</td>
      <td><button class="danger" data-act="del-exp" data-id="${e.id}">Delete</button></td>
    `;
    te.appendChild(tr);
  });

  // done list
  const tdone = $("tbl-expenses-done").querySelector("tbody"); tdone.innerHTML="";
  state.expenses.filter(e=>e.done).slice().reverse().forEach(e=>{
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${e.desc}</td><td>${e.category}</td><td>${fmt(e.amount)}</td><td><span class="badge ${e.source}">${e.source.toUpperCase()}</span></td><td>${e.date||""}</td>`;
    tdone.appendChild(tr);
  });

  // summary of done and pending
  const totalAlloc = sum(state.budgets.map(b=>b.amount));
  const totalDone  = sum(state.expenses.filter(e=>e.done).map(e=>e.amount));
  const totalPend  = sum(state.expenses.filter(e=>!e.done).map(e=>e.amount));
  $("budget-summary").innerHTML =
    `<strong>Summary:</strong> Done = ${fmt(totalDone)} | Pending = ${fmt(totalPend)} | ` +
    `Balance to Spend (vs Allocations) = ${fmt(totalAlloc - totalDone)}`;
}

/* SALARY */
function renderSalary(){
  $("salary-total").textContent = fmt(salaryBalance());
  // breakdown summary
  const inflow = salaryInflows();
  const spent  = spentFrom("salary");
  const pend   = pendingFrom("salary");
  const transB = sum(state.transfers.salaryToBank.map(t=>t.amount));
  const transI = sum(state.transfers.salaryToInv.map(t=>t.amount));
  $("salary-balance-breakdown").innerHTML =
    `Inflows: ${fmt(inflow)} | Expenses Done: ${fmt(spent)} | Expenses Pending: ${fmt(pend)} | `
    + `Transfers → Bank: ${fmt(transB)} | Transfers → Investment: ${fmt(transI)} | `
    + `<strong>Balance: ${fmt(inflow - spent - transB - transI)}</strong>`;

  // inflows table
  const tb = $("tbl-salary-inflows").querySelector("tbody"); tb.innerHTML="";
  state.salary.inflows.slice().reverse().forEach(s=>{
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${s.date}</td><td>${fmt(s.amount)}</td><td><button class="danger" data-act="del-salary" data-id="${s.id}">Delete</button></td>`;
    tb.appendChild(tr);
  });

  // budgets & done-exp from salary
  const wrap = $("salary-budgets"); wrap.innerHTML = "";
  const sb = state.budgets.filter(b=>b.source==="salary");
  if(sb.length===0){ wrap.innerHTML = `<p class="muted">No salary-based budgets.</p>`; }
  else{
    sb.forEach(bu=>{
      const used = usedFor(bu.category,"salary");
      const div = document.createElement("div");
      div.style.display="flex"; div.style.justifyContent="space-between";
      div.innerHTML = `<span>${bu.category}</span><strong>${fmt(used)} / ${fmt(bu.amount)}</strong>`;
      wrap.appendChild(div);
    });
  }
  // list salary-done expenses
  const ul = $("salary-done-exp"); ul.innerHTML = "";
  const dones = state.expenses.filter(e=>e.done && e.source==="salary").slice().reverse();
  if(!dones.length) ul.innerHTML = `<li class="muted">No done salary expenses.</li>`;
  else ul.innerHTML = dones.map(e=>`<li>${e.date||""} • ${e.desc} • ${e.category} • ${fmt(e.amount)}</li>`).join("");

  // transfers log
  const log = $("salary-transfer-log"); log.innerHTML = "";
  const logs = [...state.transfers.salaryToBank, ...state.transfers.salaryToInv]
    .sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,8);
  if(logs.length===0) log.innerHTML = `<li class="muted">No transfers yet.</li>`;
  else logs.forEach(t=>{
    const li = document.createElement("li");
    li.textContent = `${t.date} • ${fmt(t.amount)} → ${t.bank?.toUpperCase() || t.platform}`;
    log.appendChild(li);
  });
}

/* CASH */
function renderCash(){
  $("cash-total").textContent = fmt(cashBalance());
  // breakdown summary
  const inflow = cashInflows();
  const spent  = spentFrom("cash");
  const pend   = pendingFrom("cash");
  const transB = sum(state.transfers.cashToBank.map(t=>t.amount));
  const transI = sum(state.transfers.cashToInv.map(t=>t.amount));
  $("cash-balance-breakdown").innerHTML =
    `Inflows: ${fmt(inflow)} | Expenses Done: ${fmt(spent)} | Expenses Pending: ${fmt(pend)} | `
    + `Transfers → Bank: ${fmt(transB)} | Transfers → Investment: ${fmt(transI)} | `
    + `<strong>Balance: ${fmt(inflow - spent - transB - transI)}</strong>`;

  // inflows table
  const tb = $("tbl-cash-inflows").querySelector("tbody"); tb.innerHTML="";
  state.cash.inflows.slice().reverse().forEach(c=>{
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${c.date}</td><td>${fmt(c.amount)}</td><td><button class="danger" data-act="del-cash" data-id="${c.id}">Delete</button></td>`;
    tb.appendChild(tr);
  });

  // cash budgets & done-exp
  const wrap = $("cash-budgets"); wrap.innerHTML = "";
  const cb = state.budgets.filter(b=>b.source==="cash");
  if(cb.length===0){ wrap.innerHTML = `<p class="muted">No cash-based budgets.</p>`; }
  else{
    cb.forEach(bu=>{
      const used = usedFor(bu.category,"cash");
      const div = document.createElement("div");
      div.style.display="flex"; div.style.justifyContent="space-between";
      div.innerHTML = `<span>${bu.category}</span><strong>${fmt(used)} / ${fmt(bu.amount)}</strong>`;
      wrap.appendChild(div);
    });
  }

  const ul = $("cash-done-exp"); ul.innerHTML = "";
  const dones = state.expenses.filter(e=>e.done && e.source==="cash").slice().reverse();
  if(!dones.length) ul.innerHTML = `<li class="muted">No done cash expenses.</li>`;
  else ul.innerHTML = dones.map(e=>`<li>${e.date||""} • ${e.desc} • ${e.category} • ${fmt(e.amount)}</li>`).join("");

  // transfers log
  const log = $("cash-transfer-log"); log.innerHTML = "";
  const logs = [...state.transfers.cashToBank, ...state.transfers.cashToInv]
    .sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,8);
  if(logs.length===0) log.innerHTML = `<li class="muted">No transfers yet.</li>`;
  else logs.forEach(t=>{
    const li = document.createElement("li");
    li.textContent = `${t.date} • ${fmt(t.amount)} → ${t.bank?.toUpperCase() || t.platform}`;
    log.appendChild(li);
  });
}

/* BANK & INVESTMENT */
function renderBank(){
  const month = [];
  state.transfers.salaryToBank.filter(t=>isThisMonth(t.date)).forEach(t=>month.push(`Salary → ${t.bank.toUpperCase()}: ${fmt(t.amount)}`));
  state.transfers.cashToBank.filter(t=>isThisMonth(t.date)).forEach(t=>month.push(`Cash → ${t.bank.toUpperCase()}: ${fmt(t.amount)}`));
  $("bank-month").innerHTML = month.length ? month.map(x=>`<li>${x}</li>`).join("") : `<li class="muted">No credits this month.</li>`;

  const tb = $("tbl-banks").querySelector("tbody"); tb.innerHTML = "";
  const parts = bankTotals().parts;
  Object.entries(state.banks).forEach(([k,obj])=>{
    const label = k.toUpperCase();
    const manual = (obj && obj.manual) || 0;
    const fromSalary = parts.fromSalary[k] || 0;
    const fromCash   = parts.fromCash[k] || 0;
    const total = manual + fromSalary + fromCash;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${label}</td>
      <td>${fmt(manual)}</td>
      <td>${fmt(fromSalary)}</td>
      <td>${fmt(fromCash)}</td>
      <td><strong>${fmt(total)}</strong></td>
      <td>
        <form data-act="bank-manual" data-bank="${k}" class="inline-form">
          <input type="number" step="0.01" placeholder="±₹" required>
          <button class="secondary" type="submit">Add</button>
        </form>
      </td>
    `;
    tb.appendChild(tr);
  });
}
function renderInvest(){
  const tb = $("tbl-invest").querySelector("tbody"); tb.innerHTML = "";
  const iv = investTotals();
  Object.entries(state.invest).forEach(([k,obj])=>{
    const label = k.toUpperCase();
    const manual = (obj && obj.manual) || 0;
    const fromSalary = iv.parts.fromSalary[k] || 0;
    const fromCash   = iv.parts.fromCash[k] || 0;
    const total = manual + fromSalary + fromCash;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${label}</td>
      <td>${fmt(manual)}</td>
      <td>${fmt(fromSalary)}</td>
      <td>${fmt(fromCash)}</td>
      <td><strong>${fmt(total)}</strong></td>
      <td>
        <form data-act="invest-manual" data-platform="${k}" class="inline-form">
          <input type="number" step="0.01" placeholder="±₹" required>
          <button class="secondary" type="submit">Add</button>
        </form>
      </td>
    `;
    tb.appendChild(tr);
  });
}

/* Populate transfer <select>s */
function renderTransferOptions(){
  const bankSelects = document.querySelectorAll('select[name="bank"]');
  const platSelects = document.querySelectorAll('select[name="platform"]');

  const bankOptions = Object.keys(state.banks).length
    ? Object.keys(state.banks).map(k=>`<option value="${k}">${k.toUpperCase()}</option>`).join("")
    : `<option value="">(no banks)</option>`;
  const platOptions = Object.keys(state.invest).length
    ? Object.keys(state.invest).map(k=>`<option value="${k}">${k.toUpperCase()}</option>`).join("")
    : `<option value="">(no platforms)</option>`;

  bankSelects.forEach(s=> s.innerHTML = bankOptions);
  platSelects.forEach(s=> s.innerHTML = platOptions);
}

/* ================= EVENTS ================= */
document.querySelectorAll(".tab-btn").forEach(b=>{
  b.addEventListener("click", ()=>{
    document.querySelectorAll(".tab-btn").forEach(x=>x.classList.remove("active"));
    b.classList.add("active");
    const tab = b.dataset.tab;
    document.querySelectorAll(".tab-panel").forEach(p=>p.classList.remove("active"));
    document.getElementById(tab).classList.add("active");
  });
});

/* BUDGET */
$("form-budget").addEventListener("submit", e=>{
  e.preventDefault();
  const f = new FormData(e.target);
  const category = f.get("category").trim();
  const amount = Number(f.get("amount"));
  const source = f.get("source");
  if(!category || !(amount>0)) return;
  const existing = state.budgets.find(b=>b.category.toLowerCase()===category.toLowerCase() && b.source===source);
  if(existing){ existing.amount += amount; }
  else { state.budgets.push({id:uid(), category, source, amount}); }
  e.target.reset(); renderAll();
});
$("tbl-budgets").addEventListener("click", e=>{
  const btn = e.target.closest('button[data-act="del-budget"]');
  if(!btn) return;
  state.budgets = state.budgets.filter(b=>b.id!==btn.dataset.id);
  renderAll();
});
$("form-expense").addEventListener("submit", e=>{
  e.preventDefault();
  const f = new FormData(e.target);
  const desc = f.get("desc").trim();
  const category = f.get("category").trim();
  const amount = Number(f.get("amount"));
  const source = f.get("source");
  if(!desc || !category || !(amount>0)) return;
  const hasAlloc = state.budgets.find(b=>b.category.toLowerCase()===category.toLowerCase() && b.source===source);
  if(!hasAlloc){ alert("No matching budget allocation for this Category+Source. Add it first."); return; }
  state.expenses.push({id:uid(), desc, category, source, amount, date: today(), done:false});
  e.target.reset(); renderAll();
});
$("tbl-expenses").addEventListener("click", e=>{
  const doneBtn = e.target.closest('button[data-act="done-exp"]');
  const delBtn  = e.target.closest('button[data-act="del-exp"]');
  if(doneBtn){
    const ex = state.expenses.find(x=>x.id===doneBtn.dataset.id);
    if(ex) ex.done = true;
    renderAll();
  }
  if(delBtn){
    state.expenses = state.expenses.filter(x=>x.id!==delBtn.dataset.id);
    renderAll();
  }
});

/* SALARY */
$("form-salary-inflow").addEventListener("submit", e=>{
  e.preventDefault();
  const f = new FormData(e.target);
  const date = f.get("date") || today();
  const amount = Number(f.get("amount"));
  if(!(amount>0)) return;
  state.salary.inflows.push({id:uid(), date, amount});
  e.target.reset(); renderAll();
});
$("tbl-salary-inflows").addEventListener("click", e=>{
  const btn = e.target.closest('button[data-act="del-salary"]');
  if(!btn) return;
  state.salary.inflows = state.salary.inflows.filter(s=>s.id!==btn.dataset.id);
  renderAll();
});
$("form-salary-to-bank").addEventListener("submit", e=>{
  e.preventDefault();
  const f = new FormData(e.target);
  const bank = f.get("bank");
  const amount = Number(f.get("amount"));
  if(!(amount>0)) return;
  if(salaryBalance() < amount){ alert("Insufficient salary balance."); return; }
  state.transfers.salaryToBank.push({id:uid(), bank, amount, date: today()});
  e.target.reset(); renderAll();
});
$("form-salary-to-invest").addEventListener("submit", e=>{
  e.preventDefault();
  const f = new FormData(e.target);
  const platform = f.get("platform");
  const amount = Number(f.get("amount"));
  if(!(amount>0)) return;
  if(salaryBalance() < amount){ alert("Insufficient salary balance."); return; }
  state.transfers.salaryToInv.push({id:uid(), platform, amount, date: today()});
  e.target.reset(); renderAll();
});

/* CASH */
$("form-cash-inflow").addEventListener("submit", e=>{
  e.preventDefault();
  const f = new FormData(e.target);
  const date = f.get("date") || today();
  const amount = Number(f.get("amount"));
  if(!(amount>0)) return;
  state.cash.inflows.push({id:uid(), date, amount});
  e.target.reset(); renderAll();
});
$("tbl-cash-inflows").addEventListener("click", e=>{
  const btn = e.target.closest('button[data-act="del-cash"]');
  if(!btn) return;
  state.cash.inflows = state.cash.inflows.filter(c=>c.id!==btn.dataset.id);
  renderAll();
});
$("form-cash-to-bank").addEventListener("submit", e=>{
  e.preventDefault();
  const f = new FormData(e.target);
  const bank = f.get("bank");
  const amount = Number(f.get("amount"));
  if(!(amount>0)) return;
  if(cashBalance() < amount){ alert("Insufficient cash balance."); return; }
  state.transfers.cashToBank.push({id:uid(), bank, amount, date: today()});
  e.target.reset(); renderAll();
});
$("form-cash-to-invest").addEventListener("submit", e=>{
  e.preventDefault();
  const f = new FormData(e.target);
  const platform = f.get("platform");
  const amount = Number(f.get("amount"));
  if(!(amount>0)) return;
  if(cashBalance() < amount){ alert("Insufficient cash balance."); return; }
  state.transfers.cashToInv.push({id:uid(), platform, amount, date: today()});
  e.target.reset(); renderAll();
});

/* Manual bank/invest adjustments */
document.addEventListener("submit", e=>{
  const bankForm = e.target.closest('form[data-act="bank-manual"]');
  const invForm  = e.target.closest('form[data-act="invest-manual"]');
  if(bankForm){
    e.preventDefault();
    const bank = bankForm.dataset.bank;
    const amt = Number(bankForm.querySelector('input[type="number"]').value);
    if(!Number.isFinite(amt)) return;
    state.banks[bank].manual += amt;
    bankForm.reset(); renderAll();
  }
  if(invForm){
    e.preventDefault();
    const p = invForm.dataset.platform;
    const amt = Number(invForm.querySelector('input[type="number"]').value);
    if(!Number.isFinite(amt)) return;
    state.invest[p].manual += amt;
    invForm.reset(); renderAll();
  }
});

/* Add Bank / Invest forms (dynamic) */
const addBankForm = $("form-add-bank");
if(addBankForm){
  addBankForm.addEventListener("submit", e=>{
    e.preventDefault();
    const name = $("newBankName").value.trim();
    if(!name) return;
    const key = name.trim().toLowerCase().replace(/\s+/g,'_');
    if(!state.banks[key]) state.banks[key] = { manual: 0 };
    $("newBankName").value = "";
    renderAll();
  });
}
const addInvForm = $("form-add-invest");
if(addInvForm){
  addInvForm.addEventListener("submit", e=>{
    e.preventDefault();
    const name = $("newInvestName").value.trim();
    if(!name) return;
    const key = name.trim().toLowerCase().replace(/\s+/g,'_');
    if(!state.invest[key]) state.invest[key] = { manual: 0 };
    $("newInvestName").value = "";
    renderAll();
  });
}

/* Export / Import */
$("btn-export").addEventListener("click", ()=>{
  const blob = new Blob([JSON.stringify(state)],{type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "wealth-tracker.json"; a.click();
  URL.revokeObjectURL(url);
});
$("importFile").addEventListener("change", e=>{
  const file = e.target.files[0]; if(!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try{
      const parsed = JSON.parse(ev.target.result);
      // Replace current state with imported state merged with defaults
      state = deepMerge(structuredClone(defaultState), parsed);
      save(); renderAll();
    }catch{
      alert("Invalid JSON file.");
    }
  };
  reader.readAsText(file);
});

/* RESET */
$("btn-reset").addEventListener("click", ()=>{
  if(confirm("This will clear all data. Continue?")){
    state = structuredClone(defaultState);
    save(); renderAll();
  }
});

/* INIT */
renderAll();