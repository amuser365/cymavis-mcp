import {
  FLUID_DT,
  fluidDrivers,
  fluidColours,
  type FluidPreset,
  type FluidPush,
  type FluidSettings,
} from '@/lib/fluid-lab';
import { FLUID_FRAGMENT, FLUID_VERTEX } from './fluid-shaders';

interface Field {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  size: number;
}
type Pair = [Field, Field];
type Uniforms = Record<string, number | number[]>;

/** Original MAC-grid GPU solver. Boundaries wrap on a unit square; no wall/obstacle model. */
export class FluidGPU {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  readonly n: number;
  readonly dyeN: number;
  steps = 0;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private fields: Field[] = [];
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private programs = new Map<number, { program: WebGLProgram; uniforms: Map<string, WebGLUniformLocation | null> }>();
  private velocity!: Pair;
  private dye!: Pair;
  private pressure!: Pair;
  private divergence!: Field;
  private rhs!: Field;
  private dead = false;

  constructor(n: number, dyeN = n, canvas = document.createElement('canvas')) {
    if (!Number.isInteger(n) || n < 16 || n > 256) throw new Error('Invalid fluid grid');
    if (!Number.isInteger(dyeN) || dyeN < 16 || dyeN > 512) throw new Error('Invalid dye grid');
    this.n = n;
    this.dyeN = dyeN;
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    try {
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Float render targets unavailable');
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      this.velocity = [this.field(), this.field()];
      this.dye = [this.field(dyeN), this.field(dyeN)];
      this.pressure = [this.field(), this.field()];
      this.divergence = this.field();
      this.rhs = this.field();
      for (const f of this.fields) this.run(0, f);
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Float field setup failed');
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  private link(mode: number) {
    const gl = this.gl;
    const shaders: WebGLShader[] = [];
    const p = gl.createProgram();
    if (!p) throw new Error('Cannot allocate fluid program');
    try {
      for (const [kind, source] of [
        [gl.VERTEX_SHADER, FLUID_VERTEX],
        [gl.FRAGMENT_SHADER, FLUID_FRAGMENT],
      ] as const) {
        const s = gl.createShader(kind);
        if (!s) throw new Error('Cannot allocate fluid shader');
        shaders.push(s);
        // Specialise each operation and keep its texture inputs and uniforms explicit.
        gl.shaderSource(s, source.replace('uniform int mode;', `const int mode = ${mode};`));
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
          throw new Error(gl.getShaderInfoLog(s) || 'Fluid shader compilation');
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'Fluid shader link');
      return p;
    } catch (e) {
      gl.deleteProgram(p);
      throw e;
    } finally {
      for (const s of shaders) gl.deleteShader(s);
    }
  }

  private field(size = this.n): Field {
    const gl = this.gl;
    const texture = gl.createTexture(),
      fbo = gl.createFramebuffer();
    if (!texture || !fbo) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(fbo);
      throw new Error('Fluid allocation failed');
    }
    const field = { texture, fbo, size };
    this.fields.push(field);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, size, size, 0, gl.RGBA, gl.FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error('Float framebuffer incomplete');
    return field;
  }

  private loc(name: string) {
    if (!this.uniforms.has(name)) this.uniforms.set(name, this.gl.getUniformLocation(this.program!, name));
    return this.uniforms.get(name)!;
  }

  private run(mode: number, target: Field | null, inputs: Field[] = [], values: Uniforms = {}) {
    if (this.dead) return;
    const gl = this.gl;
    let pass = this.programs.get(mode);
    if (!pass) {
      pass = { program: this.link(mode), uniforms: new Map() };
      this.programs.set(mode, pass);
    }
    this.program = pass.program;
    this.uniforms = pass.uniforms;
    gl.bindVertexArray(this.vao);
    gl.useProgram(this.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null);
    gl.viewport(0, 0, target ? target.size : this.canvas.width, target ? target.size : this.canvas.height);
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, inputs[i]?.texture ?? null);
      gl.uniform1i(this.loc(['a', 'b', 'c'][i]), i);
    }
    gl.uniform1f(this.loc('n'), this.n);
    gl.uniform1f(this.loc('m'), target?.size ?? this.canvas.width);
    for (const [key, value] of Object.entries(values)) {
      const loc = this.loc(key);
      if (typeof value === 'number') {
        if (key === 'view') gl.uniform1i(loc, value);
        else gl.uniform1f(loc, value);
      } else if (value.length === 2) gl.uniform2fv(loc, value);
      else if (value.length === 3) gl.uniform3fv(loc, value);
      else gl.uniform4fv(loc, value);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  private swap(pair: Pair) {
    [pair[0], pair[1]] = [pair[1], pair[0]];
  }

  reset(preset: FluidPreset) {
    for (const f of this.fields) this.run(0, f);
    this.steps = 0;
    if (preset === 'still') return; // Clear, motionless water: only strokes and pushes move it.
    const data = new Float32Array(this.n * this.n * 4),
      dye = new Float32Array(this.dyeN * this.dyeN * 4);
    const tau = Math.PI * 2;
    for (let y = 0; y < this.n; y++)
      for (let x = 0; x < this.n; x++) {
        const i = (y * this.n + x) * 4,
          px = (x + 0.5) / this.n,
          py = (y + 0.5) / this.n;
        // A smooth divergence-free initial condition sampled on MAC faces.
        const k = preset === 'turn' ? 1 : 2,
          amp = preset === 'turn' ? 0.2 : 0.055;
        data[i] = amp * Math.sin((tau * k * (x + 1)) / this.n) * Math.cos(tau * k * py);
        data[i + 1] = -amp * Math.cos(tau * k * px) * Math.sin((tau * k * (y + 1)) / this.n);
        if (preset === 'turn') {
          data[i] = amp * Math.cos((tau * (x + 1)) / this.n) * Math.sin(tau * py);
          data[i + 1] = -amp * Math.sin(tau * px) * Math.cos((tau * (y + 1)) / this.n);
        }
      }
    for (let y = 0; y < this.dyeN; y++)
      for (let x = 0; x < this.dyeN; x++) {
        const i = (y * this.dyeN + x) * 4,
          px = (x + 0.5) / this.dyeN,
          py = (y + 0.5) / this.dyeN;
        if (preset === 'turn') {
          const r = Math.hypot(px - 0.5, py - 0.5),
            a = Math.atan2(py - 0.5, px - 0.5);
          const ring = Math.exp(-(((r - 0.24) / 0.023) ** 2)) * 0.75;
          dye[i] = ring * (0.5 + 0.5 * Math.sin(a * 2));
          dye[i + 1] = ring * (0.5 - 0.5 * Math.sin(a * 2));
        } else {
          for (let c = 0; c < 2; c++) {
            // Passive initial ribbons are visible before the two drivers begin.
            const wave =
              preset === 'meeting'
                ? 0.5 + (c ? -1 : 1) * 0.18 * Math.tanh((px - 0.5) * 7)
                : (c ? 0.67 : 0.33) + 0.075 * Math.sin(tau * px + c * Math.PI);
            const thickness = preset === 'meeting' ? 0.024 : 0.018;
            dye[i + c] =
              0.8 * Math.exp(-((py - wave) ** 2 / (thickness * thickness))) * Math.exp(-(((px - 0.5) / 0.43) ** 6));
          }
        }
      }
    this.upload(this.velocity[0], data);
    this.upload(this.dye[0], dye);
  }

  private upload(field: Field, data: Float32Array) {
    if (data.length !== field.size * field.size * 4) throw new Error('Invalid fluid field length');
    this.gl.bindTexture(this.gl.TEXTURE_2D, field.texture);
    this.gl.texSubImage2D(this.gl.TEXTURE_2D, 0, 0, 0, field.size, field.size, this.gl.RGBA, this.gl.FLOAT, data);
  }

  push(p: FluidPush) {
    const values = { push: [p.x, p.y, p.dx, p.dy], ink: [p.radius, p.dye, p.colour ? 0 : 1, 0] };
    if (p.dx !== 0 || p.dy !== 0) {
      this.run(1, this.velocity[1], [this.velocity[0]], values);
      this.swap(this.velocity);
    }
    this.run(2, this.dye[1], [this.dye[0]], values);
    this.swap(this.dye);
  }

  diffuse(viscosity: number, dt: number, iterations = 16) {
    if (viscosity <= 0) return;
    this.run(9, this.rhs, [this.velocity[0]]);
    for (let i = 0; i < iterations; i++) {
      this.run(4, this.velocity[1], [this.velocity[0], this.rhs], { alpha: viscosity * dt * this.n * this.n });
      this.swap(this.velocity);
    }
  }

  project(iterations = 40) {
    this.run(5, this.divergence, [this.velocity[0]]);
    for (let i = 0; i < iterations; i++) {
      this.run(6, this.pressure[1], [this.pressure[0], this.divergence]);
      this.swap(this.pressure);
    }
    this.run(7, this.velocity[1], [this.velocity[0], this.pressure[0]]);
    this.swap(this.velocity);
  }

  step(preset: FluidPreset, settings: FluidSettings, pending: FluidPush[] = []) {
    this.run(3, this.velocity[1], [this.velocity[0]], { dt: FLUID_DT });
    this.swap(this.velocity);
    this.diffuse(settings.viscosity, FLUID_DT);
    for (const p of [...fluidDrivers(preset, this.steps * FLUID_DT, settings), ...pending]) this.push(p);
    this.project();
    this.run(8, this.dye[1], [this.dye[0], this.velocity[0]], { dt: FLUID_DT, alpha: settings.trail });
    this.swap(this.dye);
    this.steps++;
  }

  draw(ctx: CanvasRenderingContext2D, settings: FluidSettings) {
    const size = Math.min(ctx.canvas.width, ctx.canvas.height);
    if (this.canvas.width !== size || this.canvas.height !== size) {
      this.canvas.width = size;
      this.canvas.height = size;
    }
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const colours = fluidColours(settings);
    this.run(10, null, [this.dye[0], this.velocity[0]], {
      res: [size, size],
      colour0: rgb(colours[0]),
      colour1: rgb(colours[1]),
      view: ['ink', 'curl', 'arrows'].indexOf(settings.view),
      exposure: settings.exposure,
      silk: settings.look === 'silk' ? 1 : 0,
    });
    // Copy while the WebGL drawing buffer is valid, including when saving a paused PNG.
    ctx.fillStyle = '#050b13';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(this.canvas, (ctx.canvas.width - size) / 2, (ctx.canvas.height - size) / 2, size, size);
  }

  /** Numeric diagnostics used by the actual-GPU verification harness, never by the frame loop. */
  setVelocity(data: Float32Array) {
    this.upload(this.velocity[0], data);
    for (const f of this.pressure) this.run(0, f);
  }
  readVelocity() {
    return this.read(this.velocity[0]);
  }
  readDye() {
    return this.read(this.dye[0]);
  }
  setDye(data: Float32Array) {
    this.upload(this.dye[0], data);
  }
  private read(field: Field) {
    const data = new Float32Array(field.size * field.size * 4);
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, field.fbo);
    this.gl.readPixels(0, 0, field.size, field.size, this.gl.RGBA, this.gl.FLOAT, data);
    return data;
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    for (const f of this.fields) {
      this.gl.deleteTexture(f.texture);
      this.gl.deleteFramebuffer(f.fbo);
    }
    this.fields = [];
    for (const pass of this.programs.values()) this.gl.deleteProgram(pass.program);
    this.programs.clear();
    this.gl.deleteVertexArray(this.vao);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.canvas.width = this.canvas.height = 1;
  }
}
