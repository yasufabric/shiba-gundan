import { BOSS_REACH, GATE_BODY, LOOK, SCROLL_SPEED, SPAWN_DIST, VIEW_H, VIEW_W } from './config'
import {
  armyCountBox,
  beanOffsets,
  CLEAR_SCORE,
  CLEAR_WORD,
  clearReadout,
  project,
} from './layout'
import { countFontSize, gateLabel, gateTone } from './rules'
import type { SpriteSet } from './sprites'
import type { Bullet, Cat, Drum, Gate, Sim } from './types'

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  kind: 'spark' | 'bit' | 'ring'
  rot: number
}

export interface Flyer {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  rot: number
  spin: number
}

export interface Floater {
  x: number
  y: number
  text: string
  life: number
  max: number
  color: string
}

export interface RenderState {
  sim: Sim
  sprites: SpriteSet
  particles: Particle[]
  flyers: Flyer[]
  floaters: Floater[]
  shake: number
  flash: number
  flashColor: string
  burst: number
  numPop: number
  time: number
  resultAge: number
  recoil: number
  laneVel: number
  title: boolean
  bestStage: number
}

const INK = '#1a1024'
const FONT = '"Dela Gothic One", sans-serif'

interface Fur {
  body: string
  shade: string
  belly: string
  stripe: string
  ear: string
  eye: string
}

const FURS: readonly Fur[] = [
  { body: '#f6a13a', shade: '#e07d22', belly: '#ffe6c4', stripe: '#c86a1e', ear: '#ffb4c6', eye: '#1a1024' },
  { body: '#8d96b0', shade: '#5c657f', belly: '#f4f6fd', stripe: '#46506a', ear: '#f0b4c4', eye: '#1a1024' },
  { body: '#3c354c', shade: '#262033', belly: '#7a718c', stripe: '#171320', ear: '#e7a0b6', eye: '#ffe56a' },
  { body: '#f4ebdd', shade: '#dcc7aa', belly: '#fffaf4', stripe: '#c9b499', ear: '#f3b3c2', eye: '#1a1024' },
]

const BOSS_FUR: Fur = {
  body: '#ffb03c',
  shade: '#e07a18',
  belly: '#fff1d4',
  stripe: '#c45c12',
  ear: '#ff9eb4',
  eye: '#1a1024',
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, width = 3.5): void {
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = width
  ctx.strokeStyle = INK
  ctx.lineJoin = 'round'
  ctx.stroke()
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  h: number,
  tilt = 0,
): void {
  if (!img.complete || img.naturalWidth === 0) return
  const w = h * (img.naturalWidth / img.naturalHeight)
  if (tilt === 0) {
    ctx.drawImage(img, x - w / 2, y - h, w, h)
    return
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.drawImage(img, -w / 2, -h, w, h)
  ctx.restore()
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath()
  ctx.ellipse(x, y, 40 * s, 13 * s, 0, 0, Math.PI * 2)
  ctx.ellipse(x - 24 * s, y + 3 * s, 26 * s, 10 * s, 0, 0, Math.PI * 2)
  ctx.ellipse(x + 26 * s, y + 4 * s, 28 * s, 10 * s, 0, 0, Math.PI * 2)
  ctx.ellipse(x + 4 * s, y - 9 * s, 24 * s, 12 * s, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawSky(ctx: CanvasRenderingContext2D, _time: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, LOOK.horizonY + 40)
  sky.addColorStop(0, '#2f8fe8')
  sky.addColorStop(0.55, '#74c0f5')
  sky.addColorStop(1, '#d6f0ff')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, VIEW_W, LOOK.horizonY + 50)

  const sunX = 306
  const sunY = 82
  const glow = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 80)
  glow.addColorStop(0, 'rgba(255, 244, 190, 0.75)')
  glow.addColorStop(1, 'rgba(255, 244, 190, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(sunX - 80, sunY - 80, 160, 160)
  const sun = ctx.createRadialGradient(sunX - 6, sunY - 6, 4, sunX, sunY, 30)
  sun.addColorStop(0, '#fffbe0')
  sun.addColorStop(1, '#ffe16a')
  ctx.fillStyle = sun
  ctx.beginPath()
  ctx.arc(sunX, sunY, 28, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  cloud(ctx, 78, 70, 1.1)
  cloud(ctx, 190, 128, 0.8)
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  cloud(ctx, 320, 160, 0.7)
  cloud(ctx, 40, 170, 0.6)
}

/** 決定的な擬似乱数（0〜1）。背景は一度焼いて使い回すので、毎回同じ荒野になる。 */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** 道路の外側の縁の x。side=-1 左、+1 右。drawRoad の道の形と同じ線。 */
function roadEdgeX(side: number, y: number): number {
  const near = project(side, 0)
  const far = project(side, 980)
  const nearX = near.x + side * 30
  const farX = far.x
  const bottom = VIEW_H + 40
  const k = (y - far.y) / (bottom - far.y)
  return farX + (nearX - farX) * k
}

function jaggedTop(ctx: CanvasRenderingContext2D, x: number, top: number, w: number, seed: number, amp: number): void {
  // 崩れた屋上。左から右へ折れ線で描く（パスは呼び出し側で始める）。
  const steps = 5
  for (let i = 0; i <= steps; i += 1) {
    const px = x + (w * i) / steps
    const py = top + (hash01(seed + i * 7.3) - 0.35) * amp
    ctx.lineTo(px, py)
  }
}

/** 道路沿いの廃墟。崩れた壁、抜けた窓、鉄筋、瓦礫。 */
function drawRuins(ctx: CanvasRenderingContext2D): void {
  const walls = ['#a89880', '#8f8474', '#b3a48c', '#9a8b76']
  const shades = ['#7d6f5c', '#6a6154', '#867866', '#716556']
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 6; i += 1) {
      const seed = i * 13 + (side < 0 ? 0 : 101)
      const t = (i + 0.15 + hash01(seed) * 0.3) / 6 // 0 遠景 〜 1 手前
      const s = 0.28 + t * 0.9
      const baseY = LOOK.horizonY + 4 + Math.pow(t, 1.35) * (VIEW_H - LOOK.horizonY + 120)
      const w = (44 + hash01(seed + 1) * 26) * s * 1.25
      const h = (70 + hash01(seed + 2) * 80) * s * 1.15
      // 道の縁より外側に、少し重ねて置く
      const edge = roadEdgeX(side, baseY)
      const x = side < 0 ? edge + 10 * s - w : edge - 10 * s
      const top = baseY - h

      // 本体（屋上はギザギザ）
      ctx.beginPath()
      ctx.moveTo(x, baseY)
      ctx.lineTo(x, top + 6 * s)
      jaggedTop(ctx, x, top + 6 * s, w, seed, 22 * s)
      ctx.lineTo(x + w, baseY)
      ctx.closePath()
      const wall = ctx.createLinearGradient(0, top, 0, baseY)
      wall.addColorStop(0, walls[i % walls.length])
      wall.addColorStop(1, shades[i % shades.length])
      ctx.fillStyle = wall
      ctx.fill()
      ctx.strokeStyle = 'rgba(45, 36, 28, 0.55)'
      ctx.lineWidth = Math.max(1, 2 * s)
      ctx.lineJoin = 'round'
      ctx.stroke()

      // 道路側の側面に陰
      ctx.save()
      ctx.clip()
      ctx.fillStyle = 'rgba(40, 30, 22, 0.22)'
      const sideW = 9 * s
      ctx.fillRect(side < 0 ? x + w - sideW : x, top, sideW, h)
      ctx.restore()

      // 鉄筋（屋上から突き出す）
      ctx.strokeStyle = '#4a3a2c'
      ctx.lineWidth = Math.max(0.8, 1.4 * s)
      for (let r = 0; r < 3; r += 1) {
        const rx = x + w * (0.2 + r * 0.28) + hash01(seed + r) * 6 * s
        const ry = top + 8 * s
        ctx.beginPath()
        ctx.moveTo(rx, ry)
        ctx.lineTo(rx + (hash01(seed + r + 3) - 0.5) * 8 * s, ry - (8 + hash01(seed + r + 5) * 10) * s)
        ctx.stroke()
      }

      // 窓：抜けた暗い穴。いくつかは割れてギザギザ。
      const cols = w > 60 * s ? 3 : 2
      const rows = Math.max(1, Math.floor((h - 30 * s) / (22 * s)))
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const k = hash01(seed + row * 3.1 + col * 5.7)
          if (k < 0.15) continue
          const ww = 9 * s * 1.2
          const wh = 12 * s * 1.2
          const wx = x + (w / (cols + 1)) * (col + 1) - ww / 2
          const wy = top + 22 * s + row * 22 * s
          if (wy + wh > baseY - 6 * s) continue
          ctx.fillStyle = k > 0.6 ? '#3a3028' : '#4a3e32'
          ctx.fillRect(wx, wy, ww, wh)
          if (k > 0.8) {
            ctx.fillStyle = wall
            ctx.beginPath()
            ctx.moveTo(wx, wy)
            ctx.lineTo(wx + ww * 0.6, wy)
            ctx.lineTo(wx, wy + wh * 0.5)
            ctx.closePath()
            ctx.fill()
          }
        }
      }

      // 壁のひび
      ctx.strokeStyle = 'rgba(40, 30, 22, 0.45)'
      ctx.lineWidth = Math.max(0.7, 1.2 * s)
      const cx = x + w * (0.3 + hash01(seed + 9) * 0.4)
      ctx.beginPath()
      ctx.moveTo(cx, top + h * 0.35)
      ctx.lineTo(cx + 5 * s, top + h * 0.5)
      ctx.lineTo(cx - 3 * s, top + h * 0.62)
      ctx.lineTo(cx + 4 * s, top + h * 0.78)
      ctx.stroke()

      // 足元の瓦礫
      for (let r = 0; r < 4; r += 1) {
        const rw = (8 + hash01(seed + r + 11) * 12) * s
        const rh = (4 + hash01(seed + r + 15) * 6) * s
        const rx = x + hash01(seed + r + 21) * (w + 14 * s) - 7 * s
        const ry = baseY - rh * 0.6 + hash01(seed + r + 31) * 8 * s
        ctx.save()
        ctx.translate(rx, ry)
        ctx.rotate((hash01(seed + r + 41) - 0.5) * 0.6)
        ctx.fillStyle = r % 2 ? '#8c7e6a' : '#a3927a'
        ctx.fillRect(-rw / 2, -rh / 2, rw, rh)
        ctx.strokeStyle = 'rgba(45, 36, 28, 0.5)'
        ctx.lineWidth = Math.max(0.6, 1 * s)
        ctx.strokeRect(-rw / 2, -rh / 2, rw, rh)
        ctx.restore()
      }
    }
  }
}

/** コンクリートのバリケード（黄黒の斜め帯）と土のう。道路の縁に沿って並べる。 */
function drawBarricades(ctx: CanvasRenderingContext2D): void {
  const spots: { side: number; t: number; kind: 'block' | 'bags' }[] = [
    { side: -1, t: 0.18, kind: 'bags' },
    { side: 1, t: 0.3, kind: 'block' },
    { side: -1, t: 0.45, kind: 'block' },
    { side: 1, t: 0.58, kind: 'bags' },
    { side: -1, t: 0.72, kind: 'bags' },
    { side: 1, t: 0.84, kind: 'block' },
  ]
  for (const [n, spot] of spots.entries()) {
    const s = 0.3 + spot.t * 0.95
    const baseY = LOOK.horizonY + 10 + Math.pow(spot.t, 1.3) * (VIEW_H - LOOK.horizonY - 40)
    const edge = roadEdgeX(spot.side, baseY)
    const x = edge + spot.side * 4 * s
    if (spot.kind === 'block') {
      const w = 70 * s
      const h = 30 * s
      const topW = w * 0.72
      const x0 = spot.side < 0 ? x - w : x
      ctx.beginPath()
      ctx.moveTo(x0, baseY)
      ctx.lineTo(x0 + (w - topW) * 0.35, baseY - h * 0.55)
      ctx.lineTo(x0 + (w - topW) / 2, baseY - h)
      ctx.lineTo(x0 + (w + topW) / 2, baseY - h)
      ctx.lineTo(x0 + w - (w - topW) * 0.35, baseY - h * 0.55)
      ctx.lineTo(x0 + w, baseY)
      ctx.closePath()
      ctx.fillStyle = '#b9b2a6'
      ctx.fill()
      ctx.save()
      ctx.clip()
      // 斜めの帯
      for (let k = -2; k < 8; k += 1) {
        ctx.fillStyle = k % 2 ? '#e0b23a' : '#2e2a26'
        ctx.beginPath()
        const sx = x0 + k * 14 * s
        ctx.moveTo(sx, baseY)
        ctx.lineTo(sx + 7 * s, baseY)
        ctx.lineTo(sx + 7 * s + h * 0.6, baseY - h)
        ctx.lineTo(sx + h * 0.6, baseY - h)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
      ctx.strokeStyle = INK
      ctx.lineWidth = Math.max(1, 2.2 * s)
      ctx.lineJoin = 'round'
      ctx.stroke()
    } else {
      // 土のうを 3 段
      const bw = 22 * s
      const bh = 10 * s
      const rows = [3, 2, 1]
      for (let row = 0; row < rows.length; row += 1) {
        const count = rows[row]
        for (let c = 0; c < count; c += 1) {
          const off = (c - (count - 1) / 2) * bw * 0.95
          const cx = x + spot.side * (bw * 1.6) + off
          const cy = baseY - bh * 0.5 - row * bh * 0.85
          ctx.beginPath()
          ctx.ellipse(cx, cy, bw / 2, bh / 2, 0, 0, Math.PI * 2)
          ctx.fillStyle = (row + c + n) % 2 ? '#b59a6a' : '#c4aa7a'
          ctx.fill()
          ctx.strokeStyle = INK
          ctx.lineWidth = Math.max(0.8, 1.6 * s)
          ctx.stroke()
        }
      }
    }
  }
}

function drawRoad(ctx: CanvasRenderingContext2D, time: number): void {
  const nearL = project(-1, 0)
  const nearR = project(1, 0)
  const farL = project(-1, 980)
  const farR = project(1, 980)
  const bottom = VIEW_H + 40
  // 道の外は荒野。乾いた砂と土の色。
  const walk = ctx.createLinearGradient(0, LOOK.horizonY, 0, VIEW_H)
  walk.addColorStop(0, '#d8c39a')
  walk.addColorStop(1, '#b89a6c')
  ctx.fillStyle = walk
  ctx.fillRect(0, LOOK.horizonY + 6, VIEW_W, VIEW_H - LOOK.horizonY)

  ctx.beginPath()
  ctx.moveTo(farL.x, farL.y)
  ctx.lineTo(farR.x, farR.y)
  ctx.lineTo(nearR.x + 30, bottom)
  ctx.lineTo(nearL.x - 30, bottom)
  ctx.closePath()
  const road = ctx.createLinearGradient(0, LOOK.horizonY, 0, VIEW_H)
  road.addColorStop(0, '#8d949c')
  road.addColorStop(0.35, '#6c737b')
  road.addColorStop(1, '#565c64')
  ctx.fillStyle = road
  ctx.fill()

  ctx.fillStyle = '#e9ecef'
  ctx.beginPath()
  ctx.moveTo(farL.x, farL.y)
  ctx.lineTo(nearL.x - 30, bottom)
  ctx.lineTo(nearL.x - 8, bottom)
  ctx.lineTo(farL.x + 8, farL.y)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(farR.x, farR.y)
  ctx.lineTo(nearR.x + 30, bottom)
  ctx.lineTo(nearR.x + 8, bottom)
  ctx.lineTo(farR.x - 8, farR.y)
  ctx.closePath()
  ctx.fill()

  const dash = (time * SCROLL_SPEED * 0.45) % 70
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.lineWidth = 4
  ctx.setLineDash([18, 22])
  ctx.lineDashOffset = -dash
  ctx.beginPath()
  ctx.moveTo(VIEW_W / 2, LOOK.horizonY + 6)
  ctx.lineTo(VIEW_W / 2, bottom)
  ctx.stroke()
  ctx.setLineDash([])

  for (let i = 0; i < 8; i += 1) {
    const dist = ((i * 120 - time * SCROLL_SPEED) % 960 + 960) % 960
    const mark = project(0, dist)
    ctx.fillStyle = 'rgba(0,0,0,0.05)'
    ctx.beginPath()
    ctx.ellipse(mark.x, mark.y, 26 * mark.scale, 8 * mark.scale, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawGate(ctx: CanvasRenderingContext2D, gate: Gate): void {
  const dist = Math.max(0, gate.dist)
  const shift = gate.shift
  const sideLane = gate.side * GATE_BODY + shift
  const at = project(sideLane, dist)
  const edge = project((gate.side < 0 ? -1 : 1) + shift, dist)
  const mid = project(0, dist)
  const width = Math.max(54, Math.abs(edge.x - mid.x) * 0.9)
  const height = LOOK.gateH * at.scale
  const tone = gateTone(gate.op)
  const pop = gate.pop
  const swell = 1 + pop * 0.22
  const hop = pop * 22 * Math.max(0.45, at.scale)
  const x = -width / 2
  const y = -height * 0.72
  ctx.save()
  ctx.translate(at.x, at.y - hop)
  ctx.scale(swell, swell)
  const glow = ctx.createLinearGradient(x, y, x, y + height)
  if (tone === 'blue') {
    glow.addColorStop(0, '#b9ecff')
    glow.addColorStop(0.45, '#3b8dff')
    glow.addColorStop(1, '#163a9a')
  } else {
    glow.addColorStop(0, '#ffe0e8')
    glow.addColorStop(0.45, '#ff3d62')
    glow.addColorStop(1, '#9a1038')
  }
  roundRect(ctx, x, y, width, height, 16 * at.scale)
  ctx.fillStyle = glow
  ctx.fill()
  ctx.lineWidth = Math.max(3, 7 * at.scale)
  ctx.strokeStyle = INK
  ctx.stroke()
  if (gate.flash > 0) {
    ctx.save()
    ctx.globalAlpha = 0.14 + gate.flash * 0.2
    ctx.fillStyle = tone === 'blue' ? '#d7f4ff' : '#ffe4ea'
    roundRect(ctx, x, y, width, height, 16 * at.scale)
    ctx.fill()
    ctx.restore()
    ctx.lineWidth = Math.max(3, (4 + gate.flash * 3) * at.scale)
    ctx.strokeStyle = `rgba(255, 246, 223, ${0.4 + gate.flash * 0.45})`
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  roundRect(ctx, x + 6 * at.scale, y + 6 * at.scale, width - 12 * at.scale, height * 0.28, 8 * at.scale)
  ctx.fill()

  const label = gateLabel(gate.op)
  const fontSize = Math.max(18, (label.length > 3 ? 30 : label.length > 2 ? 36 : 48) * at.scale) * (1 + pop * 0.18)
  ctx.font = `${fontSize}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = Math.max(3, fontSize * 0.16)
  ctx.strokeStyle = INK
  ctx.strokeText(label, 0, y + height * 0.58)
  ctx.fillStyle = '#fffdf8'
  ctx.fillText(label, 0, y + height * 0.58)
  ctx.restore()
}

function paintDrum(ctx: CanvasRenderingContext2D, drum: Drum): void {
  const at = project(drum.lane, Math.max(0, drum.dist))
  const h = LOOK.drumH * at.scale
  const w = h * 0.92
  const x = at.x - w / 2
  const y = at.y - h * 0.9
  ctx.save()
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath()
  ctx.ellipse(at.x, at.y + 2, w * 0.42, Math.max(3, h * 0.1), 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(at.x, y + h * 0.16, w * 0.5, Math.max(4, h * 0.12), 0, 0, Math.PI * 2)
  ctx.fillStyle = '#fff6df'
  ctx.fill()
  ctx.lineWidth = Math.max(2, 3 * at.scale)
  ctx.strokeStyle = INK
  ctx.stroke()
  roundRect(ctx, x, y + h * 0.16, w, h * 0.78, 8 * at.scale)
  const body = ctx.createLinearGradient(x, y, x + w, y)
  body.addColorStop(0, '#6d5a86')
  body.addColorStop(0.45, '#c9bdd8')
  body.addColorStop(1, '#3a2c4e')
  ctx.fillStyle = body
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#d6ff3a'
  ctx.fillRect(x + 2, y + h * 0.42, w - 4, Math.max(6, h * 0.16))
  ctx.strokeRect(x + 2, y + h * 0.42, w - 4, Math.max(6, h * 0.16))
  if (drum.hp < drum.maxHp) {
    const ratio = Math.max(0, drum.hp / drum.maxHp)
    ctx.fillStyle = INK
    ctx.fillRect(x, y + h * 0.95, w, 4)
    ctx.fillStyle = '#d6ff3a'
    ctx.fillRect(x, y + h * 0.95, w * ratio, 4)
  }
  if (drum.flash > 0) {
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = `rgba(255,255,255,${drum.flash * 0.55})`
    roundRect(ctx, x, y + h * 0.16, w, h * 0.78, 8 * at.scale)
    ctx.fill()
  }
  ctx.restore()
}

function eye(ctx: CanvasRenderingContext2D, x: number, y: number, fur: Fur, angry: boolean): void {
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.ellipse(x, y, angry ? 5.2 : 6.2, angry ? 6.4 : 7.4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = fur.eye
  ctx.beginPath()
  ctx.ellipse(x + 0.6, y + 0.8, angry ? 2.4 : 3.1, angry ? 3.6 : 4.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(x - 1.4, y - 1.6, 1.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.2
  ctx.beginPath()
  if (angry) {
    ctx.moveTo(x - 7, y - 7)
    ctx.quadraticCurveTo(x, y - 4, x + 7, y - 9)
  } else {
    ctx.moveTo(x - 6, y - 8)
    ctx.quadraticCurveTo(x, y - 10, x + 6, y - 7)
  }
  ctx.stroke()
}

let shieldPlate: HTMLCanvasElement | null = null

function shieldContext(): CanvasRenderingContext2D | null {
  if (!shieldPlate) {
    shieldPlate = document.createElement('canvas')
    shieldPlate.width = VIEW_W
    shieldPlate.height = VIEW_H
  }
  return shieldPlate.getContext('2d')
}

function resetShields(): void {
  const plate = shieldContext()
  if (!plate) return
  plate.setTransform(1, 0, 0, 1, 0, 0)
  plate.clearRect(0, 0, VIEW_W, VIEW_H)
  plate.lineJoin = 'round'
  plate.lineCap = 'round'
}

/** 盾は不透明に重ね、画面へは一度だけ乗せる。重なりで白く足さない。 */
function paintShield(cat: Cat, x: number, y: number, h: number, scale: number): void {
  if (cat.shield <= 0 || cat.maxShield <= 0) return
  const plate = shieldContext()
  if (!plate) return
  const guard = cat.shield / cat.maxShield
  plate.save()
  plate.translate(x, y - h * 0.3)
  const blue = Math.round(150 + guard * 28)
  plate.strokeStyle = `rgb(64, ${blue}, 198)`
  plate.lineWidth = Math.max(1.4, 2.1 * scale)
  plate.beginPath()
  plate.ellipse(0, 0, h * 0.22, h * 0.28, 0, Math.PI * 1.16, Math.PI * 1.84)
  plate.stroke()
  plate.restore()
}

function blitShields(ctx: CanvasRenderingContext2D): void {
  if (!shieldPlate) return
  ctx.save()
  ctx.globalAlpha = 0.62
  ctx.globalCompositeOperation = 'source-over'
  ctx.drawImage(shieldPlate, 0, 0, VIEW_W, VIEW_H)
  ctx.restore()
}

function drawCat(ctx: CanvasRenderingContext2D, cat: Cat, time: number): void {
  const at = project(cat.lane, Math.max(0, cat.dist))
  const bob = Math.sin(time * 8 + cat.variant) * 1.4 * at.scale
  const h = LOOK.catH * (cat.brute ? LOOK.bruteMul : LOOK.hordeMul) * at.scale
  const fur = FURS[cat.variant] ?? FURS[0]
  paintShield(cat, at.x, at.y + bob, h, at.scale)
  if (cat.brute) paintCat(ctx, at.x, at.y + bob, h / 84, fur, false, cat.flash, time + cat.id)
  else paintHordeCat(ctx, at.x, at.y + bob, h / 84, fur, cat.flash)
}

/** ボスが奥から隊列へ歩いてくる筋。近いほど太く、赤くする。 */
function nearestBoss(sim: Sim): Sim['boss'] {
  let lead: Sim['boss'] = null
  for (const boss of sim.bosses) {
    if (boss.hp <= 0) continue
    if (!lead || boss.dist < lead.dist) lead = boss
  }
  return lead
}

function drawBossApproach(ctx: CanvasRenderingContext2D, sim: Sim, time: number): void {
  const boss = nearestBoss(sim)
  if (!boss || boss.hp <= 0) return
  const closeness = 1 - Math.min(1, Math.max(0, (boss.dist - BOSS_REACH) / (SPAWN_DIST - BOSS_REACH)))
  const at = project(0, Math.max(0, boss.dist))
  const ahead = project(0, Math.max(0, boss.dist - 140))
  const pulse = 0.5 + 0.5 * Math.sin(time * 5)
  ctx.save()
  ctx.strokeStyle = `rgba(255, 48, 72, ${0.28 + closeness * 0.45})`
  ctx.lineWidth = 14 + closeness * 36
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(at.x, at.y)
  ctx.lineTo(ahead.x, ahead.y + 18)
  ctx.stroke()
  ctx.fillStyle = `rgba(255, 36, 64, ${0.16 + closeness * 0.34 + pulse * 0.06})`
  ctx.beginPath()
  ctx.ellipse(at.x, at.y + 10, 54 + closeness * 120, 16 + closeness * 22, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawBoss(ctx: CanvasRenderingContext2D, sim: Sim, time: number): void {
  for (const boss of sim.bosses) {
    if (boss.hp <= 0) continue
    const at = project(boss.lane, Math.max(0, boss.dist))
    const bob = Math.sin(time * 3.2 + boss.lane) * 3
    const mul = boss.preview ? LOOK.bossMul * 0.62 : LOOK.bossMul
    const h = LOOK.catH * mul * at.scale
    paintCat(ctx, at.x, at.y + bob, h / 84, BOSS_FUR, true, boss.flash, time + boss.lane)
  }
}

function paintCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  fur: Fur,
  boss: boolean,
  flash: number,
  time: number,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.fillStyle = 'rgba(0,0,0,0.28)'
  ctx.beginPath()
  ctx.ellipse(0, 2, boss ? 34 : 24, 7, 0, 0, Math.PI * 2)
  ctx.fill()

  const sway = Math.sin(time * 6) * 3
  ctx.strokeStyle = fur.shade
  ctx.lineWidth = 8
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-10, -18)
  ctx.quadraticCurveTo(-36, -10 + sway, -28, -42 + sway)
  ctx.stroke()
  ctx.strokeStyle = INK
  ctx.lineWidth = 10
  ctx.globalCompositeOperation = 'destination-over'
  ctx.beginPath()
  ctx.moveTo(-10, -18)
  ctx.quadraticCurveTo(-36, -10 + sway, -28, -42 + sway)
  ctx.stroke()
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = fur.body
  ctx.beginPath()
  ctx.arc(-28, -44 + sway, 5.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(0, -30, boss ? 28 : 22, boss ? 20 : 16, 0, 0, Math.PI * 2)
  fillStroke(ctx, fur.body, 3.5)
  ctx.beginPath()
  ctx.ellipse(2, -24, 12, 10, 0, 0, Math.PI * 2)
  ctx.fillStyle = fur.belly
  ctx.fill()

  ctx.beginPath()
  ctx.ellipse(-14, -12, 7, 5, 0.4, 0, Math.PI * 2)
  fillStroke(ctx, fur.shade, 2.5)
  ctx.beginPath()
  ctx.ellipse(14, -12, 7, 5, -0.4, 0, Math.PI * 2)
  fillStroke(ctx, fur.shade, 2.5)

  ctx.beginPath()
  ctx.arc(0, -52, boss ? 24 : 20, 0, Math.PI * 2)
  fillStroke(ctx, fur.body, 3.5)

  const ears: Array<[number, number, number]> = [
    [-14, -64, -1],
    [14, -64, 1],
  ]
  for (const [ex, ey, dir] of ears) {
    ctx.beginPath()
    ctx.moveTo(ex - 8 * dir, ey + 8)
    ctx.lineTo(ex + 2 * dir, ey - (boss && dir < 0 ? 8 : 16))
    ctx.lineTo(ex + 10 * dir, ey + 6)
    ctx.closePath()
    fillStroke(ctx, fur.body, 3)
    ctx.beginPath()
    ctx.moveTo(ex - 4 * dir, ey + 4)
    ctx.lineTo(ex + 2 * dir, ey - 8)
    ctx.lineTo(ex + 6 * dir, ey + 3)
    ctx.closePath()
    ctx.fillStyle = fur.ear
    ctx.fill()
  }
  if (boss) {
    ctx.strokeStyle = INK
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-22, -70)
    ctx.lineTo(-16, -62)
    ctx.stroke()
  }

  ctx.fillStyle = fur.stripe
  ctx.beginPath()
  ctx.moveTo(-6, -68)
  ctx.quadraticCurveTo(0, -60, 0, -54)
  ctx.quadraticCurveTo(0, -60, 6, -68)
  ctx.fill()

  eye(ctx, -8, -54, fur, boss)
  eye(ctx, 8, -54, fur, boss)

  ctx.beginPath()
  ctx.ellipse(0, -46, 8, 6, 0, 0, Math.PI * 2)
  ctx.fillStyle = fur.belly
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0, -45)
  ctx.lineTo(-2.2, -42.2)
  ctx.lineTo(2.2, -42.2)
  ctx.closePath()
  ctx.fillStyle = '#ff8fab'
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(0, -42)
  ctx.lineTo(-4, -38)
  ctx.moveTo(0, -42)
  ctx.lineTo(4, -38)
  ctx.stroke()
  if (boss) {
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.moveTo(-5, -40)
    ctx.lineTo(-3, -36)
    ctx.lineTo(-1, -40)
    ctx.moveTo(5, -40)
    ctx.lineTo(3, -36)
    ctx.lineTo(1, -40)
    ctx.fill()
  }

  ctx.strokeStyle = 'rgba(26,16,36,0.65)'
  ctx.lineWidth = 1.2
  for (const dir of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(dir * 10, -46)
    ctx.lineTo(dir * 24, -44)
    ctx.moveTo(dir * 10, -43)
    ctx.lineTo(dir * 24, -40)
    ctx.stroke()
  }

  ctx.fillStyle = '#1f6f78'
  roundRect(ctx, -12, -34, 24, 7, 3)
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, -28, boss ? 6 : 4.5, 0, Math.PI * 2)
  fillStroke(ctx, '#ffd15a', 2)
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.beginPath()
  ctx.arc(-1.2, -29.4, 1.3, 0, Math.PI * 2)
  ctx.fill()

  if (boss) {
    ctx.strokeStyle = '#a33b3b'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(12, -60)
    ctx.lineTo(18, -52)
    ctx.stroke()
  }

  if (flash > 0) {
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, flash)})`
    ctx.fillRect(-40, -90, 80, 100)
  }
  ctx.restore()
}

function paintHordeCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  fur: Fur,
  flash: number,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.beginPath()
  ctx.ellipse(0, 2, 18, 5, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.beginPath()
  ctx.ellipse(0, -28, 16, 12, 0, 0, Math.PI * 2)
  fillStroke(ctx, fur.body, 3)
  ctx.beginPath()
  ctx.arc(0, -46, 15, 0, Math.PI * 2)
  fillStroke(ctx, fur.body, 3)

  for (const dir of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(dir * 6, -52)
    ctx.lineTo(dir * 4, -68)
    ctx.lineTo(dir * 16, -50)
    ctx.closePath()
    fillStroke(ctx, fur.body, 2.5)
    ctx.beginPath()
    ctx.moveTo(dir * 7, -52)
    ctx.lineTo(dir * 6, -62)
    ctx.lineTo(dir * 13, -50)
    ctx.closePath()
    ctx.fillStyle = fur.ear
    ctx.fill()
  }

  eye(ctx, -6, -48, fur, false)
  eye(ctx, 6, -48, fur, false)
  ctx.beginPath()
  ctx.moveTo(0, -42)
  ctx.lineTo(-2, -39)
  ctx.lineTo(2, -39)
  ctx.closePath()
  ctx.fillStyle = '#ff8fab'
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, -24, 3.2, 0, Math.PI * 2)
  fillStroke(ctx, '#ffd15a', 1.6)

  if (flash > 0) {
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, flash)})`
    ctx.fillRect(-30, -74, 60, 80)
  }
  ctx.restore()
}

function drawBullet(ctx: CanvasRenderingContext2D, bullet: Bullet): void {
  const at = project(bullet.lane, bullet.dist)
  const trail = bullet.kind === 'rocket' ? 46 : 28
  const behind = project(bullet.lane, bullet.dist - trail)
  const color = bullet.kind === 'rocket' ? '#ffb43a' : '#d6ff3a'
  ctx.strokeStyle = color
  ctx.globalAlpha = 0.85
  ctx.lineWidth = bullet.kind === 'rocket' ? 7 : 3
  ctx.beginPath()
  ctx.moveTo(behind.x, behind.y)
  ctx.lineTo(at.x, at.y)
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.fillStyle = bullet.kind === 'rocket' ? '#fff6df' : color
  ctx.beginPath()
  ctx.arc(at.x, at.y, (bullet.kind === 'rocket' ? 11 : 5) * Math.max(0.45, at.scale), 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = INK
  ctx.stroke()
}

function drawArmy(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const { sim, sprites } = state
  const spread = 1 + state.burst * 0.95
  const slots = beanOffsets(sim.dogs, spread)
  const wave = Math.sin(state.time * 9) * 2
  slots.forEach((slot, index) => {
    const at = project(sim.lane + slot.lane, slot.dist)
    const h = LOOK.beanH * at.scale * (1 + state.burst * 0.18)
    drawSprite(ctx, sprites.idle, at.x, at.y + (index % 2 === 0 ? wave : -wave), h)
  })

  const captain = project(sim.lane, 0)
  const pose =
    sim.phase === 'lose'
      ? sprites.dizzy
      : state.laneVel < -0.35
        ? sprites.left
        : state.laneVel > 0.35
          ? sprites.right
          : sprites.idle
  const jump = sim.phase === 'clear' ? Math.abs(Math.sin(state.time * 7)) * 16 : 0
  const h = LOOK.captainH * (1 + state.recoil * 0.06)
  ctx.fillStyle = 'rgba(0,0,0,0.32)'
  ctx.beginPath()
  ctx.ellipse(captain.x, captain.y + 4, h * 0.34, h * 0.09, 0, 0, Math.PI * 2)
  ctx.fill()
  drawSprite(ctx, pose, captain.x, captain.y - jump - state.recoil * 6, h)

  const pop = 1 + state.numPop * 0.35
  const label = String(sim.dogs)
  const fontSize = countFontSize(sim.dogs) * pop
  ctx.font = `${fontSize}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const box = armyCountBox({
    dogs: sim.dogs,
    lane: sim.lane,
    phase: sim.phase,
    time: state.time,
    numPop: state.numPop,
    recoil: state.recoil,
  })
  roundRect(ctx, box.x, box.y, box.w, box.h, 10)
  ctx.fillStyle = '#fff6df'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2 + 1)
}

function drawFloaters(ctx: CanvasRenderingContext2D, floaters: Floater[]): void {
  for (const floater of floaters) {
    const t = floater.life / floater.max
    ctx.globalAlpha = Math.max(0, t)
    ctx.font = `28px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 4
    ctx.strokeStyle = INK
    ctx.strokeText(floater.text, floater.x, floater.y)
    ctx.fillStyle = floater.color
    ctx.fillText(floater.text, floater.x, floater.y)
    ctx.globalAlpha = 1
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const p of particles) {
    const t = Math.max(0, p.life / p.max)
    ctx.globalAlpha = t
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.rot)
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color
      ctx.lineWidth = 4 * t
      ctx.beginPath()
      ctx.arc(0, 0, p.size, 0, Math.PI * 2)
      ctx.stroke()
    } else if (p.kind === 'bit') {
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7)
    } else {
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(0, 0, p.size * t, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    ctx.globalAlpha = 1
  }
}

function drawFlyers(ctx: CanvasRenderingContext2D, state: RenderState): void {
  for (const flyer of state.flyers) {
    ctx.globalAlpha = Math.max(0, flyer.life / 0.7)
    drawSprite(ctx, state.sprites.idle, flyer.x, flyer.y, 48, flyer.rot)
    ctx.globalAlpha = 1
  }
}

function drawStageBadge(ctx: CanvasRenderingContext2D, stage: number): void {
  ctx.save()
  ctx.font = `28px ${FONT}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 5
  ctx.strokeStyle = INK
  ctx.strokeText(String(stage), VIEW_W - 16, 28)
  ctx.fillStyle = '#fff6df'
  ctx.fillText(String(stage), VIEW_W - 16, 28)
  ctx.restore()
}

function drawTitle(ctx: CanvasRenderingContext2D, bestStage: number): void {
  ctx.fillStyle = 'rgba(12, 6, 22, 0.28)'
  ctx.fillRect(0, 0, VIEW_W, VIEW_H)
  ctx.save()
  ctx.translate(VIEW_W / 2, 300)
  ctx.font = `92px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 12
  ctx.strokeStyle = INK
  ctx.strokeText('1', 0, 0)
  ctx.fillStyle = '#fff6df'
  ctx.fillText('1', 0, 0)
  if (bestStage > 1) {
    ctx.font = `28px ${FONT}`
    ctx.strokeText(String(bestStage), 0, 78)
    ctx.fillStyle = '#d6ff3a'
    ctx.fillText(String(bestStage), 0, 78)
  }
  ctx.restore()
}

function drawBossBar(ctx: CanvasRenderingContext2D, sim: Sim): void {
  const boss = nearestBoss(sim)
  if (!boss || boss.preview) return
  const ratio = Math.max(0, boss.hp / boss.maxHp)
  const x = 70
  const y = 14
  const w = VIEW_W - 96
  const h = 16
  roundRect(ctx, x, y, w, h, 8)
  ctx.fillStyle = '#1a1024'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#fff6df'
  ctx.stroke()
  if (ratio > 0) {
    roundRect(ctx, x + 3, y + 3, (w - 6) * ratio, h - 6, 5)
    const fill = ctx.createLinearGradient(x, y, x + w, y)
    fill.addColorStop(0, '#ffd15a')
    fill.addColorStop(1, '#ff3d62')
    ctx.fillStyle = fill
    ctx.fill()
  }
}

function paintCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  font: number,
  stroke: number,
  fill: string | CanvasGradient,
  pulse: number,
): void {
  ctx.save()
  ctx.translate(VIEW_W / 2, y)
  ctx.scale(pulse, pulse)
  ctx.font = `${font}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = stroke
  ctx.strokeStyle = INK
  ctx.strokeText(text, 0, 0)
  ctx.fillStyle = fill
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

function drawResult(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const { sim, resultAge } = state
  if (sim.phase === 'play') return
  if (sim.phase === 'clear' && resultAge < 0.35) return
  if (sim.phase === 'lose' && resultAge < 0.12) return
  ctx.fillStyle = sim.phase === 'clear' ? 'rgba(20, 8, 32, 0.28)' : 'rgba(8, 4, 16, 0.45)'
  ctx.fillRect(0, 0, VIEW_W, VIEW_H)
  const pulse = 1 + Math.sin(state.time * 5) * 0.04
  if (sim.phase === 'lose') {
    const grad = ctx.createLinearGradient(0, 220, 0, 280)
    grad.addColorStop(0, '#d7e4ff')
    grad.addColorStop(1, '#8aa4d4')
    paintCentered(ctx, 'ざんねん', 250, CLEAR_WORD.font, CLEAR_WORD.stroke, grad, pulse)
    return
  }
  const box = armyCountBox({
    dogs: sim.dogs,
    lane: sim.lane,
    phase: sim.phase,
    time: state.time,
    numPop: state.numPop,
    recoil: state.recoil,
  })
  const place = clearReadout(box.y)
  const grad = ctx.createLinearGradient(0, place.wordY - 30, 0, place.wordY + 30)
  grad.addColorStop(0, '#fff4b8')
  grad.addColorStop(1, '#ffb43a')
  paintCentered(ctx, 'クリア', place.wordY, CLEAR_WORD.font, CLEAR_WORD.stroke, grad, pulse)
  if (sim.clearMargin !== null) {
    const score = String(Math.max(0, Math.round(sim.clearMargin)))
    paintCentered(ctx, score, place.scoreY, CLEAR_SCORE.font, CLEAR_SCORE.stroke, '#d6ff3a', pulse)
  }
}

function drawWorldItem(
  ctx: CanvasRenderingContext2D,
  state: RenderState,
  kind: 'gate' | 'drum' | 'cat' | 'bullet',
  index: number,
): void {
  const { sim } = state
  switch (kind) {
    case 'gate': {
      const gate = sim.gates[index]
      if (gate) drawGate(ctx, gate)
      return
    }
    case 'drum': {
      const drum = sim.drums[index]
      if (drum) paintDrum(ctx, drum)
      return
    }
    case 'cat': {
      const cat = sim.cats[index]
      if (cat) drawCat(ctx, cat, state.time)
      return
    }
    case 'bullet': {
      const bullet = sim.bullets[index]
      if (bullet) drawBullet(ctx, bullet)
      return
    }
    default: {
      const unknown: never = kind
      void unknown
    }
  }
}

let backdrop: HTMLCanvasElement | null = null
let backdropKey = ''

function paintVignette(ctx: CanvasRenderingContext2D): void {
  const vignette = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 180, VIEW_W / 2, VIEW_H / 2, 520)
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(0,0,0,0.12)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, VIEW_W, VIEW_H)
}

/** 空・道・荒野の廃墟とバリケード・端の暗がり。サイズが変わるまで同じ絵を貼る。 */
function ensureBackdrop(pixelW: number, pixelH: number): HTMLCanvasElement {
  const key = `${pixelW}x${pixelH}`
  if (backdrop && backdropKey === key) return backdrop
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, pixelW)
  canvas.height = Math.max(1, pixelH)
  const baked = canvas.getContext('2d')
  if (baked) {
    baked.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0)
    drawSky(baked, 0)
    drawRoad(baked, 0)
    // 廃墟とバリケードは地面のあとに描く（先に描くと地面に隠れる）。
    drawRuins(baked)
    drawBarricades(baked)
    paintVignette(baked)
  }
  backdrop = canvas
  backdropKey = key
  return canvas
}

export function render(ctx: CanvasRenderingContext2D, state: RenderState): void {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H)
  const mag = state.shake
  const ox = Math.sin(state.time * 48) * mag
  const oy = Math.cos(state.time * 37) * mag
  ctx.save()
  ctx.translate(ox, oy)
  resetShields()
  const plate = ensureBackdrop(ctx.canvas.width, ctx.canvas.height)
  ctx.drawImage(plate, 0, 0, VIEW_W, VIEW_H)
  drawBossApproach(ctx, state.sim, state.time)

  const order: { dist: number; kind: 'gate' | 'drum' | 'cat' | 'bullet'; index: number }[] = []
  state.sim.gates.forEach((gate, index) => order.push({ dist: gate.dist, kind: 'gate', index }))
  state.sim.drums.forEach((drum, index) => order.push({ dist: drum.dist, kind: 'drum', index }))
  state.sim.cats.forEach((cat, index) => order.push({ dist: cat.dist, kind: 'cat', index }))
  state.sim.bullets.forEach((bullet, index) => order.push({ dist: bullet.dist, kind: 'bullet', index }))
  order.sort((a, b) => b.dist - a.dist)
  for (const item of order) drawWorldItem(ctx, state, item.kind, item.index)
  blitShields(ctx)
  drawBoss(ctx, state.sim, state.time)
  drawArmy(ctx, state)
  drawFlyers(ctx, state)
  ctx.restore()

  drawParticles(ctx, state.particles)
  drawFloaters(ctx, state.floaters)
  drawBossBar(ctx, state.sim)
  if (!state.title) drawStageBadge(ctx, state.sim.stage)
  const boss = nearestBoss(state.sim)
  if (boss && !boss.preview && boss.hp > 0 && state.sim.phase === 'play' && !state.title) {
    const closeness = 1 - Math.min(1, Math.max(0, (boss.dist - BOSS_REACH) / (SPAWN_DIST - BOSS_REACH)))
    if (closeness > 0.35) {
      const edge = ctx.createRadialGradient(VIEW_W / 2, VIEW_H * 0.72, 80, VIEW_W / 2, VIEW_H * 0.55, 520)
      edge.addColorStop(0, 'rgba(255, 40, 60, 0)')
      edge.addColorStop(1, `rgba(180, 16, 36, ${0.15 + (closeness - 0.35) * 0.7})`)
      ctx.fillStyle = edge
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)
    }
  }

  if (state.flash > 0) {
    ctx.fillStyle = state.flashColor
    ctx.globalAlpha = Math.min(0.65, state.flash)
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)
    ctx.globalAlpha = 1
  }
  drawResult(ctx, state)
  if (state.title) drawTitle(ctx, state.bestStage)
}

export function worldPoint(lane: number, dist: number): { x: number; y: number } {
  const at = project(lane, dist)
  return { x: at.x, y: at.y }
}
