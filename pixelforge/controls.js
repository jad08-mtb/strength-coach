const paths = {
  Text: 'M4 7V4h16v3M12 4v16m-4 0h8',
  Light:
    'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  Color: 'M12 2C9 7 5 10 5 14a7 7 0 0 0 14 0c0-4-4-7-7-12zM9 14q0 3 3 3',
  Effects:
    'M10 4l2.3 6L18 12l-5.7 2L10 21l-2.3-7L2 12l5.7-2zM19 2v6m-3-3h6m-3 12v4m-2-2h4',
  Detail: 'M12 2L2 21h20zM12 10v11',
  Curves: 'M3 3v18h18M4 17C16 17 8 5 21 5',
  Mixer:
    'M2 6h5m4 0h11M2 12h12m4 0h4M2 18h5m4 0h11M7 4h4v4H7zM14 10h4v4h-4zM7 16h4v4H7z',
  Grading:
    'M17 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 16a5 5 0 1 1-10 0 5 5 0 0 1 10 0M22 16a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  Crop: 'M6 2v16h16M2 6h16v16',
  Masks:
    'M10 3a9 9 0 0 0 0 18M14 3l2 .7m3 2 1 2m1 3v2m-1 3-1 2m-3 2-2 1M7 12l4-4m-4 9 9-9m-5 10 6-6',
  Retouch:
    'M4 13L14 3a5 5 0 0 1 7 7L11 20a5 5 0 0 1-7-7zM8 9l7 7m-3-11 7 7M6 16h.1M9 17h.1',
  Presets: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  projects: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  undo: 'M8 4L3 9l5 5M3 9h11a6 6 0 0 1 0 12',
  redo: 'M16 4l5 5-5 5m5-5H10a6 6 0 0 0 0 12',
  more: 'M4 12h1m6 0h1m6 0h1',
  exportBtn: 'M12 15V2m-5 5 5-5 5 5M4 13v8h16v-8',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  compare: 'M12 2v20M8 5H3v14h5M16 5h5v14h-5',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  reset: 'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  expand: 'M6 15l6-6 6 6',
}
export const icon = (k) =>
  '<svg viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width="1.8" stroke-linecap=round stroke-linejoin=round><path d="' +
  paths[k] +
  '"/></svg>'
export const groups = {
  Light: 'Exposure Contrast Highlights Shadows Whites Blacks Brightness',
  Color: 'Temperature Tint Vibrance Saturation',
  Effects: 'Clarity Texture Dehaze Vignette Grain',
  Detail: 'Sharpness Noise',
}
export const defaults = () => ({
  geo: { box: [0, 0, 1, 1], turn: 0, Straighten: 0, Skew: 0, Keystone: 0 },
  look: {},
  masks: [],
  ops: [],
})
export const presets = {
  Automotive: {
    Contrast: 32,
    Clarity: 45,
    Temperature: -13,
    Blacks: -18,
    Vibrance: 20,
  },
  Cinematic: {
    Temperature: -12,
    Contrast: 24,
    Shadows: 22,
    Highlights: -28,
    Saturation: -16,
    grade: { 0: [-0.32, -0.15], 2: [0.28, 0.16] },
  },
  Moody: {
    Exposure: -0.45,
    Contrast: 21,
    Temperature: -20,
    Saturation: -25,
    Vignette: 44,
  },
  Portrait: { Shadows: 18, Texture: -30, Temperature: 10, Vibrance: 12 },
  Landscape: {
    Dehaze: 22,
    Vibrance: 31,
    Highlights: -23,
    Shadows: 20,
    Sharpness: 15,
  },
  'Golden Hour': { Temperature: 38, Tint: 10, Highlights: 11, Vignette: 23 },
  Vintage: { Grain: 31, Temperature: 18, Blacks: 30, Saturation: -29 },
  'Black and White': { Saturation: -100, Contrast: 20, Clarity: 18 },
  'High Contrast': { Contrast: 56, Whites: 12, Blacks: -10 },
  Forest: {
    Temperature: -8,
    Tint: -16,
    Clarity: 25,
    Vibrance: 26,
    Highlights: -29,
  },
  Natural: { Shadows: 10, Highlights: -11, Vibrance: 12, Sharpness: 8 },
}
export function histogram(canvas, graph) {
  const bins = Array.from({ length: 3 }, () => new Float32Array(128)),
    d = canvas
      .getContext('2d')
      .getImageData(0, 0, canvas.width, canvas.height).data
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3]) for (let k = 0; k < 3; k++) bins[k][d[i + k] >> 1]++
  const g = graph.getContext('2d'),
    max = Math.max(1, ...bins.flatMap((b) => Array.from(b.slice(1, -1))))
  g.clearRect(0, 0, 512, 130)
  g.globalCompositeOperation = 'screen'
  bins.forEach((b, k) => {
    g.beginPath()
    g.moveTo(0, 130)
    b.forEach((v, i) => g.lineTo(i * 4, 130 - 122 * (v / max) ** 0.65))
    g.lineTo(512, 130)
    g.fillStyle = ['#f14854bb', '#37d685aa', '#3782ffdd'][k]
    g.fill()
  })
}
