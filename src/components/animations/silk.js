export class SilkEffect {
  constructor(canvasId, options = {}) {
    const origCanvas = document.getElementById(canvasId)
    this.canvasWrapper = origCanvas ? origCanvas.parentElement : document.body

    const existing = document.querySelector(".silk-webgl-canvas")
    if (existing) existing.remove()

    this.canvas = document.createElement("canvas")
    this.canvas.className = "silk-webgl-canvas"
    this.canvas.style.position = "fixed"
    this.canvas.style.inset = "0"
    this.canvas.style.zIndex = "-4"
    this.canvas.style.pointerEvents = "none"
    this.canvas.style.display = "none"
    this.canvasWrapper.appendChild(this.canvas)

    this.gl =
      this.canvas.getContext("webgl", {
        alpha: true,
        antialias: false,
        powerPreference: "low-power",
      }) ||
      this.canvas.getContext("experimental-webgl", {
        alpha: true,
        antialias: false,
        powerPreference: "low-power",
      })

    if (!this.gl) {
      console.warn("SilkEffect: WebGL not supported")
      return
    }

    this.active = false

    this.speed = options.speed !== undefined ? options.speed : 5.0
    this.scale = options.scale !== undefined ? options.scale : 1.0
    this.color = options.color || "#7B7481"
    this.noiseIntensity =
      options.noiseIntensity !== undefined ? options.noiseIntensity : 1.5
    this.rotation = options.rotation !== undefined ? options.rotation : 0.0

    this.time = 0
    this.speedScale = 1.0
    this.dprScale = 1.0
    this.targetFps = 60
    this.fpsInterval = null
    this._lastFrameTime = performance.now()
    this._vertShader = null
    this._fragShader = null
    this._buffer = null

    this._resizeHandler = () => this.resize()
    this._visibilityHandler = () => {
      if (!this.active) return
      if (document.hidden) {
        if (this._animId) {
          cancelAnimationFrame(this._animId)
          this._animId = null
        }
      } else if (!this._animId) {
        this.lastTime = performance.now()
        this._lastFrameTime = this.lastTime
        this._animate()
      }
    }
    window.addEventListener("resize", this._resizeHandler)
    document.addEventListener("visibilitychange", this._visibilityHandler)

    this._initWebGL()
    this.resize()
  }

  _hexToRgbForm(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
    return m
      ? [
          parseInt(m[1], 16) / 255,
          parseInt(m[2], 16) / 255,
          parseInt(m[3], 16) / 255,
        ]
      : [0.48, 0.45, 0.5]
  }

  _initWebGL() {
    if (!this.gl) return
    const gl = this.gl

    const vert = `
      attribute vec2 position;
      varying vec2 vUv;
      void main() {
        vUv = position * 0.5 + 0.5;
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `

    const frag = `
      precision mediump float;

      varying vec2 vUv;

      uniform float uTime;
      uniform vec3  uColor;
      uniform float uSpeed;
      uniform float uScale;
      uniform float uRotation;
      uniform float uNoiseIntensity;

      float noise(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
      }

      float smoothNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = noise(i);
        float b = noise(i + vec2(1.0, 0.0));
        float c = noise(i + vec2(0.0, 1.0));
        float d = noise(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * smoothNoise(p);
          p *= 2.1;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float c = cos(uRotation * 0.01745);
        float s = sin(uRotation * 0.01745);
        vec2 uv = (vUv - 0.5) * 2.0;
        uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);
        uv *= uScale;
        
        float t = uTime * uSpeed * 0.05;
        
        // Silk movement logic
        vec2 p = uv;
        float n1 = fbm(p + t * 0.2);
        float n2 = fbm(p - t * 0.1 + n1 * 0.5);
        
        float pattern = fbm(p + vec2(n1, n2) * uNoiseIntensity);
        
        // Sophisticated color mapping
        vec3 baseColor = uColor;
        vec3 highlight = mix(baseColor, vec3(1.0), 0.4);
        vec3 shadow = baseColor * 0.4;
        
        // Add subtle hue shift for depth
        vec3 depthCol = mix(shadow, vec3(baseColor.r * 0.7, baseColor.g * 0.8, baseColor.b * 1.1), 0.15);
        
        vec3 finalCol = mix(depthCol, highlight, pattern);
        
        // Add sheen
        float sheen = pow(pattern, 3.5) * 0.5;
        finalCol += sheen;
        
        // Dithering to prevent banding
        finalCol -= noise(gl_FragCoord.xy) * 0.015;
        
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `

    const createShader = (type, source) => {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(shader))
        gl.deleteShader(shader)
        return null
      }
      return shader
    }

    const vertShader = createShader(gl.VERTEX_SHADER, vert)
    const fragShader = createShader(gl.FRAGMENT_SHADER, frag)
    this._vertShader = vertShader
    this._fragShader = fragShader

    this.program = gl.createProgram()
    gl.attachShader(this.program, vertShader)
    gl.attachShader(this.program, fragShader)
    gl.linkProgram(this.program)

    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(this.program))
      return
    }

    this._buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this._buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )

    this.positionLocation = gl.getAttribLocation(this.program, "position")

    this.uniforms = {
      uTime: gl.getUniformLocation(this.program, "uTime"),
      uColor: gl.getUniformLocation(this.program, "uColor"),
      uSpeed: gl.getUniformLocation(this.program, "uSpeed"),
      uScale: gl.getUniformLocation(this.program, "uScale"),
      uRotation: gl.getUniformLocation(this.program, "uRotation"),
      uNoiseIntensity: gl.getUniformLocation(this.program, "uNoiseIntensity"),
    }
  }

  resize() {
    if (!this.canvas || !this.gl) return
    const dpr = (Math.min(window.devicePixelRatio, 1.6) || 1) * (this.dprScale || 1.0)
    this.canvas.width = Math.floor(window.innerWidth * dpr)
    this.canvas.height = Math.floor(window.innerHeight * dpr)
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height)
  }

  setPerformanceBudget(profile) {
    if (!profile) return
    this.speedScale = profile.speedScale ?? 1.0
    this.targetFps = profile.targetFps ?? 60
    this.fpsInterval = this.targetFps < 60 ? 1000 / this.targetFps : null
    if (profile.level) {
      this.dprScale = profile.level === "low" ? 0.65 : profile.level === "battery" ? 0.85 : 1.0
      if (this.gl) this.resize()
    }
  }

  updateParam(key, value) {
    if (this[key] !== undefined) {
      this[key] = value
    }
  }

  setOptions(options) {
    if (options.color !== undefined) this.color = options.color
    if (options.speed !== undefined) this.speed = options.speed
    if (options.scale !== undefined) this.scale = options.scale
    if (options.noise !== undefined) this.noiseIntensity = options.noise
    if (options.rotation !== undefined) this.rotation = options.rotation
  }

  start() {
    if (this.active) return
    this.active = true
    this.canvas.style.display = "block"
    this.lastTime = performance.now()
    this._animate()
  }

  stop() {
    this.active = false
    if (this._animId) {
      cancelAnimationFrame(this._animId)
      this._animId = null
    }
    this.canvas.style.display = "none"
  }

  destroy() {
    this.stop()
    if (this._resizeHandler) {
      window.removeEventListener("resize", this._resizeHandler)
      this._resizeHandler = null
    }
    if (this._visibilityHandler) {
      document.removeEventListener("visibilitychange", this._visibilityHandler)
      this._visibilityHandler = null
    }
    if (this.gl) {
      if (this._buffer) {
        this.gl.deleteBuffer(this._buffer)
        this._buffer = null
      }
      if (this.program) {
        this.gl.deleteProgram(this.program)
        this.program = null
      }
      if (this._vertShader) {
        this.gl.deleteShader(this._vertShader)
        this._vertShader = null
      }
      if (this._fragShader) {
        this.gl.deleteShader(this._fragShader)
        this._fragShader = null
      }
      this.gl.getExtension("WEBGL_lose_context")?.loseContext()
      this.gl = null
    }
    if (this.canvas && this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas)
    }
  }

  _animate() {
    if (!this.active || !this.gl) return
    if (document.hidden) {
      this._animId = null
      return
    }
    this._animId = requestAnimationFrame(() => this._animate())

    const now = performance.now()
    if (this.fpsInterval) {
      if (now - this._lastFrameTime < this.fpsInterval) return
      this._lastFrameTime = now - ((now - this._lastFrameTime) % this.fpsInterval)
    }

    const elapsed = now - this.lastTime
    if (elapsed < 16 && !this.fpsInterval) return // Cap at ~60fps
    this.lastTime = now
    this.time += elapsed * (this.speedScale || 1.0)

    const gl = this.gl
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    gl.useProgram(this.program)
    gl.enableVertexAttribArray(this.positionLocation)
    gl.vertexAttribPointer(this.positionLocation, 2, gl.FLOAT, false, 0, 0)

    gl.uniform1f(this.uniforms.uTime, this.time * 0.001)

    const colorRGB = this._hexToRgbForm(this.color)
    gl.uniform3f(this.uniforms.uColor, colorRGB[0], colorRGB[1], colorRGB[2])
    gl.uniform1f(this.uniforms.uSpeed, this.speed)
    gl.uniform1f(this.uniforms.uScale, this.scale)
    gl.uniform1f(this.uniforms.uRotation, this.rotation)
    gl.uniform1f(this.uniforms.uNoiseIntensity, this.noiseIntensity)

    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }
}
