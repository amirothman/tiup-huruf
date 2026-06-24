// Render the ramp's characters once into a texture-atlas grid (white glyphs on
// transparent). The renderer then stamps the right tile per cell. Tiles carry
// transparent padding so neighbours never bleed under linear filtering.

export function buildGlyphAtlas(gl, ramp, { tile = 56 } = {}) {
  const n = ramp.length;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);

  const c = document.createElement("canvas");
  c.width = cols * tile;
  c.height = rows * tile;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Courier, bold, sized to leave a guard band inside each tile.
  ctx.font = `bold ${Math.floor(tile * 0.74)}px "Courier New", "DejaVu Sans Mono", monospace`;

  for (let i = 0; i < n; i++) {
    const ch = ramp[i];
    if (ch === " ") continue; // index 0 stays empty
    const tx = (i % cols) * tile + tile / 2;
    const ty = Math.floor(i / cols) * tile + tile / 2 + tile * 0.04;
    ctx.fillText(ch, tx, ty);
  }

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  return { tex, gridCols: cols, gridRows: rows, count: n };
}
