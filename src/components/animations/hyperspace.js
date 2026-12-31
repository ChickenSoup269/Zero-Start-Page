/**
 * Hyperspace Effect - Ultra-Smooth 3D Relativistic Warp Drive & Space Tunnel
 * Features 3D perspective projection, silky smooth warp streaks, gentle flight steering,
 * multi-style warp modes (Warp Drive, Cyber Tunnel, Cosmic Vortex), and 60-144+ FPS performance.
 */

export class HyperspaceEffect {
  /**
   * @param {string|HTMLCanvasElement} canvasId
   * @param {string|Object} [colorOrOptions="#00e5ff"]
   * @param {Object} [options={}]
   */
  constructor(canvasId, colorOrOptions = "#00e5ff", options = {}) {
    this.canvas =
      typeof canvasId === "string"
        ? document.getElementById(canvasId)
        : canvasId
    if (!this.canvas) return

    let opts = {}
    if (typeof colorOrOptions === "object" && colorOrOptions !== null) {
      opts = colorOrOptions
    } else {
      opts = {
        color: colorOrOptions || "#00e5ff",
        ...options,
      }
    }

    this.ctx = this.canvas.getContext("2d", { alpha: true })
    this.active = false
    this.animationId = null
    this.lastTime = 0
    this.time = 0

    // Configuration
    this.color = opts.color || "#00e5ff"
    this.speed = typeof opts.speed === "number" ? Math.max(0.1, Math.min(8.0, opts.speed)) : 1.8
    this.numStars = typeof opts.count === "number" ? Math.max(300, Math.min(2500, opts.count)) : 1100
    this.style = opts.style || "warpDrive" // "warpDrive", "cyberTunnel", "vortexHole"
    this.transparent = !!opts.transparent

    this.maxZ = 2000
    this.fov = 340
    this.stars = []

    // Performance budget
    this.baseNumStars = this.numStars
    this.densityScale = 1.0
    this.speedScale = 1.0
    this.targetFps = 60
    this.fpsInterval = null
    this._lastFrameTime = performance.now()

    this._updateRgb(this.color)

    this._resizeHandler = () => this.resize()
    window.addEventListener("resize", this._resizeHandler)

    this.resize()
  }

  _updateRgb(hex) {
    if (!hex || typeof hex !== "string" || !hex.startsWith("#") || hex.length < 7) {
      hex = "#00e5ff"
    }
    const r = parseInt(hex.slice(1, 3), 16) || 0
    const g = parseInt(hex.slice(3, 5), 16) || 229
    const b = parseInt(hex.slice(5, 7), 16) || 255
    this._rgb = { r, g, b }
    this._rgbStr = `${r}, ${g}, ${b}`
  }

  updateColor(color) {
    this.color = color
    this._updateRgb(color)
  }

  setSpeed(speed) {
    this.speed = Math.max(0.1, Math.min(8.0, Number(speed) || 1.8))
  }

  setStarCount(count) {
    this.numStars = Math.max(300, Math.min(2500, Number(count) || 1100))
    this.baseNumStars = this.numStars
    this.initStars()
  }

  setPerformanceBudget(profile) {
    if (!profile) return
    this.densityScale = profile.densityScale ?? 1.0
    this.speedScale = profile.speedScale ?? 1.0
    this.targetFps = profile.targetFps ?? 60
    this.fpsInterval = this.targetFps < 60 ? 1000 / this.targetFps : null

    this.numStars = Math.max(150, Math.round((this.baseNumStars || 1100) * this.densityScale))
    if (this.active) {
      this.initStars()
    }
  }

  setStyle(style) {
    this.style = style || "warpDrive"
  }

  setTransparent(transparent) {
    this.transparent = !!transparent
  }

  resize() {
    if (!this.canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.width = window.innerWidth
    this.height = window.innerHeight

    this.canvas.width = Math.floor(this.width * dpr)
    this.canvas.height = Math.floor(this.height * dpr)
    this.canvas.style.width = `${this.width}px`
    this.canvas.style.height = `${this.height}px`

    this.ctx.setTransform(1, 0, 0, 1, 0, 0)
    this.ctx.scale(dpr, dpr)

    this.centerX = this.width / 2
    this.centerY = this.height / 2
    this.initStars()
  }

  _initSingleStar(star = {}, randomZ = true) {
    const angle = Math.random() * Math.PI * 2
    const spread = Math.max(this.width, this.height) * 1.5
    const radius = Math.pow(Math.random(), 0.6) * spread + 20
    const z = randomZ ? Math.random() * this.maxZ : this.maxZ + Math.random() * 80

    // Randomize star trail variations:
    // ~12% super radiant hyper beams (vệt sáng dài nổi bật như vệt sao băng / hyperspace warp)
    // ~20% medium-long streaks
    // ~68% standard warp streaks
    const roll = Math.random()
    let tailMultiplier = 1.0
    let isLongTrail = false
    let isHyperBeam = false
    let extraSize = 1.0

    if (roll > 0.88) {
      isHyperBeam = true
      isLongTrail = true
      tailMultiplier = 3.6 + Math.random() * 2.8 // 3.6x to 6.4x tail length!
      extraSize = 1.45 + Math.random() * 0.4
    } else if (roll > 0.68) {
      isLongTrail = true
      tailMultiplier = 1.8 + Math.random() * 1.2 // 1.8x to 3.0x tail length
      extraSize = 1.15 + Math.random() * 0.25
    } else {
      tailMultiplier = 0.85 + Math.random() * 0.45 // 0.85x to 1.3x
      extraSize = 1.0
    }

    star.x = Math.cos(angle) * radius
    star.y = Math.sin(angle) * radius
    star.z = z
    star.prevZ = z
    star.size = (Math.random() * 1.3 + 0.7) * extraSize
    star.speedMultiplier = isHyperBeam
      ? (Math.random() * 0.35 + 1.15)
      : (Math.random() * 0.3 + 0.85)
    star.angle = angle
    star.radius = radius
    star.brightness = isHyperBeam
      ? (Math.random() * 0.2 + 0.85)
      : (Math.random() * 0.35 + 0.65)
    star.tailMultiplier = tailMultiplier
    star.isHyperBeam = isHyperBeam
    star.isLongTrail = isLongTrail

    return star
  }

  initStars() {
    this.stars = []
    for (let i = 0; i < this.numStars; i++) {
      this.stars.push(this._initSingleStar({}, true))
    }
  }

  start() {
    if (this.active) return
    this.active = true
    this.lastTime = performance.now()
    this.canvas.style.display = "block"
    if (!this._visibilityHandler) {
      this._visibilityHandler = () => {
        if (!this.active) return
        if (document.hidden) {
          if (this.animationId) {
            cancelAnimationFrame(this.animationId)
            this.animationId = null
          }
        } else if (!this.animationId) {
          const now = performance.now()
          this.lastTime = now
          this._lastFrameTime = now
          this.animate(now)
        }
      }
      document.addEventListener("visibilitychange", this._visibilityHandler)
    }
    if (!document.hidden) this.animate(this.lastTime)
  }

  stop() {
    this.active = false
    if (this.animationId) {
      cancelAnimationFrame(this.animationId)
      this.animationId = null
    }
    if (this._visibilityHandler) {
      document.removeEventListener("visibilitychange", this._visibilityHandler)
      this._visibilityHandler = null
    }
    if (this.ctx && this.canvas) {
      this.ctx.clearRect(0, 0, this.width, this.height)
    }
    this.canvas.style.display = "none"
  }

  destroy() {
    this.stop()
    window.removeEventListener("resize", this._resizeHandler)
    this.stars = []
  }

  animate(currentTime = 0) {
    if (!this.active) return
    if (document.hidden) {
      this.animationId = null
      return
    }
    this.animationId = requestAnimationFrame((t) => this.animate(t))

    if (this.fpsInterval) {
      if (currentTime - this._lastFrameTime < this.fpsInterval) return
      this._lastFrameTime = currentTime - ((currentTime - this._lastFrameTime) % this.fpsInterval)
    }

    const elapsed = currentTime - this.lastTime
    if (elapsed < 1) return
    const dt = Math.min(elapsed / 16.67, 3.0) * (this.speedScale || 1.0) // Normalize to 60fps
    this.lastTime = currentTime

    this.time += 0.005 * dt

    const ctx = this.ctx
    const W = this.width
    const H = this.height
    const cx = this.centerX
    const cy = this.centerY

    // Background Rendering
    if (this.transparent) {
      ctx.clearRect(0, 0, W, H)
    } else {
      // Cosmic Deep Void Gradient with central warp radiance
      const bgGrad = ctx.createRadialGradient(
        cx,
        cy,
        20,
        cx,
        cy,
        Math.max(W, H) * 0.85,
      )
      bgGrad.addColorStop(0, `rgba(${Math.round(this._rgb.r * 0.1)}, ${Math.round(this._rgb.g * 0.1)}, ${Math.round(this._rgb.b * 0.14)}, 0.95)`)
      bgGrad.addColorStop(0.5, "rgba(2, 4, 10, 0.95)")
      bgGrad.addColorStop(1, "rgba(1, 2, 4, 0.98)")
      ctx.fillStyle = bgGrad
      ctx.fillRect(0, 0, W, H)
    }

    // Central Warp Singularity Glow
    this._drawCentralGlow(cx, cy)

    // Render Mode Specific Visuals
    if (this.style === "cyberTunnel") {
      this._drawCyberTunnel(cx, cy, dt)
    } else if (this.style === "vortexHole") {
      this._drawVortexOverlay(cx, cy, dt)
    }

    // Render 3D Relativistic Warp Starfield
    this._drawWarpStars(cx, cy, dt)
  }

  _drawCentralGlow(cx, cy) {
    const ctx = this.ctx
    ctx.save()
    ctx.globalCompositeOperation = "lighter"

    const pulse = 1 + Math.sin(this.time * 2) * 0.08
    const glowRadius = Math.min(this.width, this.height) * 0.18 * pulse

    const glowGrad = ctx.createRadialGradient(
      cx,
      cy,
      0,
      cx,
      cy,
      glowRadius,
    )
    glowGrad.addColorStop(0, `rgba(255, 255, 255, 0.35)`)
    glowGrad.addColorStop(0.25, `rgba(${this._rgbStr}, 0.2)`)
    glowGrad.addColorStop(0.65, `rgba(${this._rgbStr}, 0.05)`)
    glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)")

    ctx.fillStyle = glowGrad
    ctx.beginPath()
    ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2)
    ctx.fill()

    ctx.restore()
  }

  _drawCyberTunnel(cx, cy, dt) {
    const ctx = this.ctx
    ctx.save()
    ctx.globalCompositeOperation = "lighter"

    const time = this.time
    const speed = this.speed * 1.4
    const sides = 6 // Hexagonal Cyber Tunnel
    const ringSpacing = 160
    const tunnelRadius = 480

    // Draw concentric 3D Hexagon rings moving towards camera
    for (let z = this.maxZ; z > 40; z -= ringSpacing) {
      const curZ = z - ((time * speed * 20) % ringSpacing)
      if (curZ <= 30) continue

      const scale = this.fov / curZ
      const r = tunnelRadius * scale
      const alpha = Math.min(0.7, (1 - curZ / this.maxZ) * 0.5)

      ctx.strokeStyle = `rgba(${this._rgbStr}, ${alpha})`
      ctx.lineWidth = Math.max(1, scale * 3.0)

      // Hexagonal vertices
      ctx.beginPath()
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + this.time * 0.1
        const px = cx + Math.cos(a) * r
        const py = cy + Math.sin(a) * r
        if (s === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.stroke()
    }

    // 3D Longitudinal Grid Beams from center to screen boundaries
    const numBeams = 6
    const beamDist = Math.max(this.width, this.height) * 1.2
    for (let b = 0; b < numBeams; b++) {
      const a = (b / numBeams) * Math.PI * 2 + this.time * 0.1
      ctx.beginPath()
      ctx.strokeStyle = `rgba(${this._rgbStr}, 0.12)`
      ctx.lineWidth = 1.0
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.cos(a) * beamDist, cy + Math.sin(a) * beamDist)
      ctx.stroke()
    }

    ctx.restore()
  }

  _drawVortexOverlay(cx, cy, dt) {
    const ctx = this.ctx
    ctx.save()
    ctx.globalCompositeOperation = "lighter"

    const arms = 3
    const maxRadius = Math.max(this.width, this.height) * 0.75
    const rotSpeed = this.time * 0.25

    for (let i = 0; i < arms; i++) {
      const baseAngle = (i / arms) * Math.PI * 2 + rotSpeed
      ctx.beginPath()
      ctx.strokeStyle = `rgba(${this._rgbStr}, 0.12)`
      ctx.lineWidth = 2.0

      for (let r = 20; r < maxRadius; r += 16) {
        const spiralAngle = baseAngle + Math.log(r * 0.05) * 1.6
        const x = cx + Math.cos(spiralAngle) * r
        const y = cy + Math.sin(spiralAngle) * r
        if (r === 20) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }

    ctx.restore()
  }

  _drawWarpStars(cx, cy, dt) {
    const ctx = this.ctx
    const fov = this.fov
    const maxZ = this.maxZ
    const speedFactor = this.speed * 1.4 * dt
    const isVortex = this.style === "vortexHole"

    // Base streak response tuned to speed with smooth acceleration
    const baseStreak = (2.2 + this.speed * 1.8) * dt

    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    ctx.lineCap = "round"

    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i]

      // Gentle vortex swirl
      if (isVortex) {
        const angularVel = (0.003 * (1 + ((maxZ - star.z) / maxZ) * 1.5)) * dt
        star.angle += angularVel
        star.x = Math.cos(star.angle) * star.radius
        star.y = Math.sin(star.angle) * star.radius
      }

      star.prevZ = star.z
      star.z -= speedFactor * star.speedMultiplier

      // Reset star when passing behind camera with randomized properties and spawn depth
      if (star.z <= 2) {
        this._initSingleStar(star, false)
      }

      // Relativistic 3D perspective projection
      const k = fov / star.z
      const px = cx + star.x * k
      const py = cy + star.y * k

      // Calculate streak tail in 3D space with random tail multiplier and depth boost
      const depthBoost = 1 + ((maxZ - star.z) / 450) * 1.6
      const tailDelta = baseStreak * star.speedMultiplier * (star.tailMultiplier || 1.0) * depthBoost
      const tailZ = Math.min(maxZ, star.z + tailDelta)
      const prevK = fov / tailZ

      let prevPx, prevPy
      if (isVortex) {
        // Curve the tail slightly along the vortex swirl path
        const tailAngle = star.angle - (0.003 * (1 + ((maxZ - star.z) / maxZ) * 1.5)) * (tailDelta / Math.max(1, speedFactor))
        prevPx = cx + Math.cos(tailAngle) * star.radius * prevK
        prevPy = cy + Math.sin(tailAngle) * star.radius * prevK
      } else {
        prevPx = cx + star.x * prevK
        prevPy = cy + star.y * prevK
      }

      // Check visibility bounds for both head and tail to prevent abrupt clipping
      const minX = Math.min(px, prevPx)
      const maxX = Math.max(px, prevPx)
      const minY = Math.min(py, prevPy)
      const maxY = Math.max(py, prevPy)

      if (maxX < -60 || minX > this.width + 60 || maxY < -60 || minY > this.height + 60) {
        continue
      }

      // Smooth depth fading (fade in from deep void, fade out close to viewer)
      const proximity = 1 - star.z / maxZ
      let depthFade = 1.0
      if (star.z > maxZ * 0.75) {
        depthFade = (maxZ - star.z) / (maxZ * 0.25)
      } else if (star.z < 50) {
        depthFade = star.z / 50
      }

      const alpha = Math.min(1, Math.max(0.04, proximity * 1.15 * star.brightness * depthFade))
      const lineWidth = Math.max(0.8, Math.min(star.isHyperBeam ? 4.2 : 3.2, k * star.size * 1.15))

      // Draw Warp Streak Gradient
      const grad = ctx.createLinearGradient(prevPx, prevPy, px, py)
      if (star.isHyperBeam) {
        // High-energy radiant beam with incandescent core
        grad.addColorStop(0, `rgba(${this._rgbStr}, 0)`)
        grad.addColorStop(0.3, `rgba(${this._rgbStr}, ${alpha * 0.4})`)
        grad.addColorStop(0.75, `rgba(${this._rgbStr}, ${alpha * 0.85})`)
        grad.addColorStop(1, `rgba(255, 255, 255, ${Math.min(1, alpha * 1.25)})`)
      } else if (star.isLongTrail) {
        // Medium-long streak
        grad.addColorStop(0, `rgba(${this._rgbStr}, 0)`)
        grad.addColorStop(0.5, `rgba(${this._rgbStr}, ${alpha * 0.6})`)
        grad.addColorStop(1, `rgba(255, 255, 255, ${alpha})`)
      } else {
        // Standard streak
        grad.addColorStop(0, `rgba(${this._rgbStr}, 0)`)
        grad.addColorStop(0.65, `rgba(${this._rgbStr}, ${alpha * 0.7})`)
        grad.addColorStop(1, `rgba(255, 255, 255, ${alpha})`)
      }

      ctx.strokeStyle = grad
      ctx.lineWidth = lineWidth
      ctx.beginPath()
      ctx.moveTo(prevPx, prevPy)
      ctx.lineTo(px, py)
      ctx.stroke()

      // Star head pinpoint flare
      if (proximity > 0.32 && depthFade > 0.2) {
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.95})`
        ctx.beginPath()
        ctx.arc(px, py, lineWidth * 0.6, 0, Math.PI * 2)
        ctx.fill()

        // Radiant halo for hyper beam stars
        if (star.isHyperBeam && proximity > 0.38) {
          const glowR = lineWidth * 2.2
          const flareGrad = ctx.createRadialGradient(px, py, 0, px, py, glowR)
          flareGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.7})`)
          flareGrad.addColorStop(0.45, `rgba(${this._rgbStr}, ${alpha * 0.3})`)
          flareGrad.addColorStop(1, `rgba(${this._rgbStr}, 0)`)
          ctx.fillStyle = flareGrad
          ctx.beginPath()
          ctx.arc(px, py, glowR, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    ctx.restore()
  }
}


