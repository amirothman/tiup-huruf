// Wind derived from pointer motion. Direction = the way the finger/mouse is
// travelling; strength = how aggressive (fast) that motion is. A flick delivers
// an impulse that then decays, so the curtain swings and settles on its own.

export class Wind {
  constructor() {
    this.x = 0; // current acceleration applied to the cloth (px/s^2)
    this.y = 0;
    this.sensitivity = 1; // user "wind force" multiplier
    this._lastX = 0;
    this._lastY = 0;
    this._lastT = 0;
    this._active = false;
    this.strength = 0; // 0..1, for the HUD
  }

  start(x, y, t) {
    this._lastX = x;
    this._lastY = y;
    this._lastT = t;
    this._active = true;
  }

  // x, y in DEVICE pixels; t in ms.
  move(x, y, t) {
    if (!this._active) {
      this.start(x, y, t);
      return;
    }
    const dtMs = Math.max(8, t - this._lastT); // clamp to avoid spikes
    const vx = ((x - this._lastX) / dtMs) * 1000; // px/s
    const vy = ((y - this._lastY) / dtMs) * 1000;
    this._lastX = x;
    this._lastY = y;
    this._lastT = t;

    // Pointer velocity -> wind acceleration. The square-ish response makes a hard
    // swipe dramatically stronger than a lazy drag ("how aggressive the movement").
    const gain = 9 * this.sensitivity;
    const speed = Math.hypot(vx, vy);
    const boost = 1 + Math.min(2.5, speed / 1600); // extra kick for fast flicks
    let ax = vx * gain * boost;
    let ay = vy * gain * boost;

    // Clamp so a violent flick can't blow the sheet to infinity.
    const MAX = 90000;
    const mag = Math.hypot(ax, ay);
    if (mag > MAX) {
      ax = (ax / mag) * MAX;
      ay = (ay / mag) * MAX;
    }
    // Blend toward the new gust (some inertia, but responsive).
    this.x = this.x * 0.4 + ax * 0.6;
    this.y = this.y * 0.4 + ay * 0.6;
  }

  end() {
    this._active = false;
  }

  // Impulse from the "gust!" button or a tap.
  gust(dirX, dirY, power) {
    const mag = Math.hypot(dirX, dirY) || 1;
    this.x += (dirX / mag) * power;
    this.y += (dirY / mag) * power;
  }

  // Called every frame: ease the gust back toward calm.
  decay() {
    this.x *= 0.9;
    this.y *= 0.9;
    if (Math.abs(this.x) < 1) this.x = 0;
    if (Math.abs(this.y) < 1) this.y = 0;
    this.strength = Math.min(1, Math.hypot(this.x, this.y) / 40000);
  }
}
