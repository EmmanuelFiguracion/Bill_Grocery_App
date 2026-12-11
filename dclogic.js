// The small base class the prototype's logic is written against (state + setState).
window.DCLogic = class DCLogic {
  constructor() { this.props = {}; this.state = {}; this._host = null; }
  setState(patch) {
    const p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = { ...this.state, ...p };
    if (this._host) this._host.changed(p);
  }
  forceUpdate() { if (this._host) this._host.changed({}); }
};
var DCLogic = window.DCLogic;
