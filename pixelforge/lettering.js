import { family } from './fonts.js'
export const makeLayer = (index = 0) => ({
  id: crypto.randomUUID(),
  text: 'Your text',
  font: 'anton',
  size: 100,
  bold: false,
  weight: 400,
  italic: false,
  spacing: 0,
  leading: 120,
  align: 'center',
  fill: '#ffffff',
  gradient: false,
  end: '#4c9dff',
  gradientAngle: 90,
  opacity: 100,
  outline: 0,
  stroke: '#161a22',
  shadow: false,
  blur: 12,
  distance: 8,
  angle: 45,
  shade: '#000000',
  background: false,
  back: '#172337',
  padding: 14,
  arc: 0,
  x: 50,
  y: Math.min(86, 50 + index * 7),
  rotation: 0,
  hidden: false,
  locked: false,
})
export const rad = (a) => (a * Math.PI) / 180
const segmenter =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null
// Work in 1000 units per image width at every output size.
export function paintText(ctx, layers) {
  const boxes = []
  const { width: w, height: h } = ctx.canvas,
    k = w / 1000
  for (const layer of layers) {
    if (layer.hidden) continue
    const l = layer,
      em = l.size
    ctx.save()
    ctx.translate((w * l.x) / 100, (h * l.y) / 100)
    ctx.rotate(rad(l.rotation))
    ctx.scale(k, k)
    const weight = l.weight ?? (l.bold ? 700 : 400)
    ctx.font =
      (l.italic ? 'italic ' : '') +
      '400 ' +
      em +
      'px ' +
      family(l.font) +
      ', sans-serif'
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    const lines = l.text.split('\n').map((str) => {
      const chars = segmenter
        ? Array.from(segmenter.segment(str), (x) => x.segment)
        : Array.from(str)
      const split = l.arc !== 0 || l.spacing !== 0
      const glyphs = split ? chars : [str]
      const widths = glyphs.map((t) => ctx.measureText(t).width)
      const width =
        widths.reduce((a, b) => a + b, 0) +
        Math.max(0, glyphs.length - 1) * l.spacing
      return { glyphs, widths, width }
    })
    const width = Math.max(em * 0.5, ...lines.map((line) => line.width))
    const lineStep = (em * l.leading) / 100,
      bend = (l.arc * em) / 100
    const height = em * 1.18 + Math.abs(bend) + (lines.length - 1) * lineStep
    const pad =
      (l.background ? l.padding : 0) + l.outline + (weight - 400) * em * 0.00008
    let fill = l.fill,
      vector
    if (l.gradient) {
      const cos = Math.cos(rad(l.gradientAngle)),
        sin = Math.sin(rad(l.gradientAngle))
      const d = (Math.abs(width * cos) + Math.abs(height * sin)) / 2
      vector = [cos * d, sin * d]
      fill = ctx.createLinearGradient(-cos * d, -sin * d, cos * d, sin * d)
      fill.addColorStop(0, l.fill)
      fill.addColorStop(1, l.end)
    }
    ctx.strokeStyle = l.stroke
    ctx.fillStyle = fill
    // Build each line once. Straight untracked runs retain native ligatures and kerning.
    const runs = []
    lines.forEach(({ glyphs, widths, width: span }, j) => {
      let x =
        l.align === 'left'
          ? -width / 2
          : l.align === 'right'
            ? width / 2 - span
            : -span / 2
      const base = (j - (lines.length - 1) / 2) * lineStep + em * 0.35
      glyphs.forEach((text, i) => {
        const cx = x + widths[i] / 2,
          t = (2 * cx) / width
        runs.push({
          text,
          cx,
          y: base + bend * (t * t - 0.5),
          angle: Math.atan((4 * bend * t) / width),
        })
        x += widths[i] + l.spacing
      })
    })
    // Include italic overhangs and rotated glyph corners in the layer bounds.
    let rx = width / 2,
      ry = height / 2
    for (const run of runs) {
      const m = ctx.measureText(run.text),
        c = Math.cos(run.angle),
        s = Math.sin(run.angle)
      for (const x of [-m.actualBoundingBoxLeft, m.actualBoundingBoxRight]) {
        for (const y of [
          -m.actualBoundingBoxAscent,
          m.actualBoundingBoxDescent,
        ]) {
          if (!Number.isFinite(x + y)) continue
          rx = Math.max(rx, Math.abs(run.cx + x * c - y * s))
          ry = Math.max(ry, Math.abs(run.y + y * c + x * s))
        }
      }
    }
    rx += pad
    ry += pad
    const box = {
      id: l.id,
      x: (l.x * w) / 100,
      y: (l.y * h) / 100,
      w: 2 * rx * k,
      h: 2 * ry * k,
      rotation: l.rotation,
    }
    boxes.push(box)
    // Composite the whole layer once so overlapping effects share one opacity.
    const target = ctx
    let left, top
    if (l.opacity < 100) {
      const extra = l.shadow ? (l.distance + 3 * l.blur) * k + 3 : 3
      const c = Math.abs(Math.cos(rad(l.rotation))),
        s = Math.abs(Math.sin(rad(l.rotation)))
      const dx = (rx * c + ry * s) * k + extra,
        dy = (rx * s + ry * c) * k + extra
      left = Math.max(0, Math.floor(box.x - dx))
      top = Math.max(0, Math.floor(box.y - dy))
      const temp = document.createElement('canvas')
      temp.width = Math.min(w, Math.ceil(box.x + dx)) - left
      temp.height = Math.min(h, Math.ceil(box.y + dy)) - top
      ctx = temp.getContext('2d')
      ctx.translate(box.x - left, box.y - top)
      ctx.rotate(rad(l.rotation))
      ctx.scale(k, k)
      ctx.font = target.font
      ctx.textAlign = 'center'
      ctx.lineJoin = 'round'
      ctx.strokeStyle = l.stroke
    }
    if (l.background) {
      ctx.fillStyle = l.back
      ctx.fillRect(-rx, -ry, 2 * rx, 2 * ry)
    }
    ctx.fillStyle = fill
    function pass(outline) {
      for (const run of runs) {
        ctx.save()
        ctx.translate(run.cx, run.y)
        ctx.rotate(run.angle)
        // Keep the gradient continuous when runs use different transforms.
        if (vector) {
          const c = Math.cos(run.angle),
            s = Math.sin(run.angle)
          function local(sign) {
            const dx = sign * vector[0] - run.cx,
              dy = sign * vector[1] - run.y
            return [dx * c + dy * s, dy * c - dx * s]
          }
          const grad = ctx.createLinearGradient(...local(-1), ...local(1))
          grad.addColorStop(0, l.fill)
          grad.addColorStop(1, l.end)
          if (!outline) ctx.fillStyle = grad
          else if (ctx.strokeStyle === fill) ctx.strokeStyle = grad
        }
        if (outline) ctx.strokeText(run.text, 0, 0)
        else ctx.fillText(run.text, 0, 0)
        ctx.restore()
      }
    }
    if (l.shadow) {
      ctx.shadowColor = l.shade
      ctx.shadowBlur = l.blur * k
      ctx.shadowOffsetX = Math.cos(rad(l.angle + l.rotation)) * l.distance * k
      ctx.shadowOffsetY = Math.sin(rad(l.angle + l.rotation)) * l.distance * k
    }
    if (l.outline) {
      ctx.lineWidth = 2 * l.outline
      pass(true)
      ctx.shadowColor = 'transparent'
    }
    // Ensure single-weight display faces can still be emboldened.
    if (weight > 400) {
      ctx.strokeStyle = fill
      ctx.lineWidth = em * (weight - 400) * 0.00016
      pass(true)
      ctx.shadowColor = 'transparent'
    }
    pass(false)
    if (ctx !== target) {
      target.resetTransform()
      target.globalAlpha = l.opacity / 100
      target.drawImage(ctx.canvas, left, top)
      ctx.canvas.width = 1
      ctx = target
    }
    ctx.restore()
  }
  return boxes
}
