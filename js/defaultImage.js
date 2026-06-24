// A procedural "first light" image so the curtain has something to weave before
// the user uploads anything. A soft moon, a few stars and the title — chosen for
// a wide tonal range so the ASCII gradient reads well.

export function makeDefaultImage(size = 1024) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");

  // night sky
  const sky = ctx.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, "#0a1430");
  sky.addColorStop(0.55, "#13243f");
  sky.addColorStop(1, "#243a4a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size, size);

  // stars (deterministic — no Math.random so the default never shifts)
  ctx.fillStyle = "rgba(220,235,255,0.9)";
  let seed = 1337;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 140; i++) {
    const x = rnd() * size;
    const y = rnd() * size * 0.7;
    const r = rnd() * 1.6 + 0.3;
    ctx.globalAlpha = 0.3 + rnd() * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // moon with a soft halo
  const mx = size * 0.68;
  const my = size * 0.3;
  const mr = size * 0.16;
  const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3.2);
  halo.addColorStop(0, "rgba(255,245,220,0.55)");
  halo.addColorStop(1, "rgba(255,245,220,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const moon = ctx.createRadialGradient(
    mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr
  );
  moon.addColorStop(0, "#fffdf2");
  moon.addColorStop(0.7, "#f2e6c4");
  moon.addColorStop(1, "#cdb98c");
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();

  // rolling hills, lighter at the crest so the ramp picks them up
  for (const [yBase, col, amp] of [
    [0.74, "#16302a", 0.05],
    [0.83, "#0f241f", 0.07],
    [0.92, "#0a1916", 0.04],
  ]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, size);
    for (let x = 0; x <= size; x += 8) {
      const y = size * yBase + Math.sin(x / size * Math.PI * 3 + yBase * 9) * size * amp;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(size, size);
    ctx.closePath();
    ctx.fill();
  }

  // title
  ctx.fillStyle = "rgba(180,255,210,0.92)";
  ctx.font = `bold ${Math.floor(size * 0.11)}px "Courier New", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(108,240,168,0.8)";
  ctx.shadowBlur = size * 0.03;
  ctx.fillText("tiup", size * 0.32, size * 0.4);
  ctx.fillText("huruf", size * 0.32, size * 0.52);
  ctx.shadowBlur = 0;

  return c;
}
