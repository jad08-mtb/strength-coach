const clamp = (v, m = 1) => Math.max(0, Math.min(m, v))
export function surface(w, h, useDOM = false) {
  const c =
    !useDOM && typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(w, h)
      : document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently: true })
}
export function dims(w, h, g) {
  if (g.turn % 2) [w, h] = [h, w]
  const [x, y, r, b] = g.box
  return [
    Math.max(1, Math.round(w * (r - x))),
    Math.max(1, Math.round(h * (b - y))),
  ]
}
export function geometry(img, w, h, g, useDOM = false) {
  const c = surface(w, h, useDOM),
    [x, y, r, b] = g.box,
    odd = g.turn % 2
  const W = w / (r - x),
    H = h / (b - y)
  c.translate(W * (0.5 - x), H * (0.5 - y))
  c.scale(g.Horizontal ? -1 : 1, g.Vertical ? -1 : 1)
  c.rotate(((90 * g.turn + g.Straighten) * Math.PI) / 180)
  const a = odd ? H : W,
    d = odd ? W : H
  c.imageSmoothingQuality = 'high'
  if (!g.Keystone && !g.Skew) c.drawImage(img, -a / 2, -d / 2, a, d)
  else {
    // Approximate projective mapping with short horizontal strips.
    for (let i = 0; i < d; i++) {
      const t = i / d,
        k = g.Keystone / 160,
        s = ((1 - k) * t) / (1 + k - 2 * k * t),
        n = ((1 - k) * (t + 1 / d)) / (1 + k - 2 * k * (t + 1 / d))
      const width = a * (1 + k - 2 * k * t)
      c.drawImage(
        img,
        0,
        s * img.height,
        img.width,
        (n - s) * img.height,
        -width / 2 + (a * g.Skew * (t - 0.5)) / 150,
        i - d / 2,
        width,
        1.4,
      )
    }
  }
  c.resetTransform()
  return c
}
function blur(c, r) {
  const { width: w, height: h } = c.canvas,
    b = surface(w, h)
  if ('filter' in b) {
    b.filter = 'blur(' + r + 'px)'
    b.drawImage(c.canvas, 0, 0)
  } else {
    const m = surface(
      Math.max(1, (w / (r * 2)) | 0),
      Math.max(1, (h / (r * 2)) | 0),
    )
    m.drawImage(c.canvas, 0, 0, m.canvas.width, m.canvas.height)
    b.drawImage(m.canvas, 0, 0, w, h)
  }
  const data = b.getImageData(0, 0, w, h).data
  b.canvas.width = 1
  return data
}
function retouch(c, ops) {
  const { width: w, height: h } = c.canvas
  for (const op of ops) {
    const rad = Math.max(1, (op.size * w) / 200),
      d = Math.ceil(rad * 2)
    const bg = op.type === 'Blur' ? blur(c, Math.max(2, w / 90)) : null
    for (const [u, v] of op.points) {
      const x = Math.round(u * w - rad),
        y = Math.round(v * h - rad)
      const dest = c.getImageData(x, y, d, d),
        out = dest.data
      const dx = Math.round((op.dx ?? ((u > 0.5 ? -2.2 : 2.2) * rad) / w) * w),
        dy = Math.round((op.dy || 0) * h)
      const src = c.getImageData(x + dx, y + dy, d, d).data
      const shift = [0, 0, 0]
      if (op.type === 'Heal' || op.type === 'Spot') {
        let count = 0
        for (let i = 0; i < d * d; i += 3)
          if (
            Math.abs(Math.hypot((i % d) - rad, ((i / d) | 0) - rad) - rad) < 2
          ) {
            for (let j = 0; j < 3; j++)
              shift[j] += out[i * 4 + j] - src[i * 4 + j]
            count++
          }
        for (let j = 0; j < 3; j++) shift[j] /= count || 1
      }
      for (let i = 0; i < d * d; i++) {
        const l = i * 4,
          f =
            (clamp(
              (1 - Math.hypot((i % d) - rad, ((i / d) | 0) - rad) / rad) * 3,
            ) *
              op.opacity) /
            100
        if (!f) continue
        if (op.type === 'Red eye') {
          const avg = (out[l + 1] + out[l + 2]) / 2
          if (out[l] > avg * 1.3) out[l] += (avg - out[l]) * f
        } else
          for (let j = 0; j < 3; j++) {
            const val = bg
              ? bg[((y + ((i / d) | 0)) * w + x + (i % d)) * 4 + j]
              : src[l + 3]
                ? src[l + j] + shift[j]
                : out[l + j]
            out[l + j] += (val - out[l + j]) * f
          }
      }
      c.putImageData(dest, x, y)
    }
  }
}
export function maskData(m, w, h, data) {
  const c = surface(w, h)
  if (m.type === 'Color range' || m.type === 'Luminance') {
    const im = c.createImageData(w, h)
    if (m.sample)
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = m.sample,
          R = data[i] - r,
          G = data[i + 1] - g,
          B = data[i + 2] - b
        const diff =
          m.type === 'Luminance'
            ? Math.abs(0.21 * R + 0.72 * G + 0.07 * B)
            : Math.sqrt((R * R + G * G + B * B) / 3)
        im.data[i + 3] =
          (255 *
            clamp(
              (m.range * 2.55 - diff) /
                Math.max(1, m.range * 0.0255 * m.feather),
            ) *
            m.opacity) /
          100
      }
    c.putImageData(im, 0, 0)
  } else if (m.line) {
    const [x, y, a, b] = m.line,
      X = x * w,
      Y = y * h
    const grad =
      m.type === 'Linear'
        ? c.createLinearGradient(X, Y, a * w, b * h)
        : c.createRadialGradient(
            X,
            Y,
            0,
            X,
            Y,
            Math.max(1, Math.hypot((a - x) * w, (b - y) * h)),
          )
    grad.addColorStop(1 - m.feather / 100, 'black')
    grad.addColorStop(1, 'transparent')
    c.fillStyle = grad
    c.globalAlpha = m.opacity / 100
    c.fillRect(0, 0, w, h)
  }
  for (const s of m.strokes) {
    c.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'
    const r = Math.max(1, (s.size * w) / 200)
    c.globalAlpha = s.opacity / 100
    for (const [u, v] of s.points) {
      const x = u * w,
        y = v * h,
        g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(1 - s.feather / 100, 'black')
      g.addColorStop(1, 'transparent')
      c.fillStyle = g
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
  }
  const result = c.getImageData(0, 0, w, h).data
  c.canvas.width = 1
  return result
}
function lut(points) {
  return Uint8ClampedArray.from({ length: 256 }, (_, x) => {
    let i = 1
    while (points[i][0] < x) i++
    const [a, b] = points[i - 1],
      [c, d] = points[i]
    return b + ((d - b) * (x - a)) / (c - a)
  })
}
function adjust(c, s, alpha) {
  const { width: w, height: h } = c.canvas,
    img = c.getImageData(0, 0, w, h),
    data = img.data
  const {
    Exposure = 0,
    Contrast = 0,
    Brightness = 0,
    Highlights = 0,
    Shadows = 0,
    Whites = 0,
    Blacks = 0,
    Saturation = 0,
    Vibrance = 0,
    Temperature = 0,
    Tint = 0,
    Sharpness = 0,
    Clarity = 0,
    Texture = 0,
    Dehaze = 0,
    Noise = 0,
    Vignette = 0,
    Grain = 0,
  } = s
  const fine = Sharpness || Noise ? blur(c, Math.max(1.2, w / 1300)) : null,
    mid = Texture ? blur(c, Math.max(2, w / 400)) : null,
    broad = Clarity ? blur(c, Math.max(5, w / 90)) : null
  const curves = s.curves?.map(lut),
    mix = s.mix,
    grade = s.grade
  const gain = 2 ** Exposure,
    contrast = 2 ** ((Contrast + Dehaze * 0.6) / 100)
  let seed = 1234
  for (let i = 0; i < data.length; i += 4) {
    const f = alpha ? alpha[i + 3] / 255 : 1
    if (!f || !data[i + 3]) continue
    let r = data[i],
      g = data[i + 1],
      b = data[i + 2]
    const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    let offset =
      Brightness +
      Highlights * l * l +
      Shadows * (1 - l) ** 2 +
      Whites * l ** 5 +
      Blacks * (1 - l) ** 5 -
      Dehaze * 0.23
    if (Grain)
      offset +=
        Grain *
        ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 -
          0.5) *
        0.65
    let scale = gain * contrast
    if (Vignette)
      scale *=
        1 -
        (Vignette / 100) *
          ((((i / 4) % w) / w - 0.5) ** 2 +
            (((i / 4 / w) | 0) / h - 0.5) ** 2) *
          2
    offset += 127.5 * (1 - contrast)
    for (let j = i; j < i + 3; j++) {
      const v = data[j],
        edge = fine ? v - fine[j] : 0
      let n =
        (v +
          edge * (Sharpness / 45 - Noise / 100 / (1 + (edge * edge) / 900)) +
          (mid ? ((v - mid[j]) * Texture) / 85 : 0) +
          (broad ? ((v - broad[j]) * Clarity) / 95 : 0)) *
          scale +
        offset
      if (j === i) r = n + Temperature * 0.65 + Tint * 0.28
      else if (j === i + 1) g = n - Tint * 0.55
      else b = n - Temperature * 0.65 + Tint * 0.28
    }
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      d = max - min
    if (mix && d) {
      const hue =
        ((max === r
          ? (g - b) / d
          : max === g
            ? (b - r) / d + 2
            : (r - g) / d + 4) +
          6) %
        6
      let H = hue,
        S = 1,
        L = 0
      for (const k in mix) {
        const delta = Math.abs(hue - Number(k)),
          a = clamp(1 - Math.min(delta, 6 - delta) / 0.85)
        H += (a * (mix[k].Hue || 0)) / 100
        S += (a * (mix[k].Saturation || 0)) / 100
        L += a * (mix[k].Luminance || 0) * 0.9
      }
      const m = (max + min) / 2 + L,
        A = Math.max(0, Math.min(m, 255 - m, (d * S) / 2))
      // HSL triangular waveform
      const val = (n) => {
        const k = (n + H + 6) % 6
        return m - A * Math.max(-1, Math.min(2 * k - 3, 9 - 2 * k, 1))
      }
      r = val(0)
      g = val(4)
      b = val(2)
    }
    const y = 0.213 * r + 0.715 * g + 0.072 * b,
      sat =
        1 + (Saturation + Vibrance * (1 - clamp(d / 255)) + Dehaze * 0.3) / 100
    r = y + (r - y) * sat
    g = y + (g - y) * sat
    b = y + (b - y) * sat
    if (grade)
      for (const k in grade) {
        const [x, z] = grade[k],
          a = k == 0 ? (1 - l) ** 2 : k == 1 ? 4 * l * (1 - l) : l * l
        r += a * x * 80
        g += a * (z * 0.866 - x * 0.5) * 80
        b -= a * (z * 0.866 + x * 0.5) * 80
      }
    for (let j = 0; j < 3; j++) {
      let v = j === 0 ? r : j === 1 ? g : b
      if (curves) v = curves[j + 1][curves[0][Math.round(clamp(v, 255))]]
      data[i + j] += (v - data[i + j]) * f
    }
  }
  c.putImageData(img, 0, 0)
  return data
}
export function render(img, w, h, state, original = false, show = -1) {
  const c = geometry(
    img,
    w,
    h,
    state.geo,
    typeof document !== 'undefined' && state.texts?.length,
  )
  let overlay
  if (!original) {
    retouch(c, state.ops)
    const base = state.masks.length ? c.getImageData(0, 0, w, h).data : null
    if (Object.keys(state.look).length) adjust(c, state.look)
    state.masks.forEach((m, i) => {
      const a = maskData(m, w, h, base)
      adjust(c, m.look, a)
      if (i === show) overlay = a
    })
  }
  return { canvas: c.canvas, overlay }
}
