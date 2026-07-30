import * as THREE from 'three/webgpu'
import {
  abs,
  clamp,
  convertToTexture,
  dot,
  float,
  fract,
  hue,
  length,
  max,
  mix,
  pass,
  saturation,
  screenUV,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js'
import type { Project } from '../store'
import { cameraAt } from '../store'
import { roundedRectGeometry } from './geometry'
import {
  buildEnvTexture,
  paintBackground,
  paintBrowserBar,
  paintPlaceholder,
} from './textures'

const BAR_RATIO = 0.078 // browser chrome height relative to the media height
const CAM_FOV = 50

export type MediaSource = {
  uid: string
  kind: 'image' | 'video'
  aspect: number
  element: HTMLImageElement | HTMLVideoElement
}

// TSL node graphs are dynamically typed; these aliases keep the noise down.
type N = any

export class Engine {
  renderer!: THREE.WebGPURenderer
  backend: 'webgpu' | 'webgl2' = 'webgl2'

  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(CAM_FOV, 16 / 9, 0.01, 40)
  readonly pivot = new THREE.Group()

  bgImage: HTMLImageElement | null = null

  /**
   * Set while an export owns the renderer. The interactive preview loop must
   * not draw during that window or it would overwrite the frame the encoder
   * is about to capture, and reset the camera to the playhead position.
   */
  locked = false

  private post!: N
  private screenGroup = new THREE.Group()
  private mediaMesh!: THREE.Mesh
  private chromeMesh!: THREE.Mesh
  private borderMesh!: THREE.Mesh
  private shadowMesh!: THREE.Mesh

  private mediaMaterial!: THREE.MeshBasicNodeMaterial
  private physicalMaterial!: THREE.MeshPhysicalNodeMaterial
  private ambient = new THREE.AmbientLight(0xffffff, 0)
  private key = new THREE.DirectionalLight(0xffffff, 0)

  private bgCanvas = document.createElement('canvas')
  private bgTexture!: THREE.CanvasTexture
  private barCanvas = document.createElement('canvas')
  private barTexture!: THREE.CanvasTexture
  private placeholderTexture!: THREE.CanvasTexture

  private envTexture: THREE.Texture | null = null
  private envId = ''

  private mediaTexture: THREE.Texture | null = null
  private mediaTextures = new Map<string, THREE.Texture>()
  private currentAspect = 16 / 9

  private u!: Record<string, N>
  private dofEnabled = false
  private size = { w: 1280, h: 720 }
  private disposed = false

  private sigGeometry = ''
  private sigBackground = ''
  private sigBar = ''

  /* ------------------------------------------------------------------ */

  async init(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGPURenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.toneMapping = THREE.NoToneMapping
    await this.renderer.init()

    const backend = this.renderer.backend as N
    this.backend = backend?.isWebGPUBackend ? 'webgpu' : 'webgl2'

    this.scene.background = null
    this.scene.add(this.pivot)
    this.pivot.add(this.camera)
    this.camera.position.set(0, 0, 1.3)

    this.placeholderTexture = makeCanvasTexture(paintPlaceholder)
    this.barTexture = new THREE.CanvasTexture(this.barCanvas)
    this.barTexture.colorSpace = THREE.SRGBColorSpace
    this.bgTexture = new THREE.CanvasTexture(this.bgCanvas)
    this.bgTexture.colorSpace = THREE.SRGBColorSpace

    this.buildMeshes()
    this.buildUniforms()
    this.buildPipeline()

    this.scene.add(this.ambient, this.key)
    this.key.position.set(1.4, 1.8, 2.4)

    return this.backend
  }

  /* ------------------------------------------------------------------ */

  private buildMeshes() {
    this.mediaMaterial = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    this.physicalMaterial = new THREE.MeshPhysicalNodeMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      color: 0x000000,
      roughness: 0.05,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      toneMapped: false,
    })

    this.mediaMesh = new THREE.Mesh(
      roundedRectGeometry(16 / 9, 1, 0.02),
      this.mediaMaterial,
    )

    const chromeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    chromeMat.map = this.barTexture
    this.chromeMesh = new THREE.Mesh(
      roundedRectGeometry(16 / 9, BAR_RATIO, 0.02),
      chromeMat,
    )
    this.chromeMesh.visible = false

    this.borderMesh = new THREE.Mesh(
      roundedRectGeometry(16 / 9, 1, 0.02),
      new THREE.MeshBasicNodeMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    )
    this.borderMesh.visible = false
    this.borderMesh.position.z = -0.0008

    this.shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    )
    this.shadowMesh.visible = false
    this.shadowMesh.position.z = -0.004
    this.shadowMesh.renderOrder = -1

    this.screenGroup.add(
      this.shadowMesh,
      this.borderMesh,
      this.mediaMesh,
      this.chromeMesh,
    )
    this.scene.add(this.screenGroup)
  }

  private buildUniforms() {
    this.u = {
      overlayMode: uniform(0),
      overlayStrength: uniform(0),

      toneOn: uniform(0),
      brightness: uniform(0),
      contrast: uniform(0),
      hueShift: uniform(0),
      satAmount: uniform(0),

      vigOn: uniform(0),
      vigInner: uniform(0.5),
      vigOuter: uniform(1.1),
      vigOpacity: uniform(1),

      grainOn: uniform(0),
      grainOpacity: uniform(0.1),

      abOn: uniform(0),
      abOffset: uniform(0.1),

      time: uniform(0),
      aspect: uniform(16 / 9),

      focusDistance: uniform(0.5),
      focalLength: uniform(0.05),
      bokehScale: uniform(3),

      shadowColor: uniform(new THREE.Color(0x000000)),
      shadowOpacity: uniform(0.25),
      shadowBlur: uniform(0.1),
      shadowExtent: uniform(new THREE.Vector2(0.8, 0.5)),
      shadowRadius: uniform(0.02),

      borderColor: uniform(new THREE.Color(0xffffff)),
      borderOpacity: uniform(0.5),

      opacity: uniform(1),
    }

    this.mediaMaterial.opacityNode = this.u.opacity
    this.physicalMaterial.opacityNode = this.u.opacity

    // Soft rounded-box drop shadow, entirely SDF driven.
    const p = uv().sub(0.5).mul(2) as N
    const b = this.u.shadowExtent
    const r = this.u.shadowRadius
    const q = abs(p).sub(b).add(r) as N
    const d = length(max(q, vec2(0, 0))).sub(r) as N
    const soft = max(this.u.shadowBlur, float(0.002)) as N

    const shadowMat = this.shadowMesh.material as THREE.MeshBasicNodeMaterial
    shadowMat.colorNode = this.u.shadowColor
    shadowMat.opacityNode = smoothstep(soft, soft.negate(), d).mul(
      this.u.shadowOpacity,
    )

    const borderMat = this.borderMesh.material as THREE.MeshBasicNodeMaterial
    borderMat.colorNode = this.u.borderColor
    borderMat.opacityNode = this.u.borderOpacity.mul(this.u.opacity)
  }

  private buildPipeline() {
    const Pipeline = (THREE as N).RenderPipeline ?? (THREE as N).PostProcessing
    if (this.post?.dispose) this.post.dispose()
    this.post = new Pipeline(this.renderer)

    const scenePass = pass(this.scene, this.camera) as N
    const sceneColor = scenePass.getTextureNode('output') as N

    const u = this.u
    const suv = screenUV as N

    const hash2 = (p: N): N =>
      fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453))

    /* ---- background + overlay ---- */
    const bg = texture(this.bgTexture).sample(suv).rgb as N
    const amt = u.overlayStrength.mul(0.01) as N

    const grainLayer = bg.add(
      hash2(suv.mul(vec2(1920, 1080))).sub(0.5).mul(amt.mul(2)),
    ) as N
    const dotGrid = smoothstep(
      float(0.08),
      float(0.16),
      length(fract(suv.mul(vec2(u.aspect.mul(110), 110))).sub(0.5)),
    ).oneMinus() as N
    const dotLayer = bg.add(dotGrid.mul(amt).mul(0.6)) as N

    const overlaid = mix(
      bg,
      mix(grainLayer, dotLayer, step(float(1.5), u.overlayMode)),
      step(float(0.5), u.overlayMode),
    ) as N

    /* ---- composite the scene over the background --------------------
       The scene render target is premultiplied alpha, so this is a plain
       "over". Compositing here (rather than after DoF) keeps the
       background intact: the DoF node returns an opaque image and would
       otherwise discard the scene's alpha channel entirely. */
    const scn = sceneColor.sample(suv) as N
    const composited = vec4(
      overlaid.mul(scn.a.oneMinus()).add(scn.rgb),
      1,
    ) as N

    const base: N = convertToTexture(composited)
    const focused: N = this.dofEnabled
      ? convertToTexture(
          dof(
            base,
            scenePass.getViewZNode(),
            u.focusDistance,
            u.focalLength,
            u.bokehScale,
          ) as N,
        )
      : base

    /* ---- chromatic aberration on the finished frame ---- */
    const dir = suv.sub(0.5) as N
    const abAmt = u.abOffset.mul(0.0022).mul(u.abOn) as N
    const cr = focused.sample(suv.add(dir.mul(abAmt))) as N
    const cg = focused.sample(suv) as N
    const cb = focused.sample(suv.sub(dir.mul(abAmt))) as N
    const frame = vec3(cr.r, cg.g, cb.b) as N

    /* ---- tone / colour ---- */
    const bright = frame.add(u.brightness) as N
    const contrasted = bright.sub(0.5).mul(u.contrast.add(1)).add(0.5) as N
    const hued = hue(contrasted, u.hueShift) as N
    const satd = saturation(hued, u.satAmount.add(1)) as N
    const toned = mix(frame, satd, u.toneOn) as N

    /* ---- vignette ---- */
    const vd = length(suv.sub(0.5)) as N
    const vig = smoothstep(u.vigInner, u.vigOuter, vd).mul(u.vigOpacity) as N
    const vignetted = mix(toned, toned.mul(vig.oneMinus()), u.vigOn) as N

    /* ---- film grain ---- */
    const g = hash2(suv.add(u.time)).sub(0.5).mul(u.grainOpacity).mul(0.35) as N
    const grained = mix(vignetted, vignetted.add(g), u.grainOn) as N

    this.post.outputNode = vec4(clamp(grained, vec3(0), vec3(4)), 1)
    this.post.needsUpdate = true
  }

  /* ------------------------------------------------------------------ */

  setSize(w: number, h: number, pixelRatio = 1) {
    if (this.disposed) return
    this.size = { w, h }
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.u.aspect.value = w / h
    this.sigBackground = ''
  }

  getSize() {
    return { ...this.size }
  }

  /* ------------------------------------------------------------------ */

  registerMedia(src: MediaSource) {
    let tex = this.mediaTextures.get(src.uid)
    if (!tex) {
      tex =
        src.kind === 'video'
          ? new THREE.VideoTexture(src.element as HTMLVideoElement)
          : new THREE.Texture(src.element as HTMLImageElement)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.minFilter = THREE.LinearFilter
      tex.magFilter = THREE.LinearFilter
      tex.generateMipmaps = false
      tex.needsUpdate = true
      this.mediaTextures.set(src.uid, tex)
    }
    return tex
  }

  releaseMedia(uid: string) {
    const t = this.mediaTextures.get(uid)
    if (t) {
      t.dispose()
      this.mediaTextures.delete(uid)
    }
  }

  setActiveMedia(src: MediaSource | null) {
    if (!src) {
      if (this.mediaTexture !== null) this.sigGeometry = ''
      this.mediaTexture = null
      this.currentAspect = 16 / 9
      return
    }
    this.mediaTexture = this.registerMedia(src)
    this.currentAspect = src.aspect || 16 / 9
  }

  setBackgroundImage(img: HTMLImageElement | null) {
    this.bgImage = img
    this.sigBackground = ''
  }

  /* ------------------------------------------------------------------ */

  apply(p: Project) {
    if (this.disposed) return

    const aspect = this.currentAspect
    const activeTex = this.mediaTexture ?? this.placeholderTexture

    const browser = p.frame.style === 'browser'
    const bar = browser ? BAR_RATIO : 0
    const total = 1 + bar
    const radius =
      p.frame.style === 'none' ? 0.0001 : (p.frame.cornerRadius / 100) * 0.42
    const border = (p.frame.borderWidth / 100) * 0.05
    const pad = 0.5

    const sig = `${aspect.toFixed(4)}|${radius.toFixed(4)}|${browser}|${border.toFixed(4)}`
    if (sig !== this.sigGeometry) {
      this.sigGeometry = sig

      this.mediaMesh.geometry.dispose()
      this.mediaMesh.geometry = roundedRectGeometry(aspect, 1, {
        topLeft: browser ? 0.0001 : radius,
        topRight: browser ? 0.0001 : radius,
        bottomLeft: radius,
        bottomRight: radius,
      })
      this.mediaMesh.position.y = total / 2 - bar - 0.5

      this.chromeMesh.visible = browser
      if (browser) {
        this.chromeMesh.geometry.dispose()
        this.chromeMesh.geometry = roundedRectGeometry(aspect, bar, {
          topLeft: radius,
          topRight: radius,
          bottomLeft: 0.0001,
          bottomRight: 0.0001,
        })
        this.chromeMesh.position.y = total / 2 - bar / 2
      }

      this.screenGroup.scale.setScalar(1 / total)

      this.borderMesh.visible = border > 0
      if (border > 0) {
        this.borderMesh.geometry.dispose()
        this.borderMesh.geometry = roundedRectGeometry(
          aspect + border * 2,
          total + border * 2,
          radius + border,
        )
      }
      this.borderMesh.position.y = 0

      this.shadowMesh.geometry.dispose()
      this.shadowMesh.geometry = new THREE.PlaneGeometry(
        aspect + pad * 2,
        total + pad * 2,
      )
      this.u.shadowExtent.value.set(
        aspect / (aspect + pad * 2),
        total / (total + pad * 2),
      )
      this.u.shadowRadius.value = Math.max(
        0.001,
        Math.min(
          radius / (total + pad * 2),
          aspect / (aspect + pad * 2),
          total / (total + pad * 2),
        ),
      )
    }

    /* ---- media material ---- */
    const usePhysical = p.reflections.enabled
    const target = usePhysical ? this.physicalMaterial : this.mediaMaterial
    if (this.mediaMesh.material !== target) this.mediaMesh.material = target

    if (usePhysical) {
      this.physicalMaterial.emissiveNode = texture(activeTex) as N
      this.physicalMaterial.roughness = Math.max(
        0.01,
        p.reflections.roughness / 100,
      )
      this.physicalMaterial.clearcoatRoughness = Math.max(
        0.01,
        p.reflections.roughness / 100,
      )
      this.physicalMaterial.envMapIntensity =
        (p.reflections.reflectivity / 100) * 2.5
      this.physicalMaterial.needsUpdate = true

      if (this.envId !== p.reflections.envId) {
        this.envId = p.reflections.envId
        this.envTexture?.dispose()
        this.envTexture = buildEnvTexture(p.reflections.envId)
      }
      this.scene.environment = this.envTexture
      this.scene.environmentIntensity = 1
      this.scene.environmentRotation.set(
        0,
        (p.reflections.rotation * Math.PI) / 180,
        0,
      )
      this.ambient.intensity = p.reflections.ambientLightStrength / 50
      this.key.intensity = p.reflections.directLightStrength / 50
    } else {
      if (this.mediaMaterial.map !== activeTex) {
        this.mediaMaterial.map = activeTex
        this.mediaMaterial.needsUpdate = true
      }
      this.scene.environment = null
      this.ambient.intensity = 0
      this.key.intensity = 0
    }

    /* ---- browser chrome ---- */
    const barSig = `${p.frame.browserTheme}|${p.frame.browserUrl}`
    if (browser && barSig !== this.sigBar) {
      this.sigBar = barSig
      paintBrowserBar(this.barCanvas, p.frame.browserTheme, p.frame.browserUrl)
      this.barTexture.needsUpdate = true
    }

    /* ---- border ---- */
    const parsed = parseColor(p.frame.borderColor)
    this.u.borderColor.value.setHex(parsed.color)
    this.u.borderOpacity.value = parsed.alpha

    /* ---- shadow ---- */
    this.shadowMesh.visible = p.shadow.enabled && p.shadow.opacity > 0
    if (this.shadowMesh.visible) {
      this.u.shadowColor.value.set(p.shadow.color)
      this.u.shadowOpacity.value = p.shadow.opacity / 100
      this.u.shadowBlur.value = Math.max(0.004, (p.shadow.blur / 100) * 0.25)
      this.shadowMesh.position.x = (p.shadow.x / 100) * 0.8
      this.shadowMesh.position.y = -(p.shadow.y / 100) * 0.8
    }

    /* ---- background ---- */
    const canvasAspect = this.size.w / this.size.h
    const bgSig = [
      p.background.mode,
      p.background.color,
      p.background.gradientId,
      p.background.imageUrl ?? '',
      p.background.imageSize,
      p.background.imagePosition.join(','),
      p.background.imageStrength,
      p.background.blurStrength,
      canvasAspect.toFixed(4),
      this.bgImage?.src ?? '',
    ].join('|')

    if (bgSig !== this.sigBackground) {
      this.sigBackground = bgSig
      paintBackground(this.bgCanvas, {
        mode: p.background.mode,
        color: p.background.color,
        gradientId: p.background.gradientId,
        image: this.bgImage,
        imageSize: p.background.imageSize,
        imagePosition: p.background.imagePosition,
        imageStrength: p.background.imageStrength,
        blurStrength: p.background.blurStrength,
        aspect: canvasAspect,
      })
      this.bgTexture.needsUpdate = true
    }

    this.u.overlayMode.value =
      p.background.overlay === 'noise'
        ? 1
        : p.background.overlay === 'dots'
          ? 2
          : 0
    this.u.overlayStrength.value = p.background.overlayStrength

    /* ---- post effects ---- */
    const e = p.effects
    this.u.toneOn.value = e.toneEnabled ? 1 : 0
    this.u.brightness.value = e.toneBrightness / 200
    this.u.contrast.value = e.toneContrast / 150
    this.u.hueShift.value = (e.toneHue / 100) * Math.PI
    this.u.satAmount.value = e.toneSaturation / 100

    this.u.vigOn.value = e.vignetteEnabled ? 1 : 0
    // screenUV distance runs 0..~0.707, so keep the ramp inside that range
    const inner = 0.14 + (1 - e.vignetteDarkness / 100) * 0.34
    this.u.vigInner.value = inner
    this.u.vigOuter.value = inner + 0.04 + (e.vignetteBlur / 100) * 0.34
    this.u.vigOpacity.value = e.vignetteOpacity / 100

    this.u.grainOn.value = e.noiseEnabled ? 1 : 0
    this.u.grainOpacity.value = e.noiseOpacity / 100

    this.u.abOn.value = e.aberrationEnabled ? 1 : 0
    this.u.abOffset.value = e.aberrationOffset / 10

    // focusDistance is set per frame from the live camera in renderFrame()
    this.u.focalLength.value = 0.02 + (p.dof.focalRadius / 10) * 0.5
    this.u.bokehScale.value = 0.5 + (p.dof.blurStrength / 100) * 6

    if (p.dof.enabled !== this.dofEnabled) {
      this.dofEnabled = p.dof.enabled
      this.buildPipeline()
    }
  }

  /* ------------------------------------------------------------------ */

  /** Position the camera for an absolute timeline position and draw a frame. */
  renderFrame(p: Project, timeMs: number) {
    if (this.disposed) return
    const cam = cameraAt(p, timeMs)

    let sx = 0
    let sy = 0
    if (p.shake.enabled) {
      const freq = 0.6 + (1 - p.shake.smoothness / 100) * 5.4
      const amp = 0.002 + (p.shake.strength / 100) * 0.012
      const t = timeMs / 1000
      const z = 3 * Math.max(0.2, cam.position.z)
      sx = (valueNoise(t * freq) * amp * 3) / z
      sy = (valueNoise(t * freq + 137.13) * amp * 3) / z
    }

    this.pivot.rotation.set(cam.rotation.x, cam.rotation.y, cam.rotation.z)
    this.camera.position.set(
      cam.position.x + sx,
      cam.position.y + sy,
      cam.position.z,
    )
    this.u.opacity.value = cam.opacity
    this.u.time.value = (timeMs % 100000) / 1000
    // The plane sits at the pivot origin, so the local camera z is exactly
    // the distance to it along the look direction.
    this.u.focusDistance.value = Math.max(0.05, cam.position.z)

    if (this.mediaTexture) this.mediaTexture.needsUpdate = true
    this.post.render()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const t of this.mediaTextures.values()) t.dispose()
    this.mediaTextures.clear()
    this.envTexture?.dispose()
    this.bgTexture?.dispose()
    this.barTexture?.dispose()
    this.placeholderTexture?.dispose()
    this.post?.dispose?.()
    this.renderer?.dispose()
  }
}

/* -------------------------------------------------------------------------- */

function makeCanvasTexture(paint: (c: HTMLCanvasElement) => void) {
  const c = document.createElement('canvas')
  paint(c)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function parseColor(v: string) {
  const raw = (v || '#ffffff').replace('#', '')
  if (raw.length === 8) {
    return {
      color: parseInt(raw.slice(0, 6), 16),
      alpha: parseInt(raw.slice(6, 8), 16) / 255,
    }
  }
  return { color: parseInt(raw.slice(0, 6) || '0', 16), alpha: 1 }
}

/** Deterministic smooth 1-D noise so shake is identical in preview and export. */
function valueNoise(x: number) {
  const i = Math.floor(x)
  const f = x - i
  const s = f * f * (3 - 2 * f)
  return h1(i) * (1 - s) + h1(i + 1) * s
}

function h1(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}
