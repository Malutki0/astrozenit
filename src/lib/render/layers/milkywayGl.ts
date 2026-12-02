/*
 * Droga Mleczna na karcie graficznej.
 *
 * Wersja w JavaScripcie liczy pas piksel po pikselu w buforze o obniżonej rozdzielczości,
 * bo pełny ekran kosztowałby kilkadziesiąt milisekund na klatkę. Tu ten sam rachunek
 * wykonuje shader dla każdego piksela ekranu osobno, w ułamku milisekundy. Dzięki temu:
 *
 * - obraz ma pełną rozdzielczość ekranu także w ruchu, a nie tylko po zatrzymaniu,
 * - teksturę próbkuje sprzęt, z mipmapami i filtrowaniem anizotropowym, więc przy
 *   oddaleniu nic nie migocze, a przy przybliżeniu nic nie robi się kwadratowe,
 * - można użyć pełnej panoramy ESO, 6000 na 3000 pikseli, której nie dałoby się
 *   przeliczać w JavaScripcie na każdej klatce.
 *
 * Tak rysują niebo planetaria i popularne aplikacje astronomiczne. Gdy WebGL2 nie działa,
 * renderer wraca do wersji w JavaScripcie (milkyway.ts).
 *
 * Gotowy obraz trafia na główne płótno przez drawImage w trybie rozjaśniania, tak samo
 * jak bufor z wersji w JavaScripcie. Kopia z płótna WebGL do płótna 2D w tym samym
 * zadaniu jest dozwolona bez preserveDrawingBuffer i odbywa się na karcie graficznej.
 */

const VERTEX = `#version 300 es
in vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

/*
 * Odwrócony rzut stereograficzny, ten sam co SkyProjection.unproject, potem obrót
 * do układu galaktycznego i położenie w panoramie.
 *
 * Szew panoramy: na długości galaktycznej 180 stopni współrzędna pozioma przeskakuje
 * z jedynki na zero. Pochodne liczone przez kartę na tym przeskoku są ogromne i karta
 * wybrałaby najmniejszą mipmapę, czyli wzdłuż szwu biegłaby rozmyta linia. Liczymy więc
 * pochodne dla dwóch wersji współrzędnej, przesuniętych o pół obrazu, i bierzemy
 * mniejszą. Szew jednej wersji nigdy nie leży tam, gdzie szew drugiej.
 */
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uCenter;
uniform float uScale;
uniform float uHeight;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uGal0;
uniform vec3 uGal1;
uniform vec3 uGal2;
uniform float uStrength;
out vec4 outColor;

const float PI = 3.141592653589793;

void main() {
  float sx = gl_FragCoord.x;
  float sy = uHeight - gl_FragCoord.y;
  vec2 p = vec2(sx - uCenter.x, uCenter.y - sy) / uScale;
  float r = length(p);
  vec3 dir = uForward;
  if (r > 1e-9) {
    float theta = 2.0 * atan(r * 0.5);
    vec2 d = p / r;
    dir = cos(theta) * uForward + sin(theta) * (d.x * uRight + d.y * uUp);
  }
  vec3 g = vec3(dot(uGal0, dir), dot(uGal1, dir), dot(uGal2, dir));
  float lon = atan(g.y, g.x);
  float lat = asin(clamp(g.z, -1.0, 1.0));
  float u = 0.5 - lon / (2.0 * PI);
  float v = 0.5 - lat / PI;

  float uA = fract(u);
  float uB = fract(u + 0.5) - 0.5;
  float dxA = dFdx(uA);
  float dyA = dFdy(uA);
  float dxB = dFdx(uB);
  float dyB = dFdy(uB);
  bool useA = abs(dxA) + abs(dyA) <= abs(dxB) + abs(dyB);
  vec2 ddx = vec2(useA ? dxA : dxB, dFdx(v));
  vec2 ddy = vec2(useA ? dyA : dyB, dFdy(v));

  vec3 c = textureGrad(uTex, vec2(uA, v), ddx, ddy).rgb;
  outColor = vec4(c * uStrength, 1.0);
}
`;

export interface MilkyWayGlFrame {
  width: number;
  height: number;
  cx: number;
  cy: number;
  scale: number;
  forward: [number, number, number];
  right: [number, number, number];
  up: [number, number, number];
  /** Obrót z układu horyzontalnego do galaktycznego, wierszami, jak w milkyway.ts. */
  matrix: Float64Array;
  strength: number;
}

export class MilkyWayGl {
  readonly canvas: HTMLCanvasElement;
  readonly maxTextureSize: number;
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private texture: WebGLTexture | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private lost = false;
  textureWidth = 0;

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, program: WebGLProgram) {
    this.canvas = canvas;
    this.gl = gl;
    this.program = program;
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    for (const name of [
      'uTex', 'uCenter', 'uScale', 'uHeight', 'uForward', 'uRight', 'uUp',
      'uGal0', 'uGal1', 'uGal2', 'uStrength',
    ]) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }

    /* Jeden trójkąt pokrywający cały ekran. */
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    /* Utrata kontekstu (np. po uśpieniu karty graficznej): renderer przechodzi
     * wtedy na wersję w JavaScripcie, zamiast rysować pusty pas. */
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.lost = true;
    });
  }

  /** Tworzy warstwę albo zwraca null, gdy przeglądarka nie ma WebGL2. */
  static create(): MilkyWayGl | null {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        powerPreference: 'low-power',
      });
      if (!gl) return null;
      const program = link(gl);
      if (!program) return null;
      return new MilkyWayGl(canvas, gl, program);
    } catch {
      return null;
    }
  }

  get usable(): boolean {
    return !this.lost && !this.gl.isContextLost();
  }

  get hasTexture(): boolean {
    return this.texture !== null;
  }

  /** Wgrywa panoramę na kartę graficzną razem z mipmapami. */
  setTexture(image: HTMLImageElement): boolean {
    const { gl } = this;
    if (!this.usable) return false;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) {
      const max = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, max));
    }
    if (gl.getError() !== gl.NO_ERROR) {
      gl.deleteTexture(texture);
      return false;
    }
    if (this.texture) gl.deleteTexture(this.texture);
    this.texture = texture;
    this.textureWidth = image.naturalWidth;
    return true;
  }

  /** Rysuje pas na własnym płótnie i zwraca je, albo null, gdy się nie da. */
  render(frame: MilkyWayGlFrame): HTMLCanvasElement | null {
    const { gl, canvas, uniforms: un } = this;
    if (!this.usable || !this.texture) return null;
    if (canvas.width !== frame.width || canvas.height !== frame.height) {
      canvas.width = frame.width;
      canvas.height = frame.height;
    }
    gl.viewport(0, 0, frame.width, frame.height);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(un.uTex, 0);
    gl.uniform2f(un.uCenter, frame.cx, frame.cy);
    gl.uniform1f(un.uScale, frame.scale);
    gl.uniform1f(un.uHeight, frame.height);
    gl.uniform3fv(un.uForward, frame.forward);
    gl.uniform3fv(un.uRight, frame.right);
    gl.uniform3fv(un.uUp, frame.up);
    const m = frame.matrix;
    gl.uniform3f(un.uGal0, m[0], m[1], m[2]);
    gl.uniform3f(un.uGal1, m[3], m[4], m[5]);
    gl.uniform3f(un.uGal2, m[6], m[7], m[8]);
    gl.uniform1f(un.uStrength, frame.strength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return gl.getError() === gl.NO_ERROR ? canvas : null;
  }
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('Droga Mleczna: shader się nie skompilował.', gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

function link(gl: WebGL2RenderingContext): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Droga Mleczna: program się nie połączył.', gl.getProgramInfoLog(program));
    return null;
  }
  return program;
}
