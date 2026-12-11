// Runs the approved prototype as a real app:
//  - renders the prototype's screen markup (index.html, <template id="screens">) with Preact,
//  - drives it with the prototype's own logic (logic.js),
//  - signs you in with Supabase and keeps the household's data in sync between phones.
import { h, render, Component } from './vendor/preact.module.js';

/* ------------------------------------------------------------------ */
/* 1. Template renderer for the prototype's {{holes}}, <sc-if>, <sc-for> */
/* ------------------------------------------------------------------ */

const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;   // for replacing
const HAS = /\{\{\s*[^}]+?\s*\}\}/;          // for testing (no global state)
const WHOLE = /^\{\{\s*([^}]+?)\s*\}\}$/;

function compile(node) {
  if (node.nodeType === 3) {
    const text = node.nodeValue;
    return { t: 'text', text, dyn: HAS.test(text) };
  }
  if (node.nodeType !== 1) return null;
  const tag = node.tagName.toLowerCase();
  const attrs = [];
  for (const a of node.attributes) {
    if (a.name.startsWith('hint-')) continue;
    attrs.push({ name: a.name, value: a.value });
  }
  const src = tag === 'template' ? node.content : node;
  const kids = [];
  for (const c of src.childNodes) {
    const k = compile(c);
    if (k) kids.push(k);
  }
  return { t: 'el', tag, attrs, kids };
}

function lookup(path, scope) {
  path = path.trim();
  if (path === 'true') return true;
  if (path === 'false') return false;
  if (path === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
  const parts = path.split('.');
  let v = scope;
  for (const p of parts) {
    if (v == null) return undefined;
    v = v[p];
  }
  return v;
}

const str = (v) => (v == null ? '' : String(v));
const fill = (text, scope) => text.replace(HOLE, (_, p) => str(lookup(p, scope)));

function propName(name) {
  if (name.startsWith('on')) return 'on' + name.slice(2).toLowerCase(); // onclick, oninput, onchange
  return name;
}

function build(n, scope, key) {
  if (n.t === 'text') return n.dyn ? fill(n.text, scope) : n.text;
  const get = (name) => (n.attrs.find((a) => a.name === name) || {}).value;
  if (n.tag === 'sc-if') {
    const m = WHOLE.exec(get('value') || '');
    const ok = m ? lookup(m[1], scope) : false;
    return ok ? h('x-frag', { key, style: 'display: contents' }, kids(n, scope)) : null;
  }
  if (n.tag === 'sc-for') {
    const m = WHOLE.exec(get('list') || '');
    const list = (m ? lookup(m[1], scope) : null) || [];
    const as = get('as') || 'item';
    return h('x-frag', { key, style: 'display: contents' },
      list.map((item, i) => {
        const inner = Object.create(scope);
        inner[as] = item;
        inner.$index = i;
        return h('x-frag', { key: i, style: 'display: contents' }, kids(n, inner));
      }));
  }
  const props = { key };
  for (const a of n.attrs) {
    const m = WHOLE.exec(a.value);
    let v;
    if (m) v = lookup(m[1], scope);
    else v = HAS.test(a.value) ? fill(a.value, scope) : a.value;
    const p = propName(a.name);
    if (p === 'disabled' || p === 'checked') v = !!v && v !== 'false';
    props[p] = v;
  }
  return h(n.tag, props, kids(n, scope));
}

function kids(n, scope) {
  return n.kids.map((k, i) => {
    if (k.t === 'text') return k.dyn ? fill(k.text, scope) : k.text;
    return build(k, scope, i);
  });
}

/* ------------------------------------------------------------------ */
/* 2. The DCLogic base the prototype's logic extends                    */
/* ------------------------------------------------------------------ */

// DCLogic itself lives in dclogic.js (it must load before logic.js).

/* ------------------------------------------------------------------ */
/* 3. Supabase: sign-in, household, shared data                         */
/* ------------------------------------------------------------------ */

// Data that belongs to the household (shared by both phones). Everything else
// (which tab is open, list/grid view, the month you are looking at...) stays on this phone.
const SHARED = ['items', 'trips', 'paidAll', 'amounts', 'customBills', 'billEdits', 'shopList', 'shopVals', 'got', 'picked'];

const cfg = window.APP_CONFIG || {};
const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_URL.includes('YOUR-');
const sb = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
const clientId = Math.random().toString(36).slice(2);

const pickShared = (state) => {
  const o = {};
  for (const k of SHARED) if (state[k] !== undefined) o[k] = state[k];
  return o;
};

/* ------------------------------------------------------------------ */
/* 4. Screens                                                           */
/* ------------------------------------------------------------------ */

const tpl = compile(document.getElementById('screens'));
const S = {
  wrap: 'min-height: 100dvh; display: flex; align-items: center; justify-content: center; background: #f7f8fb; padding: 24px; box-sizing: border-box; font-family: Inter, system-ui, sans-serif; color: #111827',
  card: 'width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 14px',
  h1: "margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 30px",
  p: 'margin: 0; font-size: 14px; color: #4b5563; line-height: 1.45',
  label: 'display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600',
  input: 'height: 46px; border-radius: 12px; border: 1px solid #cfd5e2; padding: 0 12px; font: 400 15px Inter, sans-serif; background: #fff',
  btn: 'height: 52px; border-radius: 14px; border: 0; background: #1e3a8a; color: #fff; font: 700 15px Inter, sans-serif; cursor: pointer',
  btn2: 'height: 46px; border-radius: 12px; border: 1px solid #cfd5e2; background: #fff; color: #1e3a8a; font: 600 14px Inter, sans-serif; cursor: pointer',
  err: 'margin: 0; font-size: 13px; color: #b42318',
  ok: 'margin: 0; font-size: 13px; color: #166534',
  brand: 'display: flex; align-items: center; gap: 10px; font-weight: 700; color: #1e3a8a'
};

class App extends Component {
  constructor() {
    super();
    this.state = { phase: configured ? 'loading' : 'setup', msg: '', err: '', busy: false, mode: 'in', email: '', pass: '', code: '' };
    this.logic = null;
    this.saveTimer = null;
    this.lastSaved = '';
  }

  async componentDidMount() {
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    this.session = data.session;
    sb.auth.onAuthStateChange((_e, session) => {
      const was = this.session && this.session.user.id;
      this.session = session;
      if (!session) { this.teardown(); this.setState({ phase: 'signin', err: '', msg: '' }); }
      else if (session.user.id !== was) this.afterSignIn();
    });
    if (this.session) this.afterSignIn(); else this.setState({ phase: 'signin' });
  }

  teardown() {
    if (this.channel) { sb.removeChannel(this.channel); this.channel = null; }
    this.logic = null; this.household = null;
  }

  async afterSignIn() {
    this.setState({ phase: 'loading', err: '' });
    const { data, error } = await sb.from('household_members').select('household_id, households(code)').maybeSingle();
    if (error) return this.setState({ phase: 'error', err: error.message });
    if (!data) return this.setState({ phase: 'household' });
    this.household = { id: data.household_id, code: data.households && data.households.code };
    await this.openHousehold();
  }

  async openHousehold() {
    try { await this.openHouseholdInner(); } catch (e) { this.setState({ phase: 'error', err: String(e && e.message || e) }); }
  }

  async openHouseholdInner() {
    const { data, error } = await sb.from('household_state').select('data').eq('household_id', this.household.id).maybeSingle();
    if (error) return this.setState({ phase: 'error', err: error.message });
    const shared = (data && data.data) || {};
    const L = window.HouseholdLogic;
    this.logic = new L();
    this.logic.state = { ...shared };
    this.lastSaved = JSON.stringify(pickShared(this.logic.state));
    this.logic._host = this;
    this.subscribe();
    this.setState({ phase: 'app' });
  }

  subscribe() {
    if (this.channel) sb.removeChannel(this.channel);
    this.channel = sb.channel('household-' + this.household.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_state', filter: 'household_id=eq.' + this.household.id }, (p) => {
        const row = p.new || {};
        if (!row.data || row.client_id === clientId) return;
        // a change from the other phone: take its shared data, keep this phone's screen state
        const keep = {};
        for (const k of Object.keys(this.logic.state)) if (!SHARED.includes(k)) keep[k] = this.logic.state[k];
        this.logic.state = { ...keep, ...row.data };
        this.lastSaved = JSON.stringify(pickShared(this.logic.state));
        this.forceUpdate();
      })
      .subscribe();
  }

  // called by the logic's setState
  changed(patch) {
    this.forceUpdate();
    if (Object.keys(patch || {}).some((k) => SHARED.includes(k))) this.queueSave();
  }

  queueSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.save(), 600);
  }

  async save() {
    if (!this.logic || !this.household) return;
    const data = pickShared(this.logic.state);
    const json = JSON.stringify(data);
    if (json === this.lastSaved) return;
    this.lastSaved = json;
    const { error } = await sb.from('household_state').upsert({
      household_id: this.household.id, data, client_id: clientId,
      updated_by: this.session.user.id, updated_at: new Date().toISOString()
    });
    if (error) { this.lastSaved = ''; this.saveError = error.message; this.forceUpdate(); }
    else if (this.saveError) { this.saveError = ''; this.forceUpdate(); }
  }

  /* ---- auth actions ---- */
  async submitAuth(e) {
    e.preventDefault();
    const { email, pass, mode } = this.state;
    if (!email || !pass) return this.setState({ err: 'Please type your email and password.' });
    this.setState({ busy: true, err: '', msg: '' });
    if (mode === 'up') {
      const { data, error } = await sb.auth.signUp({ email, password: pass });
      if (error) return this.setState({ busy: false, err: error.message });
      if (!data.session) return this.setState({ busy: false, mode: 'in', msg: 'Account created. Check your email for the confirmation link, then sign in here.' });
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (error) return this.setState({ busy: false, err: error.message });
    }
    this.setState({ busy: false, pass: '' });
  }

  async createHousehold() {
    this.setState({ busy: true, err: '' });
    const { error } = await sb.rpc('create_household');
    this.setState({ busy: false });
    if (error) return this.setState({ err: error.message });
    this.afterSignIn();
  }

  async joinHousehold(e) {
    e.preventDefault();
    const code = (this.state.code || '').trim().toUpperCase();
    if (!code) return this.setState({ err: 'Type the household code.' });
    this.setState({ busy: true, err: '' });
    const { error } = await sb.rpc('join_household', { p_code: code });
    this.setState({ busy: false });
    if (error) return this.setState({ err: /not found/i.test(error.message) ? 'No household with that code. Check it and try again.' : error.message });
    this.afterSignIn();
  }

  signOut() { clearTimeout(this.saveTimer); this.save().finally(() => sb.auth.signOut()); }

  /* ---- render ---- */
  render(_, st) {
    if (st.phase === 'app' && this.logic) {
      const vals = Object.create(null);
      Object.assign(vals, this.logic.renderVals(), {
        acctLine: (this.session.user.email || '') + ' · Household code ' + (this.household.code || '') + (this.saveError ? ' · Not saved: ' + this.saveError : ''),
        signOut: () => this.signOut()
      });
      return h('div', { class: 'app-shell' }, kids(tpl, vals));
    }
    const brand = h('div', { style: S.brand }, h('img', { src: 'icons/icon-192.png', width: 36, height: 36, alt: '', style: 'border-radius: 9px' }), 'Bills & Groceries');
    const wrap = (...c) => h('div', { style: S.wrap }, h('div', { style: S.card }, brand, ...c));
    const err = st.err ? h('p', { style: S.err, role: 'alert' }, st.err) : null;
    const msg = st.msg ? h('p', { style: S.ok, role: 'status' }, st.msg) : null;

    if (st.phase === 'setup') return wrap(
      h('h1', { style: S.h1 }, 'Almost there'),
      h('p', { style: S.p }, 'This copy of the app is not connected to a database yet. Put your Supabase Project URL and anon key in config.js (see README.md), then push again.'));
    if (st.phase === 'loading') return wrap(h('p', { style: S.p }, 'Loading…'));
    if (st.phase === 'error') return wrap(
      h('h1', { style: S.h1 }, 'Something went wrong'), err,
      h('button', { style: S.btn2, onClick: () => this.afterSignIn() }, 'Try again'),
      h('button', { style: S.btn2, onClick: () => sb.auth.signOut() }, 'Sign out'));

    if (st.phase === 'signin') {
      const up = st.mode === 'up';
      return wrap(
        h('h1', { style: S.h1 }, up ? 'Create your account' : 'Sign in'),
        h('p', { style: S.p }, 'You and your wife each use your own email. Both of you see the same bills and groceries.'),
        h('form', { onSubmit: (e) => this.submitAuth(e), style: 'display: flex; flex-direction: column; gap: 14px' },
          h('label', { style: S.label }, 'Email', h('input', { type: 'email', autocomplete: 'email', style: S.input, value: st.email, onInput: (e) => this.setState({ email: e.target.value }) })),
          h('label', { style: S.label }, 'Password', h('input', { type: 'password', autocomplete: up ? 'new-password' : 'current-password', minlength: 6, style: S.input, value: st.pass, onInput: (e) => this.setState({ pass: e.target.value }) })),
          err, msg,
          h('button', { type: 'submit', style: S.btn, disabled: st.busy }, st.busy ? 'Please wait…' : (up ? 'Create account' : 'Sign in'))),
        h('button', { style: S.btn2, onClick: () => this.setState({ mode: up ? 'in' : 'up', err: '', msg: '' }) }, up ? 'I already have an account' : 'Create a new account'));
    }

    if (st.phase === 'household') return wrap(
      h('h1', { style: S.h1 }, 'Your household'),
      h('p', { style: S.p }, 'First person: create the household. You will get a 6-letter code (shown at the bottom of the History tab). Second person: type that code to join and share the same data.'),
      h('button', { style: S.btn, disabled: st.busy, onClick: () => this.createHousehold() }, 'Create a new household'),
      h('form', { onSubmit: (e) => this.joinHousehold(e), style: 'display: flex; flex-direction: column; gap: 10px; margin-top: 8px' },
        h('label', { style: S.label }, 'Or join with a household code', h('input', { style: S.input + '; text-transform: uppercase; letter-spacing: .2em', maxlength: 6, value: st.code, onInput: (e) => this.setState({ code: e.target.value }) })),
        err,
        h('button', { type: 'submit', style: S.btn2, disabled: st.busy }, 'Join household')),
      h('button', { style: 'border: 0; background: none; color: #4b5563; font: 500 13px Inter, sans-serif; cursor: pointer; height: 40px', onClick: () => sb.auth.signOut() }, 'Sign out'));
    return null;
  }
}

render(h(App), document.getElementById('root'));

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
