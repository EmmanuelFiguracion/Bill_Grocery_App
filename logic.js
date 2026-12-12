// The app's logic, kept exactly as in the approved prototype (B · Working prototype),
// with real dates instead of the prototype's fixed Dec 11, 2026 and no sample history.
class Component extends DCLogic {
  renderVals() {
    const s = this.state || {};
    const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    // the real date on this phone
    const NOW = new Date(), CY = NOW.getFullYear(), CM = NOW.getMonth(), CD = NOW.getDate();
    const mOff = s.mOff || 0;                       // 0 = the current month
    const mAbs = CY * 12 + CM + mOff;
    const mYear = Math.floor(mAbs / 12), mIdx = mAbs % 12;
    const mKey = mYear + '-' + (mIdx + 1);
    const mShort = MONTHS[mIdx].slice(0, 3);
    const today = mOff === 0 ? CD : (mOff > 0 ? 1 : 32);   // a later month starts fresh; an earlier one is over
    const set = (patch) => this.setState(patch);
    const tab = s.tab || 'home';
    const peso = (n) => '₱' + n.toLocaleString('en-US');

    // ---- bills ----
    const TAGCOLOR = { Utilities: '#1d4ed8', Insurance: '#7c3aed', Loan: '#b45309', Subscription: '#0e7490', School: '#be185d', Other: '#4b5563', Food: '#047857' };
    const baseBills = [
      { id: 'elec', tag: 'Utilities', tagColor: '#1d4ed8', name: 'Electricity', amt: 3450, day: 5 },
      { id: 'net', tag: 'Utilities', tagColor: '#1d4ed8', name: 'Internet', amt: 1699, day: 8 },
      { id: 'water', tag: 'Utilities', tagColor: '#1d4ed8', name: 'Water', amt: 620, day: 10 },
      { id: 'car', tag: 'Insurance', tagColor: '#7c3aed', name: 'Car insurance', amt: 2500, day: 14 },
      { id: 'groc', tag: 'Food', tagColor: '#047857', name: 'Groceries', amt: 6000, day: 15 },
      { id: 'loan', tag: 'Loan', tagColor: '#b45309', name: 'Home loan', amt: 8900, day: 28 },
      ...(s.customBills || [])
    ].map((b) => { const e = (s.billEdits || {})[b.id]; return e ? { ...b, ...e, tagColor: TAGCOLOR[e.tag] || b.tagColor } : b; });
    const activeIn = (b, k) => !b.start || keyNum(k) >= keyNum(b.start);
    // what each bill actually cost, per month ("YYYY-M" -> bill id -> amount); a month without an entry
    // starts from the latest earlier amount, so you only change the ones that vary (electricity, water)
    const amounts = s.amounts || {};
    const keyNum = (k) => { const [y, m] = k.split('-').map(Number); return y * 12 + m; };
    const amtOf = (id, key) => {
      if (amounts[key] && amounts[key][id] != null) return amounts[key][id];
      const earlier = Object.keys(amounts).filter((k) => keyNum(k) < keyNum(key) && amounts[k][id] != null).sort((a, b) => keyNum(b) - keyNum(a));
      return earlier.length ? amounts[earlier[0]][id] : baseBills.find((b) => b.id === id).amt;
    };
    const billData = baseBills.filter((b) => activeIn(b, mKey)).map((b) => ({ ...b, amt: amtOf(b.id, mKey) }));
    const editBill = s.editBill || null;
    // sample past trips (what was bought, at what price), so the monthly summary has something to show
    const T = (m, day, rows) => { const items = rows.map(([name, cat, p, q]) => ({ name, cat, p, q, amt: p * q })); return { m, day, n: items.length, amt: items.reduce((a, x) => a + x.amt, 0), items }; };
    const allTrips = s.trips || [];
    const monthTrips = allTrips.filter((t) => t.m === mKey);
    // every grocery item belongs to the month it was bought in; the same item can appear many times
    const EXP = {};
    const seedItems = [];
    allTrips.forEach((t, ti) => (t.items || []).forEach((x, xi) => seedItems.push({ id: 'g' + ti + '_' + xi, m: t.m, name: x.name, cat: x.cat, p: x.p, q: x.q, exp: EXP[x.name] || '', restock: '' })));
    const itemData = s.items || seedItems;
    const qOf = (x) => Math.max(1, Number(x.q) || 1);
    const monthSpent = (k) => itemData.filter((x) => x.m === k).reduce((a, x) => a + x.p * qOf(x), 0);
    const SHOP_KEY = CY + '-' + (CM + 1);   // the month of today's date: where a finished shopping trip is filed
    const paidAll = s.paidAll || {};
    const paid = paidAll[mKey] || {};
    // Groceries is a monthly budget spent over several trips, not a bill you pay once
    const grocAmt = (billData.find((b) => b.id === 'groc') || { amt: 0 }).amt;
    const grocSpent = monthSpent(mKey);
    const realBills = billData.filter((b) => b.id !== 'groc');
    const total = realBills.reduce((a, b) => a + b.amt, 0) + grocAmt;
    const paidSum = realBills.filter((b) => paid[b.id]).reduce((a, b) => a + b.amt, 0) + Math.min(grocSpent, grocAmt);
    const unpaid = realBills.filter((b) => !paid[b.id]);
    const statusOf = (b) => b.id === 'groc' ? 'budget' : (paid[b.id] ? 'paid' : (b.day < today ? 'over' : (b.day < today + 7 ? 'week' : 'later')));
    const bf = s.billFilter || null;
    const bills = billData.filter((b) => !bf || statusOf(b) === bf).map((b) => {
      const isBudget = b.id === 'groc';
      const isPaid = !isBudget && !!paid[b.id];
      const over = !isBudget && !isPaid && b.day < today;
      const gLeft = grocAmt - grocSpent, gUsed = grocAmt ? grocSpent / grocAmt : 1;
      const gState = gLeft < 0 ? 'over' : (gUsed >= 0.8 ? 'near' : 'ok');
      return {
        ...b,
        amt: peso(b.amt),
        ...(() => {
          const prevKey = (() => { const a = keyNum(mKey) - 1; return Math.floor((a - 1) / 12) + '-' + (((a - 1) % 12) + 1); })();
          const prev = amtOf(b.id, prevKey), d = b.amt - prev;
          if (!amounts[prevKey] && !paidAll[prevKey]) return { chg: '', chgColor: '#6b7280' };   // nothing recorded last month
          return { chg: !d ? 'Same as last month' : (d > 0 ? '▲ ' : '▼ ') + peso(Math.abs(d)) + ' vs last month', chgColor: !d ? '#6b7280' : (d > 0 ? '#b42318' : '#166534') };
        })(),
        notEditing: editBill !== b.id, isEditing: editBill === b.id,
        draft: s.billDraft != null ? s.billDraft : String(b.amt),
        startEdit: () => set({ tab: 'addBill', editBillId: b.id, bformError: null, bform: { name: b.name, tag: (baseBills.find((x) => x.id === b.id) || {}).tag, amt: String(b.amt), day: String(b.day) } }),
        setDraft: (e) => set({ billDraft: e.target.value }),
        cancelEdit: () => set({ editBill: null, billDraft: null }),
        saveEdit: () => {
          const v = Math.round(Number(s.billDraft));
          if (!(v >= 0)) { set({ editBill: null, billDraft: null }); return; }
          set({ amounts: { ...amounts, [mKey]: { ...(amounts[mKey] || {}), [b.id]: v } }, editBill: null, billDraft: null });
        },
        tag: over ? 'Overdue' : b.tag,
        tagColor: over ? '#b42318' : b.tagColor,
        isBudget, notBudget: !isBudget,
        gText: peso(grocSpent) + ' of ' + peso(grocAmt) + ' spent',
        gStatus: gState === 'over' ? peso(-gLeft) + ' over budget' : peso(gLeft) + ' left',
        gPct: Math.min(100, Math.round(gUsed * 100)) + '%',
        gColor: { ok: '#16a34a', near: '#d97706', over: '#dc2626' }[gState],
        gFg: { ok: '#166534', near: '#92400e', over: '#b42318' }[gState],
        due: isBudget ? 'Budget for ' + MONTHS[mIdx] : isPaid ? 'Paid ' + mShort + ' ' + paid[b.id] : (over ? 'Was due ' + mShort + ' ' + b.day : 'Due ' + mShort + ' ' + b.day),
        btn: isPaid ? '✓ Paid · undo' : 'Mark as paid',
        btnBg: isPaid ? '#ecfdf5' : '#111827',
        btnColor: isPaid ? '#065f46' : '#fff',
        btnBorder: isPaid ? '1px solid #a7f3d0' : '0',
        toggle: () => {
          if (isPaid) { set({ unpayId: b.id }); return; }   // already paid: ask first
          const next = { ...paid };
          next[b.id] = (mOff === 0 ? CD : 1);
          set({ paidAll: { ...paidAll, [mKey]: next } });
        }
      };
    });

    // ---- groceries ----
    const red = '#b42318', amber = '#b45309', grey = '#4b5563';
    const TODAY = CY + '-' + String(CM + 1).padStart(2, '0') + '-' + String(CD).padStart(2, '0');
    const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const fmt = (d) => { const [y, m, dd] = d.split('-').map(Number); return MON[m - 1] + ' ' + dd + (y !== CY ? ', ' + y : ''); };
    const daysTo = (d) => Math.round((Date.parse(d) - Date.parse(TODAY)) / 86400000);
    const view = s.view || 'grid';
    const cat = s.cat || 'All';
    const editing = !!s.editing;
    const norm = (n) => (n || '').trim().toLowerCase();
    const shopList = s.shopList || [];
    const onListNames = new Set(shopList.map((x) => norm(x.name)));
    const byId = (id) => itemData.find((x) => x.id === id);
    const picked = (s.picked || []).filter((id) => byId(id));
    const est = picked.reduce((a, id) => { const x = byId(id); return a + x.p * qOf(x); }, 0);
    const monShort = (k) => MONTHS[Number(k.split('-')[1]) - 1].slice(0, 3);
    const describe = (x) => {
      const ed = x.exp ? daysTo(x.exp) : null;
      return {
        exp: !x.exp ? '' : (ed < 0 ? 'Expired ' + fmt(x.exp) : 'Exp ' + fmt(x.exp)),
        expColor: !x.exp ? grey : (ed < 0 ? red : (ed <= 7 ? amber : grey))
      };
    };
    // a photo added once shows on every entry of the same item (milk in October, November, December...)
    const imgFor = (name, own) => own || ((itemData.filter((y) => norm(y.name) === norm(name) && y.img).slice(-1)[0] || {}).img) || '';
    const TINT = { Food: ['#dcfce7', '#166534'], Household: ['#e0f2fe', '#075985'], Personal: ['#fce7f3', '#9d174d'] };
    const picOf = (name, cat, own) => { const img = imgFor(name, own); const t = TINT[cat] || ['#eef1f6', '#4b5563']; return { img, hasImg: !!img, noImg: !img, tint: t[0], tintFg: t[1] }; };
    const monthItems = itemData.filter((x) => x.m === mKey);
    const items = monthItems.filter((x) => cat === 'All' || x.cat === cat).map((x) => {
      const sel = picked.includes(x.id);
      const nm = norm(x.name);
      const other = sel ? null : picked.map(byId).find((y) => norm(y.name) === nm);
      const listed = !sel && onListNames.has(nm);
      const blocked = !!other || listed;
      const why = listed ? 'On shopping list' : (other ? (other.m === x.m ? 'Already picked' : 'Picked from ' + monShort(other.m)) : '');
      return { ...x, ...describe(x), ...picOf(x.name, x.cat, x.img), on: sel, blocked, why, price: peso(x.p),
        tilePrice: peso(x.p) + (x.q ? ' × ' + x.q : ''),
        qtyLabel: x.q ? 'Qty: ' + x.q + (x.q > 1 ? ' (' + peso(x.p * x.q) + ')' : '') : '',
        bg: blocked ? '#f3f4f6' : (sel ? '#dbeafe' : '#fff'), border: sel ? '2px solid #1e3a8a' : '1px solid #e2e6ef',
        nameColor: blocked ? '#8a94a6' : '#111827',
        toggle: () => {
          if (blocked) { set({ notice: x.name + (listed ? ' is already on your shopping list' : ' is already picked from ' + MONTHS[Number(other.m.split('-')[1]) - 1]) }); return; }
          set({ picked: sel ? picked.filter((n) => n !== x.id) : [...picked, x.id] });
        },
        remove: () => set({ items: itemData.filter((y) => y.id !== x.id), picked: picked.filter((n) => n !== x.id) }),
        edit: () => set({ tab: 'add', editId: x.id, formError: false, form: { name: x.name, cat: x.cat, p: String(x.p), q: x.q ? String(x.q) : '', restock: x.restock || '', exp: x.exp || '', img: imgFor(x.name, x.img) } }) };
    });
    const blank = { name: '', cat: cat === 'All' ? 'Food' : cat, p: '', q: '', restock: '', exp: '' };
    const form = s.form || blank;
    const setF = (k) => (e) => set({ form: { ...form, [k]: e.target.value }, formError: false });
    const cats = ['All', 'Food', 'Household', 'Personal'].map((name) => ({
      name, on: name === cat,
      bg: name === cat ? '#111827' : '#fff', fg: name === cat ? '#fff' : '#111827', bd: name === cat ? '#111827' : '#e2e6ef',
      pick: () => set({ cat: name })
    }));
    // the shopping list holds COPIES of the picked items; the month lists are not touched
    const got = s.got || [];
    const vals = s.shopVals || {};
    const lineOf = (sid) => { const v = vals[sid] || {}; return (Number(v.p) || 0) * (Number(v.q) > 0 ? Number(v.q) : 1); };
    const shop = shopList.map((x) => {
      const g = got.includes(x.sid);
      const v = vals[x.sid] || {};
      const setV = (k) => (e) => set({ shopVals: { ...vals, [x.sid]: { ...v, [k]: e.target.value } }, got: k === 'p' && Number(e.target.value) > 0 && !g ? [...got, x.sid] : got });
      return { ...x, ...picOf(x.name, x.cat, x.img), got: g, vp: v.p || '', vq: v.q || '', vexp: v.exp || '',
        lineTotal: Number(v.p) ? peso(lineOf(x.sid)) : '',
        setP: setV('p'), setQ: setV('q'), setExp: setV('exp'),
        strike: g ? 'line-through' : 'none', fg: g ? '#8a94a6' : '#111827',
        toggle: () => set({ got: g ? got.filter((n) => n !== x.sid) : [...got, x.sid] }),
        giveBack: () => { const nv = { ...vals }; delete nv[x.sid]; set({ shopList: shopList.filter((y) => y.sid !== x.sid), got: got.filter((n) => n !== x.sid), shopVals: nv }); } };
    });
    const cartTotal = shop.reduce((a, x) => a + lineOf(x.sid), 0);

    // ---- history ----
    const history = billData.filter((b) => paid[b.id]).sort((a, b) => paid[b.id] - paid[a.id]).map((b) => ({
      name: b.name, when: 'Paid ' + mShort + ' ' + paid[b.id], amt: peso(b.amt), icon: '✓', bg: '#ecfdf5', fg: '#065f46'
    }));
    monthTrips.forEach((t) => history.unshift({ name: 'Grocery trip · ' + t.n + ' items', when: mShort + ' ' + t.day, amt: peso(t.amt), icon: '₱', bg: '#dbeafe', fg: '#1e3a8a' }));
    const grocBudget = (billData.find((b) => b.id === 'groc') || { amt: 0 }).amt;
    const byMonth = {};
    itemData.forEach((x) => { (byMonth[x.m] = byMonth[x.m] || { amt: 0, n: 0 }); byMonth[x.m].amt += x.p * qOf(x); });
    allTrips.forEach((t) => { (byMonth[t.m] = byMonth[t.m] || { amt: 0, n: 0 }); byMonth[t.m].n += 1; });
    if (!byMonth[mKey]) byMonth[mKey] = { amt: 0, n: 0 };
    const spendMonths = Object.keys(byMonth).sort((a, b) => { const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number); return (yb * 12 + mb) - (ya * 12 + ma); }).map((k) => {
      const [y, m] = k.split('-').map(Number), d = byMonth[k];
      const left = grocBudget - d.amt, used = grocBudget ? d.amt / grocBudget : 1;
      const st = left < 0 ? 'over' : (used >= 0.8 ? 'near' : 'ok');
      return { key: k, amt: d.amt, label: MONTHS[m - 1] + ' ' + y + (k === mKey ? ' (this month)' : ''), spent: peso(d.amt),
        trips: d.n + (d.n === 1 ? ' trip' : ' trips'), budget: peso(grocBudget), pct: Math.min(100, Math.round(used * 100)) + '%',
        color: { ok: '#16a34a', near: '#d97706', over: '#dc2626' }[st],
        bg: { ok: '#ecfdf5', near: '#fffbeb', over: '#fef2f2' }[st],
        fg: { ok: '#166534', near: '#92400e', over: '#b42318' }[st],
        status: st === 'over' ? peso(-left) + ' over' : (st === 'near' ? 'Near limit · ' + peso(left) + ' left' : 'Within · ' + peso(left) + ' left') };
    });
    const doneMonths = spendMonths.filter((x) => x.amt > 0);
    const hView = s.hView || 'bills';
    // ---- bill spending per month (Groceries is a budget, tracked under Groceries instead) ----
    const fromNum = (a) => Math.floor((a - 1) / 12) + '-' + (((a - 1) % 12) + 1);
    const trendBills = baseBills.filter((b) => b.id !== 'groc');
    const monthKeys = [...new Set([...Object.keys(amounts), ...Object.keys(paidAll), mKey])].sort((a, b) => keyNum(b) - keyNum(a));
    const totalOf = (k) => trendBills.filter((b) => activeIn(b, k)).reduce((a, b) => a + amtOf(b.id, k), 0);
    const chgText = (d, base) => !d ? 'no change' : (d > 0 ? '▲ ' : '▼ ') + peso(Math.abs(d)) + (base ? ' (' + (d > 0 ? '+' : '−') + Math.round(Math.abs(d) / base * 100) + '%)' : '');
    const billMonths = monthKeys.map((k) => {
      const [y, m] = k.split('-').map(Number);
      const pk = fromNum(keyNum(k) - 1), hasPrev = monthKeys.includes(pk);
      const tot = totalOf(k), d = hasPrev ? tot - totalOf(pk) : 0;
      return {
        label: MONTHS[m - 1] + ' ' + y + (k === mKey ? ' (this month)' : ''), total: peso(tot),
        change: hasPrev ? chgText(d, totalOf(pk)) + ' vs ' + MONTHS[(m + 10) % 12].slice(0, 3) : 'First month recorded',
        bg: !hasPrev || !d ? '#f3f4f6' : (d > 0 ? '#fef2f2' : '#ecfdf5'), fg: !hasPrev || !d ? '#4b5563' : (d > 0 ? '#b42318' : '#166534'),
        rows: trendBills.filter((b) => activeIn(b, k)).map((b) => {
          const a = amtOf(b.id, k), dd = hasPrev && activeIn(b, pk) ? a - amtOf(b.id, pk) : 0;
          return { name: b.name, amt: peso(a), chg: hasPrev ? (!dd ? '—' : (dd > 0 ? '▲ ' : '▼ ') + peso(Math.abs(dd))) : '', color: !dd ? '#6b7280' : (dd > 0 ? '#b42318' : '#166534') };
        })
      };
    });
    const pkNow = fromNum(keyNum(mKey) - 1);
    const dNow = totalOf(mKey) - totalOf(pkNow);
    const big = trendBills.filter((b) => activeIn(b, mKey) && activeIn(b, pkNow)).map((b) => ({ b, d: amtOf(b.id, mKey) - amtOf(b.id, pkNow) })).sort((a, b) => b.d - a.d)[0];

    const tabs = [['home', 'Home'], ['bills', 'Bills'], ['groceries', 'Groceries'], ['history', 'History']].map(([id, name]) => {
      const cur = tab === id;
      return { name, current: cur ? 'page' : 'false', font: cur ? '700' : '500', color: cur ? '#1e3a8a' : '#4b5563', go: () => set({ tab: id }) };
    });

    // ================= HOME, MEDICAL RECORDS, FAMILY & BIRTHDAYS =================
    const extra = (() => {
      const pad2 = (n) => String(n).padStart(2, '0');
      const isoOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
      const todayD = new Date(CY, CM, CD);
      const parse = (iso) => { const [y, m, d] = (iso || '').split('-').map(Number); return y ? new Date(y, m - 1, d) : null; };
      const dayDiff = (a, b) => Math.round((b - a) / 86400000);
      const longDate = (iso) => { const d = parse(iso); return d ? MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate() + ', ' + d.getFullYear() : ''; };
      const t12 = (hm) => { if (!hm) return ''; const [h, m] = hm.split(':').map(Number); return ((h % 12) || 12) + ':' + pad2(m) + (h < 12 ? ' AM' : ' PM'); };
      const DEFAULT_TIMES = { 1: ['08:00'], 2: ['08:00', '20:00'], 3: ['06:00', '12:00', '18:00'], 4: ['06:00', '12:00', '18:00', '00:00'], 5: ['06:00', '10:00', '14:00', '18:00', '22:00'], 6: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'] };
      const PEOPLE = ['Emmanuel', 'Mary Grace', 'Sean Grei'];
      const chipStyle = (on) => ({ bg: on ? '#111827' : '#fff', fg: on ? '#fff' : '#111827', bd: on ? '#111827' : '#e2e6ef' });

      // ---------- medical records ----------
      const records = s.medRecords || [];
      const medActive = (m) => {
        const st = parse(m.start); if (!st) return false;
        const days = Number(m.days) || 0; if (!days) return dayDiff(st, todayD) >= 0;
        const k = dayDiff(st, todayD); return k >= 0 && k < days;
      };
      const medLine = (m) => {
        const n = (m.times || []).length;
        const times = (m.times || []).map(t12).join(', ');
        const st = parse(m.start), days = Number(m.days) || 0;
        let span = '';
        if (st && days) { const end = new Date(st); end.setDate(end.getDate() + days - 1); span = ' · for ' + days + (days === 1 ? ' day' : ' days') + ' (' + longDate(m.start) + ' – ' + longDate(isoOf(end)) + ')'; }
        else if (st) span = ' · from ' + longDate(m.start) + ', ongoing';
        return (n ? n + (n === 1 ? '× a day' : '× a day') + ' · ' + times : 'As needed') + span;
      };
      const medPerson = s.medPerson || 'All';
      const medChips = ['All', ...PEOPLE].map((name) => ({ name, on: name === medPerson, ...chipStyle(name === medPerson), pick: () => set({ medPerson: name }) }));
      const recCards = records.filter((r) => medPerson === 'All' || r.person === medPerson)
        .slice().sort((a, b) => (b.checkout || b.checkup || '').localeCompare(a.checkout || a.checkup || ''))
        .map((r) => {
          const act = (r.meds || []).filter(medActive).length;
          return { ...r, checkoutLabel: r.checkout ? 'Checked out ' + longDate(r.checkout) : 'No check-out date',
            datesLabel: [r.checkup ? 'Check-up ' + longDate(r.checkup) : '', r.checkout ? 'Check-out ' + longDate(r.checkout) : ''].filter(Boolean).join(' · ') || 'No dates yet',
            medsLabel: (r.meds || []).length + ((r.meds || []).length === 1 ? ' medicine' : ' medicines') + (act ? ' · ' + act + ' taking now' : ''),
            hasActive: act > 0, medsColor: act > 0 ? '#166534' : '#4b5563', open: () => set({ tab: 'medView', medId: r.id }) };
        });
      const cur = records.find((r) => r.id === s.medId) || null;
      const medViewMeds = cur ? (cur.meds || []).map((m) => ({ ...m, line: medLine(m), active: medActive(m), status: medActive(m) ? 'Taking now' : (parse(m.start) && dayDiff(parse(m.start), todayD) < 0 ? 'Starts later' : 'Finished'), statusColor: medActive(m) ? '#166534' : '#6b7280', statusBg: medActive(m) ? '#ecfdf5' : '#f3f4f6' })) : [];
      // record form
      const blankRec = { person: medPerson === 'All' ? 'Emmanuel' : medPerson, sickness: '', checkup: '', checkout: '', hospital: '', doctor: '', diagnosis: '', meds: [] };
      const rf = s.recForm || blankRec;
      const setR = (k) => (e) => set({ recForm: { ...rf, [k]: e.target.value }, recError: null });
      const blankMed = { name: '', dose: '', perDay: '3', times: DEFAULT_TIMES[3].slice(), start: TODAY, days: '7', notes: '' };
      const md = s.medDraft || blankMed;
      const setM = (k) => (e) => {
        const v = e.target.value;
        if (k === 'perDay') { const n = Math.max(0, Math.min(6, Number(v) || 0)); set({ medDraft: { ...md, perDay: v, times: n ? (DEFAULT_TIMES[n] || []).slice() : [] } }); return; }
        set({ medDraft: { ...md, [k]: v }, medError: null });
      };
      const draftTimes = (md.times || []).map((t, i) => ({ label: 'Dose ' + (i + 1), value: t,
        set: (e) => { const nt = (md.times || []).slice(); nt[i] = e.target.value; set({ medDraft: { ...md, times: nt } }); } }));
      const formMeds = (rf.meds || []).map((m, i) => ({ ...m, line: medLine(m), remove: () => set({ recForm: { ...rf, meds: rf.meds.filter((_, j) => j !== i) } }) }));
      const personOpts = PEOPLE.map((p) => ({ name: p, on: rf.person === p, ...chipStyle(rf.person === p), pick: () => set({ recForm: { ...rf, person: p } }) }));

      // ---------- family & birthdays ----------
      const fam = s.family || [];
      const nextBday = (iso) => {
        const b = parse(iso); if (!b) return null;
        let n = new Date(CY, b.getMonth(), b.getDate());
        if (dayDiff(todayD, n) < 0) n = new Date(CY + 1, b.getMonth(), b.getDate());
        return { date: n, days: dayDiff(todayD, n), turns: n.getFullYear() - b.getFullYear() };
      };
      const LEAD = { day: 0, '1d': 1, '3d': 3, '7d': 7 };
      const LEAD_LABEL = { day: 'On the day', '1d': '1 day before', '3d': '3 days before', '7d': '1 week before' };
      const whenText = (d) => d === 0 ? 'today' : (d === 1 ? 'tomorrow' : 'in ' + d + ' days');
      const famCards = fam.map((p) => {
        const nb = nextBday(p.birthday);
        return { ...p, hasBday: !!nb, noBday: !nb,
          bdayLabel: nb ? MONTHS[nb.date.getMonth()] + ' ' + nb.date.getDate() + (p.birthday.slice(0, 4) !== '1900' ? ' · turns ' + nb.turns : '') : 'Birthday not set',
          whenLabel: nb ? (nb.days === 0 ? 'Birthday today!' : whenText(nb.days)) : '',
          whenColor: nb && nb.days <= 7 ? '#b42318' : '#4b5563',
          days: nb ? nb.days : 9999,
          contact: [p.phone, p.email].filter(Boolean).join(' · ') || 'No contact yet',
          place: p.place || '',
          hasPlace: !!p.place,
          bell: p.notify ? 'Reminder: ' + LEAD_LABEL[p.lead || 'day'] : 'Reminder off',
          bellColor: p.notify ? '#1e3a8a' : '#8a94a6',
          headLine: nb ? (MONTHS[nb.date.getMonth()] + ' ' + nb.date.getDate() + ' · ' + (nb.days === 0 ? 'Birthday today!' : whenText(nb.days))) : 'Birthday not set',
          relLabel: (p.of && fam.some((x) => x.id === p.of)) ? p.relation + ' of ' + fam.find((x) => x.id === p.of).name : p.relation,
          open: () => set({ tab: 'famView', famId: p.id }) };
      });
      const isTop = (p) => !p.of || !fam.some((x) => x.id === p.of);
      const kidsOf = (id) => famCards.filter((k) => k.of === id).sort((a, b) => a.days - b.days);
      const withKids = (p) => { const kids = kidsOf(p.id); return { ...p, kids, hasKids: kids.length > 0, kidsTitle: 'Family of ' + p.name + ' (' + kids.length + ')',
        addKid: () => set({ tab: 'famForm', editFamId: null, famForm: { ...blankFam, of: p.id }, famError: null }) }; };
      const famRel = s.famRel || 'All';
      const RELS = ['Me', 'Wife', 'Husband', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'In-law', 'Relative', 'Friend'];
      // filters: All, then one per main person ("Me" for yourself); each shows that person and everyone related to them
      // one filter per household member (you, your wife/husband and children) plus any other main person, by name
      const tops = famCards.filter((p) => !p.of || !fam.some((x) => x.id === p.of)).sort((a, b) => (b.relation === 'Me') - (a.relation === 'Me'));
      const meCard = tops.find((p) => p.relation === 'Me');
      const household = meCard ? kidsOf(meCard.id).filter((k) => ['Wife', 'Husband', 'Son', 'Daughter'].includes(k.relation))
        .sort((a, b) => ['Wife', 'Husband', 'Son', 'Daughter'].indexOf(a.relation) - ['Wife', 'Husband', 'Son', 'Daughter'].indexOf(b.relation)) : [];
      const chipPeople = meCard ? [meCard, ...household, ...tops.filter((p) => p !== meCard)] : tops;
      const famChips = [{ id: 'All', name: 'All' }, ...chipPeople.map((p) => ({ id: p.id, name: p.name }))]
        .map((c) => ({ ...c, on: c.id === famRel, ...chipStyle(c.id === famRel), pick: () => set({ famRel: c.id, famSub: 'All' }) }));
      const famList = famRel === 'All'
        ? famCards.filter(isTop).sort((a, b) => (b.relation === 'Me') - (a.relation === 'Me') || a.days - b.days).map(withKids)
        : famCards.filter(isTop).sort((a, b) => (b.relation === 'Me') - (a.relation === 'Me') || a.days - b.days).map(withKids);
      // a person's own view: their card, then their people grouped by relation (Brothers, Sisters, Friends...)
      const REL_ORDER = ['Wife', 'Husband', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'In-law', 'Relative', 'Friend'];
      const PLURAL = { Wife: 'Wife', Husband: 'Husband', Son: 'Sons', Daughter: 'Daughters', Father: 'Father', Mother: 'Mother', Brother: 'Brothers', Sister: 'Sisters', 'In-law': 'In-laws', Relative: 'Relatives', Friend: 'Friends' };
      const famTop = famRel !== 'All' ? famCards.find((p) => p.id === famRel) : null;
      const topKids = famTop ? kidsOf(famTop.id) : [];
      const famSub = s.famSub || 'All';
      const presentRels = REL_ORDER.filter((r) => topKids.some((k) => k.relation === r));
      const subChips = famTop ? [{ id: 'All', name: 'All (' + topKids.length + ')' }, ...presentRels.map((r) => ({ id: r, name: PLURAL[r] + ' (' + topKids.filter((k) => k.relation === r).length + ')' }))]
        .map((c) => ({ ...c, on: c.id === famSub, ...chipStyle(c.id === famSub), pick: () => set({ famSub: c.id }) })) : [];
      const famGroups = presentRels.filter((r) => famSub === 'All' || famSub === r).map((r) => ({
        title: PLURAL[r] + ' of ' + (famTop ? famTop.name : ''),
        people: topKids.filter((k) => k.relation === r)
      }));
      const upcoming = famCards.filter((p) => p.hasBday && p.days <= 30).sort((a, b) => a.days - b.days).slice(0, 3);
      const alerts = famCards.filter((p) => p.notify && p.hasBday && p.days <= (LEAD[p.lead || 'day'] || 0))
        .sort((a, b) => a.days - b.days)
        .map((p) => ({ text: p.name + "'s birthday is " + whenText(p.days) + (p.birthday.slice(0, 4) !== '1900' ? ' (turns ' + nextBday(p.birthday).turns + ')' : ''), open: p.open }));
      const fp = fam.find((p) => p.id === s.famId) || null;
      const fpCard = fp ? famCards.find((p) => p.id === fp.id) : null;
      const meP = fam.find((p) => p.relation === 'Me');
      const blankFam = { name: '', relation: 'Brother', of: meP ? meP.id : '', birthday: '', phone: '', email: '', place: '', notify: true, lead: '1d', notes: '' };
      const ff = s.famForm || blankFam;
      const setF2 = (k) => (e) => set({ famForm: { ...ff, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }, famError: null });
      const leadOpts = Object.keys(LEAD).map((k) => ({ name: LEAD_LABEL[k], on: (ff.lead || 'day') === k, ...chipStyle((ff.lead || 'day') === k), pick: () => set({ famForm: { ...ff, lead: k } }) }));
      const telOf = (p) => (p || '').replace(/[^0-9+]/g, '');
      // who this person is related to (anyone except themselves and people already inside them)
      const ofOpts = [{ id: '', name: 'No one (main person)' }, ...fam.filter((p) => p.id !== s.editFamId && p.of !== s.editFamId).map((p) => ({ id: p.id, name: p.name }))]
        .map((o) => ({ ...o, on: (ff.of || '') === o.id, ...chipStyle((ff.of || '') === o.id), pick: () => set({ famForm: { ...ff, of: o.id } }) }));
      const fpKids = fp ? kidsOf(fp.id) : [];

      // ---------- home ----------
      const activeMeds = [];
      records.forEach((r) => (r.meds || []).forEach((m) => { if (medActive(m)) activeMeds.push({ who: r.person, name: m.name, times: (m.times || []).map(t12).join(', ') }); }));
      const unpaidCount = billData.filter((b) => b.id !== 'groc' && !paid[b.id]).length;
      const overdue = billData.filter((b) => b.id !== 'groc' && !paid[b.id] && b.day < today).length;
      const hour = NOW.getHours();
      const nextB = famCards.filter((p) => p.hasBday).sort((a, b) => a.days - b.days)[0];

      return {
        onHome: tab === 'home', onMed: tab === 'med', onMedView: tab === 'medView' && !!cur, onMedForm: tab === 'medForm',
        onFam: tab === 'family', onFamView: tab === 'famView' && !!fp, onFamForm: tab === 'famForm',
        goHome: () => set({ tab: 'home' }),
        openMed: () => set({ tab: 'med' }), openBills: () => set({ tab: 'bills' }), openFam: () => set({ tab: 'family' }),
        greeting: (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'),
        todayLabel: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][NOW.getDay()] + ', ' + MONTHS[CM] + ' ' + CD + ', ' + CY,
        homeMedLine: records.length + (records.length === 1 ? ' record' : ' records') + ' · ' + (activeMeds.length ? activeMeds.length + (activeMeds.length === 1 ? ' medicine' : ' medicines') + ' to take now' : 'no medicines right now'),
        homeBillLine: peso(Math.max(0, total - paidSum)) + ' still to pay · ' + unpaidCount + ' unpaid' + (overdue ? ', ' + overdue + ' overdue' : ''),
        homeBillColor: overdue ? '#b42318' : '#4b5563',
        homeFamLine: nextB ? 'Next: ' + nextB.name + ' · ' + (nextB.days === 0 ? 'today' : whenText(nextB.days)) : fam.length + (fam.length === 1 ? ' person' : ' people') + ' · add birthdays',
        alerts, hasAlerts: alerts.length > 0,
        medsToday: activeMeds.filter((m) => medPerson === 'All' || m.who === medPerson),
        hasMedsToday: activeMeds.some((m) => medPerson === 'All' || m.who === medPerson),
        // medical list / view
        medChips, recCards, noRecs: recCards.length === 0,
        openAddRec: () => set({ tab: 'medForm', editRecId: null, recForm: { ...blankRec }, medDraft: null, recError: null, medError: null, showMedDraft: false }),
        cur: cur || {}, curCheckup: cur ? (cur.checkup ? longDate(cur.checkup) : 'Not set') : '', curCheckout: cur ? (cur.checkout ? longDate(cur.checkout) : 'Not set') : '', medViewMeds, curHasMeds: medViewMeds.length > 0,
        editRec: () => cur && set({ tab: 'medForm', editRecId: cur.id, recForm: JSON.parse(JSON.stringify(cur)), medDraft: null, recError: null, showMedDraft: false }),
        backToMed: () => set({ tab: 'med' }),
        // record form
        recForm: rf, recTitle: s.editRecId ? 'Edit record' : 'New medical record', personOpts,
        setRecSick: setR('sickness'), setRecUp: setR('checkup'), setRecOut: setR('checkout'), setRecHosp: setR('hospital'), setRecDoc: setR('doctor'), setRecDiag: setR('diagnosis'),
        formMeds, hasFormMeds: formMeds.length > 0,
        showMedDraft: !!s.showMedDraft, hideMedDraft: !s.showMedDraft,
        openMedDraft: () => set({ showMedDraft: true, medDraft: { ...blankMed, times: DEFAULT_TIMES[3].slice() }, medError: null }),
        cancelMedDraft: () => set({ showMedDraft: false, medDraft: null }),
        medDraft: md, draftTimes, setMedName: setM('name'), setMedDose: setM('dose'), setMedPerDay: setM('perDay'), setMedStart: setM('start'), setMedDays: setM('days'), setMedNotes: setM('notes'),
        draftPreview: medLine({ ...md, times: md.times || [] }),
        medError: s.medError || '', hasMedError: !!s.medError,
        saveMedDraft: () => {
          if (!(md.name || '').trim()) { set({ medError: 'Type the medicine name.' }); return; }
          set({ recForm: { ...rf, meds: [...(rf.meds || []), { ...md, name: md.name.trim(), times: (md.times || []).filter(Boolean) }] }, showMedDraft: false, medDraft: null });
        },
        recError: s.recError || '', hasRecError: !!s.recError,
        saveRec: () => {
          if (!(rf.sickness || '').trim()) { set({ recError: 'Type the sickness or reason for the visit.' }); return; }
          const rec = { ...rf, sickness: rf.sickness.trim() };
          if (s.editRecId) { set({ medRecords: records.map((r) => r.id === s.editRecId ? { ...rec, id: s.editRecId } : r), tab: 'medView', medId: s.editRecId, editRecId: null }); return; }
          const id = 'r' + Date.now();
          set({ medRecords: [...records, { ...rec, id }], tab: 'medView', medId: id });
        },
        isEditRec: !!s.editRecId,
        deleteRec: () => set({ medRecords: records.filter((r) => r.id !== s.editRecId), tab: 'med', editRecId: null, medId: null }),
        cancelRec: () => set({ tab: s.editRecId ? 'medView' : 'med', editRecId: null }),
        // family
        famChips, famList, noFam: famList.length === 0,
        famAllView: !famTop, famPersonView: !!famTop, famTop: famTop || {}, subChips, famGroups, hasSubChips: presentRels.length > 0,
        noTopKids: !!famTop && topKids.length === 0,
        addToTop: () => famTop && set({ tab: 'famForm', editFamId: null, famForm: { ...blankFam, of: famTop.id, relation: famSub !== 'All' ? famSub : 'Brother' }, famError: null }), upcoming, hasUpcoming: upcoming.length > 0,
        openAddFam: () => set({ tab: 'famForm', editFamId: null, famForm: { ...blankFam }, famError: null }),
        fp: fpCard || {}, fpTel: fp ? 'tel:' + telOf(fp.phone) : '', fpSms: fp ? 'sms:' + telOf(fp.phone) : '', fpMail: fp ? 'mailto:' + (fp.email || '') : '',
        fpHasPhone: !!(fp && fp.phone), fpHasEmail: !!(fp && fp.email), fpHasPlace: !!(fp && fp.place), fpHasNotes: !!(fp && fp.notes),
        fpBirthday: fp && fp.birthday ? longDate(fp.birthday).replace(', 1900', '') : 'Not set',
        fpNotifyOn: !!(fp && fp.notify), fpKnob: fp && fp.notify ? '28px' : '4px',
        fpKids, fpHasKids: fpKids.length > 0, fpKidsTitle: fp ? 'Family of ' + fp.name : '',
        addToFp: () => fp && set({ tab: 'famForm', editFamId: null, famForm: { ...blankFam, of: fp.id }, famError: null }),
        ofOpts, famOfName: (ff.of && fam.find((p) => p.id === ff.of)) ? fam.find((p) => p.id === ff.of).name : '',
        toggleFpNotify: () => fp && set({ family: fam.map((p) => p.id === fp.id ? { ...p, notify: !p.notify } : p) }),
        editFam: () => fp && set({ tab: 'famForm', editFamId: fp.id, famForm: { ...fp }, famError: null }),
        backToFam: () => set({ tab: 'family' }),
        famForm: ff, famTitle: s.editFamId ? 'Edit person' : 'Add family member',
        relOpts: RELS.map((r) => ({ value: r, label: r })),
        setFamName: setF2('name'), setFamRel: setF2('relation'), setFamBday: setF2('birthday'), setFamPhone: setF2('phone'), setFamEmail: setF2('email'), setFamPlace: setF2('place'), setFamNotes: setF2('notes'), setFamNotify: setF2('notify'),
        leadOpts, famNotifyOn: !!ff.notify,
        famError: s.famError || '', hasFamError: !!s.famError,
        saveFam: () => {
          if (!(ff.name || '').trim()) { set({ famError: 'Type the name.' }); return; }
          const p = { ...ff, name: ff.name.trim() };
          if (s.editFamId) { set({ family: fam.map((x) => x.id === s.editFamId ? { ...p, id: s.editFamId } : x), tab: 'famView', famId: s.editFamId, editFamId: null }); return; }
          const id = 'f' + Date.now();
          set({ family: [...fam, { ...p, id }], tab: 'famView', famId: id });
        },
        isEditFam: !!s.editFamId,
        deleteFam: () => set({ family: fam.filter((p) => p.id !== s.editFamId), tab: 'family', editFamId: null, famId: null }),
        cancelFam: () => set({ tab: s.editFamId ? 'famView' : 'family', editFamId: null })
      };
    })();

    return {
      ...extra,
      acctLine: 'Prototype preview', signOut: () => {},
      onAdd: tab === 'add',
      onAddBill: tab === 'addBill',
      onGsum: tab === 'gsum', openGsum: () => set({ tab: 'gsum' }),
      ...(() => {
        const budget = (billData.find((b) => b.id === 'groc') || { amt: 0 }).amt;
        const spent = monthSpent(mKey);
        const left = budget - spent, used = budget ? spent / budget : 1;
        const st = left < 0 ? 'over' : (used >= 0.8 ? 'near' : 'ok');
        const agg = {};
        itemData.filter((x) => x.m === mKey).forEach((x) => {
          const a = agg[norm(x.name)] || (agg[norm(x.name)] = { name: x.name, cat: x.cat, q: 0, amt: 0, times: 0 });
          a.q += qOf(x); a.amt += x.p * qOf(x); a.times += 1;
        });
        const list = Object.values(agg).sort((a, b) => b.amt - a.amt);
        return {
          gsumSpent: peso(spent), gsumBudget: peso(budget),
          gsumTrips: monthTrips.length + (monthTrips.length === 1 ? ' trip' : ' trips'),
          gsumLine: peso(spent) + ' spent · ' + monthTrips.length + (monthTrips.length === 1 ? ' trip' : ' trips'),
          gsumColor: { ok: '#166534', near: '#92400e', over: '#b42318' }[st],
          gsumPct: Math.min(100, Math.round(used * 100)) + '%',
          gsumBar: { ok: '#4ade80', near: '#fbbf24', over: '#f87171' }[st],
          gsumPillBg: { ok: 'rgba(74,222,128,.15)', near: 'rgba(251,191,36,.15)', over: 'rgba(248,113,113,.18)' }[st],
          gsumStatus: st === 'over' ? peso(-left) + ' over budget' : (st === 'near' ? 'Near limit · ' + peso(left) + ' left' : 'Within budget · ' + peso(left) + ' left'),
          gsumEmpty: list.length === 0, gsumHas: list.length > 0,
          gsumItemCount: list.length,
          gsumItems: list.map((a) => ({ name: a.name, total: peso(a.amt),
            detail: a.cat + ' · qty ' + a.q + (a.times > 1 ? ' · bought ' + a.times + '×' : '') })),
          gsumTripList: monthTrips.slice().sort((a, b) => a.day - b.day).map((t) => ({
            when: mShort + ' ' + t.day + ' · ' + t.n + (t.n === 1 ? ' item' : ' items'), amt: peso(t.amt),
            list: (t.items || []).map((x) => x.name + (x.q > 1 ? ' ×' + x.q : '')).join(', ') }))
        };
      })(),
      billFormTitle: s.editBillId ? 'Edit bill' : 'Add a bill',
      billFormNote: s.editBillId ? 'Name, category and due day change for every month. The amount is for ' + MONTHS[mIdx] + ' ' + mYear + ' only.' : 'It will show every month from ' + MONTHS[mIdx] + ' ' + mYear + ', starting as unpaid.',
      billSaveLabel: s.editBillId ? 'Save changes' : 'Save bill',
      bform: s.bform || { name: '', tag: 'Utilities', amt: '', day: '' },
      bformError: !!s.bformError, bformErrorText: s.bformError || '',
      openAddBill: () => set({ tab: 'addBill', editBillId: null, bform: { name: '', tag: 'Utilities', amt: '', day: '' }, bformError: null }),
      closeAddBill: () => set({ tab: 'bills', bformError: null }),
      bSetName: (e) => set({ bform: { ...(s.bform || {}), name: e.target.value }, bformError: null }),
      bSetTag: (e) => set({ bform: { ...(s.bform || {}), tag: e.target.value } }),
      bSetAmt: (e) => set({ bform: { ...(s.bform || {}), amt: e.target.value }, bformError: null }),
      bSetDay: (e) => set({ bform: { ...(s.bform || {}), day: e.target.value }, bformError: null }),
      saveBill: () => {
        const f = s.bform || {};
        const name = (f.name || '').trim(), amt = Math.round(Number(f.amt)), day = Math.round(Number(f.day));
        if (!name) { set({ bformError: 'Please type the bill name.' }); return; }
        if (!(amt > 0)) { set({ bformError: 'Please type the amount.' }); return; }
        if (!(day >= 1 && day <= 31)) { set({ bformError: 'Due day must be between 1 and 31.' }); return; }
        const tag = f.tag || 'Utilities';
        if (s.editBillId) {
          const eid = s.editBillId;
          set({ billEdits: { ...(s.billEdits || {}), [eid]: { name, tag, day } },
            amounts: { ...amounts, [mKey]: { ...(amounts[mKey] || {}), [eid]: amt } }, tab: 'bills', editBillId: null });
          return;
        }
        const id = 'b' + Date.now();
        set({ customBills: [...(s.customBills || []), { id, tag, tagColor: TAGCOLOR[tag] || '#4b5563', name, amt, day: Math.min(day, 28) === day ? day : day, start: mKey }],
          amounts: { ...amounts, [mKey]: { ...(amounts[mKey] || {}), [id]: amt } }, tab: 'bills', billFilter: null });
      },
      editing, namePad: editing ? '28px' : '0', editLabel: editing ? 'Done editing' : 'Edit list',
      editBg: editing ? '#fef2f2' : '#fff', editFg: editing ? '#b42318' : '#111827', editBd: editing ? '#fecaca' : '#cfd5e2',
      toggleEdit: () => set({ editing: !editing }),
      noItems: items.length === 0,
      ...(() => {
        const budget = amtOf('groc', SHOP_KEY);
        const spent = monthSpent(SHOP_KEY);
        const left = budget - spent - est;
        const used = budget ? (spent + est) / budget : 1;
        const state = left < 0 ? 'over' : (used >= 0.8 ? 'near' : 'ok');
        const color = { ok: '#4ade80', near: '#fbbf24', over: '#f87171' }[state];
        const bg = { ok: 'rgba(74,222,128,.15)', near: 'rgba(251,191,36,.15)', over: 'rgba(248,113,113,.18)' }[state];
        return {
          budgetLabel: peso(budget),
          spentNote: spent ? ' · ' + peso(spent) + ' spent' : '',
          budgetPct: Math.min(100, Math.round(used * 100)) + '%',
          budgetColor: color, budgetBg: bg,
          budgetStatus: state === 'over' ? peso(-left) + ' over budget' : (state === 'near' ? 'Near limit · ' + peso(left) + ' left' : 'Within budget · ' + peso(left) + ' left')
        };
      })(),
      selCountLabel: items.filter((x) => x.on).length + ' of ' + items.length + ' selected' + (cat === 'All' ? '' : ' in ' + cat),
      selectAllLabel: items.some((x) => !x.blocked) && items.filter((x) => !x.blocked).every((x) => x.on) ? 'Clear all' : 'Select all',
      selectAll: () => {
        const free = items.filter((x) => !x.blocked);
        if (free.length && free.every((x) => x.on)) { set({ picked: picked.filter((id) => !free.some((x) => x.id === id)) }); return; }
        const next = [...picked], names = new Set(picked.map((id) => norm(byId(id).name)));
        free.forEach((x) => { if (!names.has(norm(x.name))) { next.push(x.id); names.add(norm(x.name)); } });
        set({ picked: next });
        return;
        const ids = items.map((x) => x.id);
        const all = ids.length && ids.every((id) => picked.includes(id));
        set({ picked: all ? picked.filter((id) => !ids.includes(id)) : [...new Set([...picked, ...ids])] });
      },
      openAdd: () => set({ tab: 'add', form: blank, editId: null, formError: false, editing: false }),
      form, formError: !!s.formError,
      formHasImg: !!form.img, formNoImg: !form.img,
      photoLabel: form.img ? 'Change photo' : 'Take or choose photo',
      clearPhoto: () => set({ form: { ...form, img: '' } }),
      onPhoto: (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const im = new Image();
          im.onload = () => {   // shrink to a small square-ish thumbnail so it stays light
            const max = 240, k = Math.min(1, max / Math.max(im.width, im.height));
            const cv = document.createElement('canvas');
            cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
            cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
            const cur = (this.state || {}).form || form;
            this.setState({ form: { ...cur, img: cv.toDataURL('image/jpeg', 0.82) } });
          };
          im.src = reader.result;
        };
        reader.readAsDataURL(file);
        e.target.value = '';
      },
      setName: setF('name'), setQty: setF('q'),
      qtyUp: () => set({ form: { ...form, q: String((Number(form.q) || 0) + 1) } }),
      qtyDown: () => set({ form: { ...form, q: (Number(form.q) || 0) <= 1 ? '' : String(Number(form.q) - 1) } }), setCat: setF('cat'), setPrice: setF('p'), setRestock: setF('restock'), setExp: setF('exp'),
      saveItem: () => {
        const name = (form.name || '').trim();
        if (!name) { set({ formError: true }); return; }
        const data = { name, cat: form.cat, p: Number(form.p) || 0, q: Math.round(Number(form.q)) > 0 ? Math.round(Number(form.q)) : null, restock: form.restock, exp: form.exp, img: form.img || '' };
        if (s.editId) {
          set({ items: itemData.map((y) => y.id === s.editId ? { ...y, ...data } : y), tab: 'groceries', form: null, editId: null });
          return;
        }
        const id = 'u' + Date.now();
        set({ items: [...itemData, { id, m: mKey, ...data }], tab: 'groceries', form: null });
      },
      isEditForm: !!s.editId,
      formTitle: s.editId ? 'Edit item' : 'Add grocery item',
      saveLabel: s.editId ? 'Save changes' : 'Save item',
      deleteItem: () => set({ items: itemData.filter((y) => y.id !== s.editId), picked: picked.filter((n) => n !== s.editId), tab: 'groceries', form: null, editId: null }),
      onBills: tab === 'bills', onGroceries: tab === 'groceries', onShop: tab === 'shop', onHistory: tab === 'history',
      showNav: ['bills', 'groceries', 'history'].includes(tab), tabs,
      bills, leftLabel: peso(total - paidSum), paidPct: Math.round(paidSum / total * 100) + '%',
      stats: [['paid', 'Paid'], ['week', 'Due this week'], ['over', 'Overdue']].map(([id, label]) => {
        const on = bf === id, warn = id === 'over';
        return {
          label, on, count: billData.filter((b) => statusOf(b) === id).length,
          bg: on ? '#fff' : (warn ? '#fde68a' : 'rgba(255,255,255,.12)'),
          fg: on ? '#1e3a8a' : (warn ? '#78350f' : '#fff'),
          sub: on ? '#1e3a8a' : (warn ? '#78350f' : '#c7d2fe'),
          border: on ? '2px solid #86efac' : '2px solid transparent',
          pick: () => set({ billFilter: on ? null : id })
        };
      }),
      filtering: !!bf,
      filterName: ({ paid: 'Paid', week: 'Due this week', over: 'Overdue' })[bf] || '',
      filterCount: bills.length,
      emptyFilter: !!bf && bills.length === 0,
      clearFilter: () => set({ billFilter: null }),
      items, cats, isGrid: view === 'grid', isList: view === 'list',
      gridBtnBg: view === 'grid' ? '#fff' : 'transparent', listBtnBg: view === 'list' ? '#fff' : 'transparent',
      showGrid: () => set({ view: 'grid' }), showList: () => set({ view: 'list' }),
      pickedLabel: picked.length + (picked.length === 1 ? ' item picked' : ' items picked'),
      estTotal: peso(est),
      openList: () => set({ tab: 'shop', picked: [],
        shopList: [...shopList, ...picked.map((id, i) => { const x = byId(id); return { sid: 'L' + Date.now() + '_' + i, name: x.name, cat: x.cat, p: x.p, q: x.q, img: imgFor(x.name, x.img) }; })] }),
      inProgress: shopList.length > 0,
      inProgressLabel: shopList.length + (shopList.length === 1 ? ' item' : ' items') + ' on your shopping list',
      showListLabel: picked.length ? (shopList.length ? 'Add to list' : 'Copy to list') : 'Open list',
      continueShop: () => set({ tab: 'shop' }), goGroceries: () => set({ tab: 'groceries' }),
      shop, noneShop: shop.length === 0, gotLabel: shop.filter((x) => x.got).length + ' / ' + shop.length,
      cartTotal: peso(cartTotal),
      hasShop: shop.length > 0,
      returnAll: () => set({ shopList: [], got: [], shopVals: {}, tab: 'groceries', notice: 'Shopping list cleared' }),
      hasNotice: !!s.notice, notice: s.notice || '', dismissNotice: () => set({ notice: null }),
      ...(() => {
        const budget = amtOf('groc', SHOP_KEY);
        const spent = monthSpent(SHOP_KEY);
        const left = budget - spent - cartTotal;
        const used = budget ? (spent + cartTotal) / budget : 1;
        const st = left < 0 ? 'over' : (used >= 0.8 ? 'near' : 'ok');
        return {
          cartPct: Math.min(100, Math.round(used * 100)) + '%',
          cartColor: { ok: '#4ade80', near: '#fbbf24', over: '#f87171' }[st],
          cartBg: { ok: 'rgba(74,222,128,.15)', near: 'rgba(251,191,36,.15)', over: 'rgba(248,113,113,.18)' }[st],
          cartStatus: st === 'over' ? peso(-left) + ' over budget' : (st === 'near' ? 'Near limit · ' + peso(left) + ' left' : peso(left) + ' left')
        };
      })(),
      finishShop: () => {
        const stamp = Date.now();
        const bought = shopList.map((x, i) => {
          const v = vals[x.sid] || {};
          const q = Number(v.q) > 0 ? Math.round(Number(v.q)) : 1;
          const p = Number(v.p) > 0 ? Number(v.p) : x.p;
          return { id: 'n' + stamp + '_' + i, m: SHOP_KEY, name: x.name, cat: x.cat, p, q, exp: v.exp || '', restock: '', img: x.img || '' };
        });
        if (!bought.length) { set({ tab: 'groceries' }); return; }
        set({
          tab: 'groceries', got: [], shopVals: {}, shopList: [], mOff: 0, cat: 'All',
          items: [...itemData, ...bought],
          trips: [...allTrips, { m: SHOP_KEY, day: CD, n: bought.length, amt: bought.reduce((a, x) => a + x.p * x.q, 0), items: bought.map((x) => ({ name: x.name, cat: x.cat, p: x.p, q: x.q, amt: x.p * x.q })) }],
          notice: 'Added ' + bought.length + (bought.length === 1 ? ' item' : ' items') + ' to ' + MONTHS[CM] + ' ' + CY
        });
      },
      history, paidLabel: peso(paidSum),
      ...(() => {
        const ub = s.unpayId ? billData.find((x) => x.id === s.unpayId) : null;
        const on = !!(ub && paid[ub.id]);
        return {
          showUnpay: on,
          unpayName: on ? ub.name : '',
          unpayDate: on ? mShort + ' ' + paid[ub.id] : '',
          unpayAmt: on ? peso(ub.amt) : '',
          cancelUnpay: () => set({ unpayId: null }),
          confirmUnpay: () => {
            if (!on) { set({ unpayId: null }); return; }
            const next = { ...paid };
            delete next[ub.id];
            set({ paidAll: { ...paidAll, [mKey]: next }, unpayId: null });
          }
        };
      })(),
      shopMonthLabel: MONTHS[CM] + ' ' + CY,
      hBills: hView === 'bills', hGroc: hView === 'groc', hTrend: hView === 'trend',
      hTrendBg: hView === 'trend' ? '#fff' : 'transparent', showHTrend: () => set({ hView: 'trend' }),
      billMonths,
      trendTitle: MONTHS[mIdx] + ' vs ' + MONTHS[(mIdx + 11) % 12],
      trendChange: monthKeys.includes(pkNow) ? chgText(dNow, totalOf(pkNow)) : 'First month',
      trendColor: !monthKeys.includes(pkNow) || !dNow ? '#4b5563' : (dNow > 0 ? '#b42318' : '#166534'),
      bigName: monthKeys.includes(pkNow) && big && big.d > 0 ? big.b.name : 'None',
      bigAmt: monthKeys.includes(pkNow) && big && big.d > 0 ? '▲ ' + peso(big.d) : (monthKeys.includes(pkNow) ? 'No bill went up' : 'Nothing to compare yet'),
      bigColor: monthKeys.includes(pkNow) && big && big.d > 0 ? '#b42318' : '#4b5563',
      hBillsBg: hView === 'bills' ? '#fff' : 'transparent', hGrocBg: hView === 'groc' ? '#fff' : 'transparent',
      showHBills: () => set({ hView: 'bills' }), showHGroc: () => set({ hView: 'groc' }),
      spendMonths,
      avgSpend: doneMonths.length ? peso(Math.round(doneMonths.reduce((a, x) => a + x.amt, 0) / doneMonths.length)) : peso(0),
      overMonths: doneMonths.filter((x) => x.amt > grocBudget).length + ' of ' + doneMonths.length,
      overMonthsColor: doneMonths.some((x) => x.amt > grocBudget) ? '#b42318' : '#166534',
      monthLabel: MONTHS[mIdx] + ' ' + mYear,
      freshMonth: mOff > 0 && Object.keys(paid).length === 0,
      prevMonth: () => set({ mOff: mOff - 1, billFilter: null }),
      nextMonth: () => set({ mOff: mOff + 1, billFilter: null })
    };
  }
}

window.HouseholdLogic = Component;
