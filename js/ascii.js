// Image -> ASCII grid. For a cols x rows grid we downscale the source (cover-fit,
// undistorted) into exactly that many pixels, then read each pixel's luminance to
// pick a glyph from the ramp, and keep its colour for tinting.

// Two ramps, ordered DARK -> LIGHT-INK. Index 0 is a space (no ink) so dark/empty
// regions of the image simply don't render — the black background reads as shadow.
export const RAMPS = {
  blocky: " .:-=+*#%@",
  fine: " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@",
};

// Reusable offscreen canvas — re-sampling on every resize/upload should not churn
// the GC.
const off = document.createElement("canvas");
const offCtx = off.getContext("2d", { willReadFrequently: true });

/**
 * @returns {{glyph: Uint8Array, rgb: Float32Array, lum: Float32Array, cols, rows}}
 *   glyph[i]  -> index into `ramp`
 *   rgb[i*3]  -> 0..1 colour of that cell (lightly boosted)
 *   lum[i]    -> 0..1 luminance of that cell
 */
export function sampleImage(source, cols, rows, ramp) {
  off.width = cols;
  off.height = rows;
  offCtx.fillStyle = "#000";
  offCtx.fillRect(0, 0, cols, rows);

  const sw = source.width || source.videoWidth;
  const sh = source.height || source.videoHeight;
  // cover-fit: scale so the image fills the grid, crop the overflow, keep aspect
  const scale = Math.max(cols / sw, rows / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  offCtx.imageSmoothingEnabled = true;
  offCtx.drawImage(source, (cols - dw) / 2, (rows - dh) / 2, dw, dh);

  const data = offCtx.getImageData(0, 0, cols, rows).data;
  const n = ramp.length;
  const count = cols * rows;
  const glyph = new Uint8Array(count);
  const rgb = new Float32Array(count * 3);
  const lum = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    let r = data[i * 4] / 255;
    let g = data[i * 4 + 1] / 255;
    let b = data[i * 4 + 2] / 255;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = l;
    glyph[i] = Math.round(l * (n - 1));

    // Gently lift colour so mid-tone glyphs aren't muddy, and nudge toward the
    // glyph's own luminance band so the character is always legible.
    const boost = 1.0 + 0.25 * (1 - l);
    rgb[i * 3] = Math.min(1, r * boost);
    rgb[i * 3 + 1] = Math.min(1, g * boost);
    rgb[i * 3 + 2] = Math.min(1, b * boost);
  }

  return { glyph, rgb, lum, cols, rows };
}

// Turn the sampled colours into per-instance colours for a palette.
//   color   -> the image's own colour
//   green   -> phosphor monochrome scaled by luminance
//   amber   -> amber monochrome scaled by luminance
export function paletteColor(out, j, palette, rgb, i, lum) {
  const l = lum[i];
  if (palette === "green") {
    out[j] = 0.18 + 0.35 * l;
    out[j + 1] = 0.55 + 0.45 * l;
    out[j + 2] = 0.32 + 0.3 * l;
  } else if (palette === "amber") {
    out[j] = 0.65 + 0.35 * l;
    out[j + 1] = 0.42 + 0.42 * l;
    out[j + 2] = 0.12 + 0.18 * l;
  } else {
    // a touch of phosphor glow floor so very dark colour cells still read
    out[j] = Math.max(rgb[i * 3], 0.05 * l);
    out[j + 1] = Math.max(rgb[i * 3 + 1], 0.08 * l);
    out[j + 2] = Math.max(rgb[i * 3 + 2], 0.06 * l);
  }
}
