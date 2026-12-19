// Keyboard + touch pad. Directions: arrows / WASD / on-screen stick. A = Space, Z, Enter, J or a click. B = X, Shift, K.
const A_KEYS = [' ', 'z', 'enter', 'j'], B_KEYS = ['x', 'shift', 'k'];
export class Input {
  constructor(canvas) {
    this.keys = {}; this.edges = {}; this.stick = { x: 0, y: 0 }; this.btn = { a: false, b: false }; this.canvas = canvas;
    this._kd = (e) => { const k = e.key.toLowerCase(); if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault(); if (e.repeat) return; this.keys[k] = true; if (A_KEYS.includes(k)) this.edges.a = true; if (B_KEYS.includes(k)) this.edges.b = true; if (k === 'escape' || k === 'p') this.edges.pause = true; };
    this._ku = (e) => { this.keys[e.key.toLowerCase()] = false; };
    this._click = (e) => { if (e.pointerType === 'mouse') this.edges.a = true; };
    addEventListener('keydown', this._kd); addEventListener('keyup', this._ku); canvas.addEventListener('pointerdown', this._click);
    const pad = document.getElementById('dpad'), nub = pad && pad.querySelector('i');
    if (pad) {
      const set = (e) => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick = l < 0.22 ? { x: 0, y: 0 } : { x, y: -y }; if (nub) nub.style.transform = `translate(${x * 34}px, ${y * 34}px)`; };
      const clear = () => { this.stick = { x: 0, y: 0 }; if (nub) nub.style.transform = ''; };
      pad.onpointerdown = (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); set(e); }; pad.onpointermove = (e) => { if (e.buttons || e.pointerType === 'touch') set(e); }; pad.onpointerup = clear; pad.onpointercancel = clear;
      for (const n of ['a', 'b']) { const el = document.getElementById('btn' + n.toUpperCase()); if (!el) continue; el.onpointerdown = (e) => { e.preventDefault(); this.btn[n] = true; this.edges[n] = true; }; el.onpointerup = el.onpointercancel = el.onpointerleave = () => { this.btn[n] = false; }; }
    }
  }
  axis() {
    const k = this.keys; let x = (k.arrowright || k.d ? 1 : 0) - (k.arrowleft || k.a ? 1 : 0), y = (k.arrowup || k.w ? 1 : 0) - (k.arrowdown || k.s ? 1 : 0);
    if (!x && !y) { x = this.stick.x; y = this.stick.y; }
    return { x, y };
  }
  hit(n) { const v = !!this.edges[n]; this.edges[n] = false; return v; }
  held(n) { return this.btn[n] || (n === 'a' ? A_KEYS : B_KEYS).some((k) => this.keys[k]); }
  flush() { this.edges = {}; }
  destroy() { removeEventListener('keydown', this._kd); removeEventListener('keyup', this._ku); this.canvas.removeEventListener('pointerdown', this._click); }
}
