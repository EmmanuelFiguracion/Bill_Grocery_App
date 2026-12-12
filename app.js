// Runs the approved prototype as a real app:
//  - renders the prototype's screen markup (index.html, <template id="screens">) with Preact,
//  - drives it with the prototype's own logic (logic.js),
//  - signs you in with Firebase and keeps the household's data in sync between phones.
import { h, render, Component } from './vendor/preact.module.js';
import * as fb from './vendor/firebase.js';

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
/* 3. Firebase: sign-in, household, shared data                         */
/* ------------------------------------------------------------------ */

// Data that belongs to the household (shared by both phones). Everything else
// (which tab is open, list/grid view, the month you are looking at...) stays on this phone.
const SHARED = ['items', 'trips', 'paidAll', 'amounts', 'customBills', 'billEdits', 'shopList', 'shopVals', 'got', 'picked', 'medRecords', 'family'];
const WITH_PHOTOS = ['items', 'shopList'];   // lists whose entries can carry a photo (img)

const cfg = (window.APP_CONFIG || {}).firebase || {};
const configured = !!(cfg.apiKey && cfg.projectId && !String(cfg.apiKey).includes('YOUR'));
let auth = null, db = null;
if (configured) {
  const app = fb.initializeApp(cfg);
  auth = fb.getAuth(app);
  db = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache() });
}
const clientId = Math.random().toString(36).slice(2);

// photos are kept as their own small documents (Firestore allows 1 MB per document)
function photoId(dataUrl) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < dataUrl.length; i++) {
    const c = dataUrl.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822507) >>> 0;
  }
  return h1.toString(36) + h2.toString(36) + dataUrl.length.toString(36);
}

// state -> what is saved: shared keys only, photos swapped for "ph:<id>"
function pack(state) {
  const data = {}, photos = {};
  for (const k of SHARED) {
    if (state[k] === undefined) continue;
    data[k] = WITH_PHOTOS.includes(k) && Array.isArray(state[k])
      ? state[k].map((x) => {
          if (x && typeof x.img === 'string' && x.img.startsWith('data:')) {
            const id = photoId(x.img);
            photos[id] = x.img;
            return { ...x, img: 'ph:' + id };
          }
          return x;
        })
      : state[k];
  }
  return { json: JSON.stringify(data), photos };
}

// saved -> state: "ph:<id>" back to the picture
function unpack(json, photoMap) {
  const data = JSON.parse(json || '{}');
  for (const k of WITH_PHOTOS) {
    if (Array.isArray(data[k])) data[k] = data[k].map((x) =>
      x && typeof x.img === 'string' && x.img.startsWith('ph:') ? { ...x, img: photoMap[x.img.slice(3)] || '' } : x);
  }
  return data;
}

function missingPhotos(json, photoMap) {
  const ids = new Set();
  (json.match(/"ph:([a-z0-9]+)"/g) || []).forEach((m) => { const id = m.slice(4, -1); if (!photoMap[id]) ids.add(id); });
  return [...ids];
}

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

const niceError = (e) => {
  const c = (e && e.code) || '';
  const map = {
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'No account with that email yet. Tap "Create a new account".',
    'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/invalid-email': 'That email address does not look right.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': 'No internet connection.',
    'permission-denied': 'Not allowed. Check that the Firestore rules from firestore.rules are published.'
  };
  return map[c] || (e && e.message) || String(e);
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
    this.photoMap = {};
    this.savedPhotos = new Set();
    this.unsubs = [];
  }

  componentDidMount() {
    if (!auth) return;
    fb.onAuthStateChanged(auth, (user) => {
      const was = this.user && this.user.uid;
      this.user = user;
      if (!user) { this.teardown(); this.setState({ phase: 'signin', busy: false }); }
      else if (user.uid !== was) this.afterSignIn();
    });
  }

  teardown() {
    this.unsubs.forEach((u) => u()); this.unsubs = [];
    this.logic = null; this.household = null; this.photoMap = {}; this.savedPhotos = new Set();
  }

  async afterSignIn() {
    this.setState({ phase: 'loading', err: '' });
    try {
      const q = fb.query(fb.collection(db, 'households'), fb.where('members', 'array-contains', this.user.uid), fb.limit(1));
      const snap = await fb.getDocs(q);
      if (snap.empty) return this.setState({ phase: 'household' });
      const d = snap.docs[0];
      this.household = { id: d.id, code: d.data().code };
      await this.openHousehold();
    } catch (e) {
      this.setState({ phase: 'error', err: niceError(e) });
    }
  }

  async openHousehold() {
    const hid = this.household.id;
    const photosSnap = await fb.getDocs(fb.collection(db, 'households', hid, 'photos'));
    photosSnap.forEach((p) => { this.photoMap[p.id] = p.data().d; this.savedPhotos.add(p.id); });
    const st = await fb.getDoc(fb.doc(db, 'households', hid, 'state', 'main'));
    const json = st.exists() ? st.data().json : '{}';
    await this.fetchPhotos(missingPhotos(json, this.photoMap));
    this.logic = new window.HouseholdLogic();
    this.logic.state = unpack(json, this.photoMap);
    this.lastSaved = pack(this.logic.state).json;
    this.logic._host = this;
    this.listen();
    this.setState({ phase: 'app' });
  }

  async fetchPhotos(ids) {
    const hid = this.household.id;
    await Promise.all(ids.map(async (id) => {
      const p = await fb.getDoc(fb.doc(db, 'households', hid, 'photos', id));
      if (p.exists()) { this.photoMap[id] = p.data().d; this.savedPhotos.add(id); }
    }));
  }

  listen() {
    const hid = this.household.id;
    this.unsubs.push(fb.onSnapshot(fb.doc(db, 'households', hid, 'state', 'main'), async (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      const d = snap.data();
      if (d.clientId === clientId || d.json === this.lastSaved) return;
      // a change from the other phone: take its shared data, keep this phone's screen state
      await this.fetchPhotos(missingPhotos(d.json, this.photoMap));
      if (!this.logic) return;
      const keep = {};
      for (const k of Object.keys(this.logic.state)) if (!SHARED.includes(k)) keep[k] = this.logic.state[k];
      this.logic.state = { ...keep, ...unpack(d.json, this.photoMap) };
      this.lastSaved = d.json;
      this.forceUpdate();
    }, (e) => { this.saveError = niceError(e); this.forceUpdate(); }));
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
    const hid = this.household.id;
    const { json, photos } = pack(this.logic.state);
    if (json === this.lastSaved) return;
    this.lastSaved = json;
    try {
      // new photos first, so the other phone can always find them
      for (const [id, d] of Object.entries(photos)) {
        if (this.savedPhotos.has(id)) continue;
        await fb.setDoc(fb.doc(db, 'households', hid, 'photos', id), { d });
        this.savedPhotos.add(id); this.photoMap[id] = d;
      }
      await fb.setDoc(fb.doc(db, 'households', hid, 'state', 'main'), {
        json, clientId, updatedBy: this.user.uid, updatedAt: fb.serverTimestamp()
      });
      if (this.saveError) { this.saveError = ''; this.forceUpdate(); }
    } catch (e) {
      this.lastSaved = ''; this.saveError = niceError(e); this.forceUpdate();
    }
  }

  /* ---- account actions ---- */
  async submitAuth(e) {
    e.preventDefault();
    const { email, pass, mode } = this.state;
    if (!email || !pass) return this.setState({ err: 'Please type your email and password.' });
    this.setState({ busy: true, err: '', msg: '' });
    try {
      if (mode === 'up') await fb.createUserWithEmailAndPassword(auth, email.trim(), pass);
      else await fb.signInWithEmailAndPassword(auth, email.trim(), pass);
      this.setState({ busy: false, pass: '' });
    } catch (er) {
      this.setState({ busy: false, err: niceError(er) });
    }
  }

  async resetPassword() {
    const email = (this.state.email || '').trim();
    if (!email) return this.setState({ err: 'Type your email above first, then tap "Forgot password?".', msg: '' });
    this.setState({ busy: true, err: '', msg: '' });
    try {
      await fb.sendPasswordResetEmail(auth, email);
      this.setState({ busy: false, msg: 'If ' + email + ' has an account, a password reset link is on its way. Check your inbox (and Spam), set a new password, then sign in here.' });
    } catch (e) {
      this.setState({ busy: false, err: niceError(e) });
    }
  }

  async createHousehold() {
    this.setState({ busy: true, err: '' });
    try {
      let code;
      for (let i = 0; i < 5; i++) {
        code = newCode();
        if (!(await fb.getDoc(fb.doc(db, 'codes', code))).exists()) break;
      }
      const hRef = fb.doc(fb.collection(db, 'households'));
      const b = fb.writeBatch(db);
      b.set(hRef, { code, members: [this.user.uid], createdAt: fb.serverTimestamp() });
      b.set(fb.doc(db, 'codes', code), { householdId: hRef.id });
      b.set(fb.doc(db, 'households', hRef.id, 'state', 'main'), { json: '{}', clientId, updatedBy: this.user.uid, updatedAt: fb.serverTimestamp() });
      await b.commit();
      this.setState({ busy: false });
      this.afterSignIn();
    } catch (e) {
      this.setState({ busy: false, err: niceError(e) });
    }
  }

  async joinHousehold(e) {
    e.preventDefault();
    const code = (this.state.code || '').trim().toUpperCase();
    if (!code) return this.setState({ err: 'Type the household code.' });
    this.setState({ busy: true, err: '' });
    try {
      const c = await fb.getDoc(fb.doc(db, 'codes', code));
      if (!c.exists()) return this.setState({ busy: false, err: 'No household with that code. Check it and try again.' });
      await fb.updateDoc(fb.doc(db, 'households', c.data().householdId), { members: fb.arrayUnion(this.user.uid) });
      this.setState({ busy: false });
      this.afterSignIn();
    } catch (er) {
      this.setState({ busy: false, err: niceError(er) });
    }
  }

  signOut() {
    clearTimeout(this.saveTimer);
    this.save().finally(() => fb.signOut(auth));
  }

  /* ---- render ---- */
  render(_, st) {
    if (st.phase === 'app' && this.logic) {
      const vals = Object.create(null);
      Object.assign(vals, this.logic.renderVals(), {
        acctLine: (this.user.email || '') + ' · Household code ' + (this.household.code || '') + (this.saveError ? ' · Not saved: ' + this.saveError : ''),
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
      h('p', { style: S.p }, 'This copy of the app is not connected to Firebase yet. Put your firebaseConfig in config.js (see README.md), then push again.'));
    if (st.phase === 'loading') return wrap(h('p', { style: S.p }, 'Loading…'));
    if (st.phase === 'error') return wrap(
      h('h1', { style: S.h1 }, 'Something went wrong'), err,
      h('button', { style: S.btn2, onClick: () => this.afterSignIn() }, 'Try again'),
      h('button', { style: S.btn2, onClick: () => fb.signOut(auth) }, 'Sign out'));

    if (st.phase === 'signin') {
      const up = st.mode === 'up';
      return wrap(
        h('h1', { style: S.h1 }, up ? 'Create your account' : 'Sign in'),
        h('p', { style: S.p }, 'You and your wife each use your own email. Both of you see the same bills and groceries. This phone stays signed in.'),
        h('form', { onSubmit: (e) => this.submitAuth(e), style: 'display: flex; flex-direction: column; gap: 14px' },
          h('label', { style: S.label }, 'Email', h('input', { type: 'email', autocomplete: 'email', style: S.input, value: st.email, onInput: (e) => this.setState({ email: e.target.value }) })),
          h('label', { style: S.label }, 'Password', h('input', { type: 'password', autocomplete: up ? 'new-password' : 'current-password', minlength: 6, style: S.input, value: st.pass, onInput: (e) => this.setState({ pass: e.target.value }) })),
          err, msg,
          h('button', { type: 'submit', style: S.btn, disabled: st.busy }, st.busy ? 'Please wait…' : (up ? 'Create account' : 'Sign in'))),
        up ? null : h('button', { type: 'button', disabled: st.busy, onClick: () => this.resetPassword(), style: 'align-self: flex-end; height: 40px; border: 0; background: none; color: #1e3a8a; font: 600 14px Inter, sans-serif; cursor: pointer; padding: 0' }, 'Forgot password?'),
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
      h('button', { style: 'border: 0; background: none; color: #4b5563; font: 500 13px Inter, sans-serif; cursor: pointer; height: 40px', onClick: () => fb.signOut(auth) }, 'Sign out'));
    return null;
  }
}

render(h(App), document.getElementById('root'));

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
