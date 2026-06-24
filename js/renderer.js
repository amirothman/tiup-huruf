// WebGL2 instanced renderer. One unit quad, drawn once per visible cell via
// instancing — so the whole curtain is a single draw call no matter how many
// thousands of characters it holds. Per instance: a position (updated every
// frame from the cloth), a glyph index and a colour (both static until rebuild).

const VERT = `#version 300 es
precision highp float;

layout(location=0) in vec2 a_corner;  // unit quad, -0.5..0.5
layout(location=1) in vec2 a_offset;  // cell centre in device px (dynamic)
layout(location=2) in float a_glyph;  // tile index in the atlas
layout(location=3) in vec3 a_color;   // tint

uniform vec2 u_resolution;            // canvas size in device px
uniform float u_cell;                 // glyph box size in device px
uniform vec2 u_atlasGrid;             // atlas tiles (cols, rows)

out vec2 v_uv;
out vec3 v_color;

void main() {
  vec2 pos = a_offset + a_corner * u_cell;
  vec2 clip = (pos / u_resolution) * 2.0 - 1.0;
  clip.y = -clip.y;                   // device px is y-down; clip is y-up
  gl_Position = vec4(clip, 0.0, 1.0);

  // Pick the tile. a_corner.x/.y run -0.5..0.5 -> local 0..1.
  vec2 local = a_corner + 0.5;
  float gx = mod(a_glyph, u_atlasGrid.x);
  float gy = floor(a_glyph / u_atlasGrid.x);
  v_uv = (vec2(gx, gy) + local) / u_atlasGrid;
  v_color = a_color;
}`;

const FRAG = `#version 300 es
precision highp float;

in vec2 v_uv;
in vec3 v_color;
uniform sampler2D u_atlas;
out vec4 fragColor;

void main() {
  float ink = texture(u_atlas, v_uv).a;   // glyph coverage
  if (ink < 0.02) discard;
  fragColor = vec4(v_color, ink);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error("shader: " + gl.getShaderInfoLog(s));
  }
  return s;
}

export class Renderer {
  constructor(gl) {
    this.gl = gl;
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error("link: " + gl.getProgramInfoLog(prog));
    }
    this.prog = prog;
    this.u_resolution = gl.getUniformLocation(prog, "u_resolution");
    this.u_cell = gl.getUniformLocation(prog, "u_cell");
    this.u_atlasGrid = gl.getUniformLocation(prog, "u_atlasGrid");
    this.u_atlas = gl.getUniformLocation(prog, "u_atlas");

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    // unit quad (two triangles)
    const quad = new Float32Array([
      -0.5, -0.5, 0.5, -0.5, 0.5, 0.5,
      -0.5, -0.5, 0.5, 0.5, -0.5, 0.5,
    ]);
    this.quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.offsetBuf = gl.createBuffer();
    this.glyphBuf = gl.createBuffer();
    this.colorBuf = gl.createBuffer();
    gl.bindVertexArray(null);

    this.count = 0;
    this.atlas = null;

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  setAtlas(atlas) {
    if (this.atlas && this.atlas.tex) this.gl.deleteTexture(this.atlas.tex);
    this.atlas = atlas;
  }

  // Static per-instance data, set once per rebuild.
  setInstances(glyph, color, count, offsets) {
    const gl = this.gl;
    this.count = count;
    gl.bindVertexArray(this.vao);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.offsetBuf);
    gl.bufferData(gl.ARRAY_BUFFER, offsets, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(1, 1);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.glyphBuf);
    gl.bufferData(gl.ARRAY_BUFFER, glyph, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(2, 1);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.colorBuf);
    gl.bufferData(gl.ARRAY_BUFFER, color, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(3, 1);

    gl.bindVertexArray(null);
  }

  // Per-frame: stream the fresh positions in.
  updateOffsets(offsets) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.offsetBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, offsets);
  }

  render(width, height, cell) {
    const gl = this.gl;
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.count || !this.atlas) return;

    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.u_resolution, width, height);
    gl.uniform1f(this.u_cell, cell);
    gl.uniform2f(this.u_atlasGrid, this.atlas.gridCols, this.atlas.gridRows);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas.tex);
    gl.uniform1i(this.u_atlas, 0);

    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.count);
    gl.bindVertexArray(null);
  }
}
