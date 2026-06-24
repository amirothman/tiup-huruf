// Verlet cloth. A cols x rows lattice of point masses joined by distance
// constraints; the top row is pinned (the curtain rod). Gravity always pulls
// down; wind is an external acceleration that pushes harder the further a point
// hangs below the rod, modulated by a travelling wave so the sheet billows
// rather than sliding rigidly.
//
// Positions are kept in DEVICE PIXELS so they map straight onto the canvas.

export class Cloth {
  constructor(cols, rows, spacing, width, height) {
    this.cols = cols;
    this.rows = rows;
    this.spacing = spacing;
    this.rest = spacing;
    this.count = cols * rows;

    this.px = new Float32Array(this.count); // current x
    this.py = new Float32Array(this.count); // current y
    this.ox = new Float32Array(this.count); // previous x
    this.oy = new Float32Array(this.count); // previous y
    this.pinned = new Uint8Array(this.count);

    // Centre the curtain horizontally; hang it from the top.
    const totalW = (cols - 1) * spacing;
    const originX = (width - totalW) / 2 + spacing * 0.0;
    const originY = spacing * 0.5;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = originX + c * spacing;
        const y = originY + r * spacing;
        this.px[i] = this.ox[i] = x;
        this.py[i] = this.oy[i] = y;
      }
    }
    // Pin the entire top row to the rod.
    for (let c = 0; c < cols; c++) this.pinned[c] = 1;

    this.gravity = 2100; // px/s^2 (scaled by user gravity factor at step time)
    this.drag = 0.992; // velocity retention per step (air resistance)
    this.iterations = 3; // constraint relaxation passes
  }

  /**
   * Advance one fixed step.
   * @param dt        seconds (fixed, e.g. 1/60)
   * @param wind      {x, y} acceleration in px/s^2
   * @param time      seconds since start (drives turbulence)
   * @param gravityK  user gravity multiplier
   */
  step(dt, wind, time, gravityK) {
    const { cols, rows, px, py, ox, oy, pinned, drag } = this;
    const dt2 = dt * dt;
    const g = this.gravity * gravityK;
    const wx = wind.x;
    const wy = wind.y;
    const invRows = 1 / Math.max(1, rows - 1);

    // --- integrate with per-point forces ---
    for (let r = 0; r < rows; r++) {
      const depth = r * invRows; // 0 at rod, 1 at the hem
      // The hem catches far more wind than the pinned top.
      const windDepth = 0.12 + 0.88 * depth;
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (pinned[i]) continue;

        // Travelling wave across the sheet so gusts ripple, not shove.
        const wave =
          0.6 +
          0.4 * Math.sin(c * 0.45 + r * 0.22 + time * 3.0) +
          0.18 * Math.sin(c * 0.13 - time * 1.7);
        // A whisper of ambient breeze keeps it alive at rest.
        const ambient = Math.sin(time * 0.6 + r * 0.3 + c * 0.05) * 26 * depth;

        const ax = (wx * wave + ambient) * windDepth;
        const ay = wy * wave * windDepth + g;

        const x = px[i];
        const y = py[i];
        const nx = x + (x - ox[i]) * drag + ax * dt2;
        const ny = y + (y - oy[i]) * drag + ay * dt2;
        ox[i] = x;
        oy[i] = y;
        px[i] = nx;
        py[i] = ny;
      }
    }

    // --- satisfy distance constraints (structural: right + down neighbours) ---
    const rest = this.rest;
    for (let it = 0; it < this.iterations; it++) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          if (c + 1 < cols) this._solve(i, i + 1, rest);
          if (r + 1 < rows) this._solve(i, i + cols, rest);
        }
      }
    }
  }

  _solve(a, b, rest) {
    const { px, py, pinned } = this;
    let dx = px[b] - px[a];
    let dy = py[b] - py[a];
    let d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) d = 1e-6;
    // Resist stretch fully but only gently push back on compression so the
    // sheet can bunch up into folds instead of acting like a rigid grid.
    const stiff = d > rest ? 1.0 : 0.4;
    const diff = (((d - rest) / d) * 0.5) * stiff;
    const ox = dx * diff;
    const oy = dy * diff;
    const pa = pinned[a];
    const pb = pinned[b];
    if (pa && pb) return;
    if (!pa && !pb) {
      px[a] += ox; py[a] += oy;
      px[b] -= ox; py[b] -= oy;
    } else if (pa) {
      px[b] -= ox * 2; py[b] -= oy * 2;
    } else {
      px[a] += ox * 2; py[a] += oy * 2;
    }
  }
}
