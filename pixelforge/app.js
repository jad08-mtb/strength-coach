import { typography } from './typography.js'
import { initFonts } from './fonts.js'
import { createSession } from './session.js'
import { openLocalStore } from './storage.js'
import { render, dims, surface } from './engine.js'
import { icon, groups, defaults, presets, histogram } from './controls.js'
import { download, exportPanel } from './export.js'
const { store } = createSession(openLocalStore)
const $ = (q) => document.querySelector(q),
  by = (k) => $('#' + k),
  copy = structuredClone
const panel = by('panel'),
  nav = $('nav'),
  dialog = $('dialog'),
  photo = by('photo'),
  overlay = by('overlay'),
  frame = by('frame'),
  stage = by('stage'),
  body = document.body
let state = defaults(),
  project,
  image,
  preview,
  worker,
  busy = false,
  dirty = false,
  source,
  id = 0,
  original = false
let tool = 'Light',
  history = [],
  future = [],
  checkpoint,
  custom = [],
  clipboard,
  maskIndex = 0,
  show = true,
  erase = false,
  pick = false,
  anchor,
  ratio = 0,
  channel = 0,
  color = 0,
  band = 0,
  mode = 'Heal',
  size = 9,
  opacity = 100,
  scale = 1,
  pan = [0, 0],
  loading = 0
const typeUI = typography({
  panel,
  frame,
  dialog,
  modal,
  el,
  button,
  row: (...args) => row(...args),
  select,
  slider,
  change,
  commit,
  build,
  toast,
  sample,
  state: () => state,
  active: () => tool === 'Text' && !body.classList.contains('focus'),
  hide: () => original || tool === 'Crop',
})
const current = () => state.masks[maskIndex]
function el(parent, tag, text = '', cls = '') {
  const n = document.createElement(tag)
  n.className = cls
  n.textContent = text
  parent.append(n)
  return n
}
const row = (p = panel) => el(p, 'div', '', 'row')
function button(p, title, fn, on = false) {
  const b = el(p, 'button', title, on ? 'active' : '')
  b.onclick = fn
  return b
}
function select(p, values, value, fn) {
  const s = el(p, 'select')
  for (const v of values) el(s, 'option', v)
  s.value = value
  s.onchange = () => fn(s.value)
  return s
}
let notice
function toast(t) {
  by('toast').textContent = t
  clearTimeout(notice)
  notice = setTimeout(() => (by('toast').textContent = ''), 2400)
}
function modal(title) {
  dialog.replaceChildren()
  const r = row(dialog)
  el(r, 'h2', title)
  el(r, 'div', '', 'space')
  button(r, '✕', () => dialog.close())
  if (!dialog.open) dialog.showModal()
}
window.onunhandledrejection = (e) => {
  console.error(e.reason)
  toast(e.reason?.message || 'Storage unavailable')
}
function fit() {
  if (!preview) return
  const [w, h] = dims(
    image.width,
    image.height,
    tool === 'Crop' ? { ...state.geo, box: [0, 0, 1, 1] } : state.geo,
  )
  const pad = innerWidth > 800 ? 60 : 12,
    k = Math.min((stage.clientWidth - pad) / w, (stage.clientHeight - pad) / h)
  frame.style.cssText =
    'width:' +
    w * k +
    'px;height:' +
    h * k +
    'px;transform:translate(-50%,-50%) translate(' +
    pan[0] +
    'px,' +
    pan[1] +
    'px) scale(' +
    scale +
    ')'
  by('zoom').textContent = scale === 1 ? 'Fit' : Math.round(scale * 100) + '%'
}
new ResizeObserver(fit).observe(stage)
function zoom(v) {
  scale = Math.min(10, Math.max(1, v))
  if (scale === 1) pan = [0, 0]
  fit()
}
function draw() {
  dirty = true
  id++
  fit()
  if (!busy) requestAnimationFrame(run)
}
function run() {
  if (!preview || busy || !dirty) return
  dirty = false
  busy = true
  const crop = tool === 'Crop',
    s = crop
      ? {
          ...state,
          geo: { ...state.geo, box: [0, 0, 1, 1] },
          ops: [],
          masks: [],
        }
      : state
  const args = [
    ...dims(preview.width, preview.height, s.geo),
    s,
    original,
    tool === 'Masks' && show ? maskIndex : -1,
  ]
  if (worker) {
    worker.postMessage({ id, args, source }, source ? [source] : [])
    source = null
  } else {
    try {
      const { canvas, overlay } = render(preview, ...args)
      paint({ bitmap: canvas, overlay, id })
    } finally {
      busy = false
    }
  }
}
function paint(result) {
  busy = false
  if (result.id === id || dirty) {
    const b = result.bitmap
    photo.width =
      by('guides').width =
      by('lettering').width =
      overlay.width =
        b.width
    photo.height =
      by('guides').height =
      by('lettering').height =
      overlay.height =
        b.height
    photo.getContext('2d').drawImage(b, 0, 0)
    histogram(photo, by('graph'))
    const g = overlay.getContext('2d')
    if (result.overlay) {
      const a = result.overlay
      for (let i = 0; i < a.length; i += 4) {
        a[i] = 255
        a[i + 1] = 35
        a[i + 2] = 75
        a[i + 3] *= 0.48
      }
      g.putImageData(new ImageData(a, b.width, b.height), 0, 0)
    }
    typeUI.repaint()
    if (tool === 'Crop') grid()
    if (
      !dirty &&
      !original &&
      tool !== 'Crop' &&
      !result.overlay &&
      refreshThumb
    ) {
      refreshThumb = false
      save(false)
    }
  }
  result.bitmap.close?.()
  if (dirty) requestAnimationFrame(run)
}
function grid() {
  const g = overlay.getContext('2d'),
    w = overlay.width,
    h = overlay.height
  const [x, y, r, b] = state.geo.box.map((v, i) => v * (i % 2 ? h : w))
  g.clearRect(0, 0, w, h)
  g.fillStyle = '#0009'
  g.fillRect(0, 0, w, h)
  g.clearRect(x, y, r - x, b - y)
  g.strokeStyle = 'white'
  g.lineWidth = Math.max(1, w / frame.clientWidth)
  g.strokeRect(x, y, r - x, b - y)
  for (const t of [1 / 3, 2 / 3]) {
    g.beginPath()
    g.moveTo(x + (r - x) * t, y)
    g.lineTo(x + (r - x) * t, b)
    g.moveTo(x, y + (b - y) * t)
    g.lineTo(r, y + (b - y) * t)
    g.stroke()
  }
  g.fillStyle = 'white'
  const n = g.lineWidth * 9
  for (const X of [x, r])
    for (const Y of [y, b]) g.fillRect(X - n / 2, Y - n / 2, n, n)
}
function fallback() {
  worker?.terminate()
  worker = null
  busy = false
  draw()
}
async function openProject(p, blob) {
  const token = ++loading
  refreshThumb = false
  try {
    const img = new Image()
    img.src = URL.createObjectURL(blob)
    try {
      await img.decode()
    } finally {
      URL.revokeObjectURL(img.src)
    }
    if (token !== loading) return
    const k = Math.min(1, 1152 / Math.max(img.width, img.height)),
      ctx = surface(
        Math.round(img.width * k) || 1,
        Math.round(img.height * k) || 1,
      )
    ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height)
    const bitmap =
      window.Worker && window.OffscreenCanvas && window.createImageBitmap
        ? await createImageBitmap(ctx.canvas).catch(() => null)
        : null
    if (token !== loading) return
    worker?.terminate()
    worker = null
    busy = false
    if (bitmap) {
      source = bitmap
      worker = new Worker('worker.js', { type: 'module' })
      worker.onmessage = (e) => (e.data.error ? fallback() : paint(e.data))
      worker.onerror = fallback
    }
    image = img
    preview = ctx.canvas
    photo.width = preview.width
    photo.height = preview.height
    photo.getContext('2d').drawImage(preview, 0, 0)
    project = p
    state = p.state
    history = []
    future = []
    checkpoint = copy(state)
    by('name').textContent = p.name
    dialog.close()
    maskIndex = 0
    ratio = 0
    zoom(1)
    switchTool('Light')
    buttons()
    await store('settings', 'last', p.id)
  } catch (e) {
    toast('Unable to open photo. Try JPEG or PNG.')
    console.error(e)
  }
}
function buttons() {
  by('undo').disabled = !history.length
  by('redo').disabled = !future.length
}
let refreshThumb = false
function save(refresh = true) {
  refreshThumb = refresh
  if (!project) return
  const t = document.createElement('canvas')
  t.width = 150
  t.height = 100
  t.getContext('2d').drawImage(photo.width ? photo : preview, 0, 0, 150, 100)
  if (state.texts?.length && !original && tool !== 'Crop')
    t.getContext('2d').drawImage(by('lettering'), 0, 0, 150, 100)
  project = {
    ...project,
    state,
    updated: Date.now(),
    thumb: t.toDataURL('image/jpeg', 0.75),
  }
  store('projects', project.id, copy(project)).catch(() =>
    toast('Could not save. Check storage.'),
  )
}
function commit(refresh = true) {
  if (JSON.stringify(state) !== JSON.stringify(checkpoint)) {
    history.push(checkpoint)
    future = []
    checkpoint = copy(state)
    // Bound edit history by both count and serialized brush data.
    if (history.length > 120) history.shift()
    if ((state.ops.length || state.masks.length) && history.length > 8) {
      const cap = Math.max(
        8,
        Math.floor(8000000 / JSON.stringify(state).length),
      )
      if (history.length > cap) history.splice(0, history.length - cap)
    }
    save()
    buttons()
  }
  if (refresh !== false) draw()
}
function change(fn, refresh = true) {
  fn()
  commit()
  if (refresh) build()
}
function travel(a, b) {
  if (!a.length) return
  b.push(checkpoint)
  state = copy((checkpoint = a.pop()))
  save()
  buttons()
  build()
  draw()
}
async function gallery() {
  modal('Projects')
  button(dialog, '＋  Import photo', () => by('file').click()).className =
    'blue'
  const all = await store('projects')
  for (const p of all.sort((a, b) => b.updated - a.updated)) {
    const r = row(dialog)
    const open = button(r, '', async () =>
      openProject(p, await store('images', p.id)),
    )
    open.style.cssText = 'flex:1;min-width:0;justify-content:start;padding:5px'
    el(open, 'img', '', 'thumb').src = p.thumb
    el(open, 'span', p.name).style.cssText =
      'overflow:hidden;text-overflow:ellipsis'
    button(r, 'Copy', async () => {
      const key = crypto.randomUUID()
      await store('images', key, await store('images', p.id))
      await store('projects', key, {
        ...p,
        id: key,
        name: p.name + ' copy',
        updated: Date.now(),
      })
      gallery()
    }).title = 'Duplicate project'
    if (p.id !== project.id)
      button(r, '×', async () => {
        if (confirm('Delete ' + p.name + '?')) {
          await store('projects', p.id, null)
          await store('images', p.id, null)
          gallery()
        }
      })
  }
}
by('file').onchange = async (e) => {
  const f = e.target.files[0]
  if (!f) return
  e.target.value = ''
  const key = crypto.randomUUID()
  await store('images', key, f)
  await openProject({ name: f.name, id: key, state: defaults() }, f)
  if (project.id === key) save()
}
function menu() {
  modal('Photo options')
  el(dialog, 'p', project.name + ' · ' + image.width + ' × ' + image.height)
  const r = row(dialog)
  button(r, 'Import photo', () => by('file').click())
  button(r, 'Copy adjustments', () => {
    clipboard = copy(state.look)
    store('settings', 'clip', clipboard)
    dialog.close()
    toast('Adjustments copied')
  })
  button(r, 'Paste adjustments', () => {
    change(() => (state.look = copy(clipboard)))
    dialog.close()
  }).disabled = !clipboard
  button(r, 'Reset all edits', () => {
    change(() => (state = defaults()))
    dialog.close()
  })
  el(
    dialog,
    'p',
    'Double-tap a slider to reset it. Pinch to zoom. Hold the split-view icon to compare. Tap a tool again to collapse its panel.',
  )
}
const actions = {
  projects: gallery,
  more: menu,
  undo: () => travel(history, future),
  redo: () => travel(future, history),
  minus: () => zoom(scale / 1.3),
  plus: () => zoom(scale * 1.3),
  zoom: () => zoom(1),
  full: () => {
    body.classList.toggle('focus')
    typeUI.repaint()
  },
  exportBtn: () => {
    modal('Export photo')
    exportPanel(dialog, image, state, project.name)
  },
  reset: resetTool,
  expand: () => {
    if (body.classList.contains('collapsed')) body.classList.remove('collapsed')
    else body.classList.toggle('big')
  },
}
for (const k of [...Object.keys(actions), 'compare']) {
  const b = by(k)
  b.innerHTML =
    (k === 'zoom' ? '' : icon(k)) +
    (b.textContent ? '<span>' + b.textContent + '</span>' : '')
  b.title =
    {
      more: 'Photo options',
      compare: 'Hold for original',
      full: 'Full screen',
      exportBtn: 'Export',
      plus: 'Zoom in',
      minus: 'Zoom out',
    }[k] || k
  b.onclick = actions[k] || null
}
by('compare').onpointerdown = (e) => {
  e.target.setPointerCapture(e.pointerId)
  original = true
  draw()
}
by('compare').onlostpointercapture = () => {
  original = false
  draw()
}
by('compare').oncontextmenu = (e) => e.preventDefault()
for (const k of [
  'Light',
  'Color',
  'Effects',
  'Text',
  'Detail',
  'Curves',
  'Mixer',
  'Grading',
  'Crop',
  'Masks',
  'Retouch',
  'Presets',
]) {
  const b = button(nav, k, () => {
    if (tool === k) {
      body.classList.toggle('collapsed')
      body.classList.remove('big')
    } else switchTool(k)
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  })
  b.innerHTML = icon(k) + k
}
function switchTool(k) {
  typeUI.leave()
  tool = k
  panel.scrollTop = 0
  pick = false
  anchor = null
  erase = false
  body.classList.remove('collapsed', 'big')
  for (const b of nav.children)
    b.classList.toggle('active', b.textContent === tool)
  build()
  draw()
}
function resetTool() {
  if (tool === 'Text') return typeUI.reset()
  change(() => {
    if (groups[tool])
      for (const k of groups[tool].split(' ')) delete state.look[k]
    else if (tool === 'Crop') {
      state.geo = defaults().geo
      ratio = 0
    } else if (tool === 'Masks') state.masks = []
    else if (tool === 'Retouch') state.ops = []
    else if (tool === 'Presets') state.look = {}
    else
      delete state.look[
        { Curves: 'curves', Mixer: 'mix', Grading: 'grade' }[tool]
      ]
  })
}
function slider(obj, k, min = -100, max = 100, init = 0, step = 1, fn = draw) {
  const l = el(
      panel,
      'label',
      {
        Noise: 'Noise reduction',
        size: 'Size',
        leading: 'Line spacing (%)',
        spacing: 'Letter spacing',
        gradientAngle: 'Gradient angle',
        arc: 'Arch',
        outline: 'Outline thickness',
        x: 'Horizontal (%)',
        y: 'Vertical (%)',
      }[k] || k[0].toUpperCase() + k.slice(1),
    ),
    o = el(l, 'output'),
    s = el(l, 'input')
  Object.assign(s, { type: 'range', min, max, step, value: obj[k] ?? init })
  function style() {
    const v = +s.value,
      a = ((v - min) / (max - min)) * 100,
      b = ((init - min) / (max - min)) * 100
    o.textContent =
      (v > 0 && min < 0 ? '+' : '') + (step < 1 ? v.toFixed(2) : v)
    s.style.setProperty(
      '--track',
      {
        Temperature: 'linear-gradient(90deg,#458dff,#ffd55d)',
        Tint: 'linear-gradient(90deg,#52db96,#f577cf)',
        Hue: 'linear-gradient(90deg,red,yellow,lime,cyan,blue,magenta,red)',
      }[k] ||
        'linear-gradient(90deg,#494d55 ' +
          Math.min(a, b) +
          '%,#438fff ' +
          Math.min(a, b) +
          '% ' +
          Math.max(a, b) +
          '%,#494d55 ' +
          Math.max(a, b) +
          '%)',
    )
  }
  style()
  s.oninput = () => {
    obj[k] = +s.value
    style()
    fn()
  }
  s.onchange = () => {
    commit()
    if (
      tool === 'Text' &&
      (k === 'weight' ||
        k === 'x' ||
        k === 'y' ||
        k === 'rotation' ||
        k === 'size')
    )
      build()
  }
  let last = 0,
    x = 0
  let startX
  s.onpointerdown = (e) => (startX = e.clientX)
  s.onpointerup = (e) => {
    if (Math.abs(e.clientX - startX) > 8) {
      last = 0
      return
    }
    if (Date.now() - last < 450 && Math.abs(x - e.clientX) < 24) {
      s.value = init
      s.oninput()
      commit()
      last = 0
    } else {
      last = Date.now()
      x = e.clientX
    }
  }
}
function sliders(o, keys) {
  for (const k of keys.split(' '))
    k === 'Exposure'
      ? slider(o, k, -4, 4, 0, 0.05)
      : slider(o, k, ['Noise', 'Grain', 'Sharpness'].includes(k) ? 0 : -100)
}
function build() {
  panel.replaceChildren()
  by('expand').innerHTML = tool + icon('expand')
  by('reset').disabled = false
  by('reset').innerHTML = icon('reset') + ' Reset'
  if (tool === 'Text') return typeUI.controls()
  const s = state.look
  if (groups[tool]) {
    if (tool === 'Color')
      button(
        row(),
        'White balance eyedropper',
        () => {
          pick = !pick
          build()
          if (pick) toast('Tap a neutral area')
        },
        pick,
      )
    sliders(s, groups[tool])
  } else if (tool === 'Mixer') {
    const hues = {
      Red: 0,
      Orange: 0.5,
      Yellow: 1,
      Green: 2,
      Aqua: 3,
      Blue: 4,
      Purple: 4.5,
      Magenta: 5,
    }
    const r = row()
    for (const [name, h] of Object.entries(hues)) {
      const b = button(r, '', () => {
        color = h
        build()
      })
      b.title = name
      b.style.cssText =
        'min-height:28px;width:28px;padding:0;background:hsl(' +
        h * 60 +
        ' 85% 55%);border-radius:50%;border:' +
        (color === h ? '3px solid white' : '2px solid #222')
    }
    el(
      panel,
      'small',
      Object.keys(hues).find((k) => hues[k] === color),
    )
    s.mix ??= {}
    sliders((s.mix[color] ??= {}), 'Hue Saturation Luminance')
  } else if (tool === 'Curves' || tool === 'Grading') pad(s)
  else if (tool === 'Crop') {
    const g = state.geo,
      r = row()
    select(
      r,
      ['Free', '1:1', '4:3', '3:2', '4:5', '9:16', '16:9'],
      ratio || 'Free',
      (v) => {
        ratio = v === 'Free' ? 0 : v
        change(() => {
          const [a, b] = v.split(':').map(Number),
            k = ratio ? ((a / b) * overlay.height) / overlay.width : 1
          const W = Math.min(1, k),
            H = Math.min(1, 1 / k)
          g.box = [0.5 - W / 2, 0.5 - H / 2, 0.5 + W / 2, 0.5 + H / 2]
        })
      },
    )
    button(r, 'Rotate 90°', () =>
      change(() => {
        g.turn = (g.turn + 1) % 4
        g.box = [0, 0, 1, 1]
        ratio = 0
      }),
    )
    for (const k of ['Horizontal', 'Vertical'])
      button(
        r,
        'Flip ' + k.toLowerCase(),
        () => change(() => (g[k] = !g[k])),
        g[k],
      )
    el(
      panel,
      'small',
      'Drag corners to crop or drag inside to move. Switch tools to apply. Local edits follow the crop frame.',
    )
    slider(g, 'Straighten', -45, 45, 0, 0.1)
    slider(g, 'Keystone', -60, 60)
    slider(g, 'Skew', -60, 60)
  } else if (tool === 'Masks') {
    const r = row(),
      types = ['Brush', 'Linear', 'Radial', 'Color range', 'Luminance']
    const list = select(r, types, 'Brush', () => {})
    button(r, '＋ Add mask', () =>
      change(() => {
        maskIndex =
          state.masks.push({
            type: list.value,
            look: {},
            strokes: [],
            size: 12,
            feather: 70,
            opacity: 100,
            range: 22,
          }) - 1
        erase = false
        show = true
      }),
    )
    if (!state.masks.length)
      return el(panel, 'small', 'Choose a mask type and add it to start.')
    maskIndex = Math.min(maskIndex, state.masks.length - 1)
    const m = current(),
      a = row(),
      names = state.masks.map((v, i) => i + 1 + ' · ' + v.type)
    select(a, names, names[maskIndex], (v) => {
      maskIndex = names.indexOf(v)
      erase = false
      build()
      draw()
    })
    button(a, 'Delete', () => change(() => state.masks.splice(maskIndex, 1)))
    const b = row()
    button(
      b,
      'Overlay',
      () => {
        show = !show
        build()
        draw()
      },
      show,
    )
    button(
      b,
      'Eraser',
      () => {
        erase = !erase
        build()
      },
      erase,
    )
    el(
      panel,
      'small',
      erase || m.type === 'Brush'
        ? 'Paint on the photo.'
        : m.type === 'Luminance' || m.type === 'Color range'
          ? 'Tap the photo to sample a range.'
          : 'Drag on the photo to set the gradient.',
    )
    if (erase || m.type === 'Brush') slider(m, 'size', 1, 80, 12)
    if (m.type === 'Luminance' || m.type === 'Color range')
      slider(m, 'range', 1, 100, 22)
    slider(m, 'feather', 0, 100, 70)
    slider(m, 'opacity', 1, 100, 100)
    sliders(m.look, 'Exposure Contrast Saturation Sharpness Temperature Tint')
  } else if (tool === 'Retouch') {
    const r = row()
    select(r, ['Heal', 'Clone', 'Spot', 'Red eye', 'Blur'], mode, (v) => {
      mode = v
      anchor = null
      build()
    })
    if (['Heal', 'Clone'].includes(mode))
      button(
        r,
        'Set source',
        () => {
          anchor = null
          toast('Tap a source on the image')
        },
        !anchor,
      )
    el(
      panel,
      'small',
      mode === 'Blur'
        ? 'Paint the background to blur it.'
        : mode === 'Clone' || mode === 'Heal'
          ? 'Tap a source, then paint the destination.'
          : 'Tap or paint over the area.',
    )
    const opts = { size, opacity }
    slider(opts, 'size', 1, 65, 9, 1, () => (size = opts.size))
    slider(opts, 'opacity', 1, 100, 100, 1, () => (opacity = opts.opacity))
  } else presetPanel()
}
function pad(s) {
  const wheel = tool === 'Grading',
    r = row()
  const names = wheel
    ? ['Shadows', 'Midtones', 'Highlights']
    : ['RGB', 'Red', 'Green', 'Blue']
  select(r, names, names[wheel ? band : channel], (v) => {
    if (wheel) band = names.indexOf(v)
    else channel = names.indexOf(v)
    build()
  })
  const c = el(panel, 'canvas', '', wheel ? 'wheel' : '')
  c.id = 'pad'
  c.width = c.height = wheel ? 184 : 232
  const g = c.getContext('2d'),
    n = c.width
  let selected = -1
  const points = wheel
    ? null
    : (s.curves ??= Array.from({ length: 4 }, () => [
        [0, 0],
        [255, 255],
      ]))[channel]
  if (wheel) s.grade ??= {}
  function dot(x, y) {
    g.beginPath()
    g.arc(x, y, 6, 0, Math.PI * 2)
    g.fillStyle = 'white'
    g.fill()
    g.strokeStyle = '#222'
    g.stroke()
  }
  function paintPad() {
    g.clearRect(0, 0, n, n)
    if (wheel) {
      const [x, y] = s.grade[band] || [0, 0]
      return dot(((1 + x) * n) / 2, ((1 + y) * n) / 2)
    }
    g.fillStyle = '#101114'
    g.fillRect(0, 0, n, n)
    g.strokeStyle = '#333'
    for (let i = 1; i < 4; i++) {
      g.strokeRect(0, 0, (i * n) / 4, n)
      g.strokeRect(0, 0, n, (i * n) / 4)
    }
    g.beginPath()
    g.lineWidth = 2
    g.strokeStyle = ['white', '#f66', '#5e8', '#59f'][channel]
    points.forEach(([x, y]) => g.lineTo((x * n) / 255, n - (y * n) / 255))
    g.stroke()
    points.forEach(([x, y]) => dot((x * n) / 255, n - (y * n) / 255))
  }
  button(r, 'Clear', () =>
    change(() => {
      if (wheel) delete s.grade[band]
      else
        s.curves[channel] = [
          [0, 0],
          [255, 255],
        ]
    }),
  )
  c.onpointerdown = (e) => {
    c.setPointerCapture(e.pointerId)
    selected = -1
    move(e)
  }
  function move(e) {
    if (!c.hasPointerCapture(e.pointerId)) return
    const box = c.getBoundingClientRect(),
      u = (e.clientX - box.x) / box.width,
      v = (e.clientY - box.y) / box.height
    if (wheel) {
      const x = u * 2 - 1,
        y = v * 2 - 1,
        d = Math.max(1, Math.hypot(x, y))
      s.grade[band] = [x / d, y / d]
    } else {
      const x = Math.round(u * 255),
        y = Math.max(0, Math.min(255, Math.round((1 - v) * 255)))
      if (selected < 0) {
        selected = points.findIndex((p) => Math.abs(x - p[0]) < 13)
        if (selected < 0) {
          selected = points.findIndex((p) => p[0] > x)
          points.splice(selected, 0, [x, y])
        }
      }
      points[selected][1] = y
      if (selected && selected < points.length - 1)
        points[selected][0] = Math.max(
          points[selected - 1][0] + 1,
          Math.min(points[selected + 1][0] - 1, x),
        )
    }
    paintPad()
    draw()
  }
  c.onpointermove = move
  c.onlostpointercapture = commit
  paintPad()
}
function saveCustom() {
  store('settings', 'custom', custom)
  build()
}
function presetPanel() {
  const r = row()
  button(r, 'Save preset', () => {
    const name = prompt('Preset name')
    if (name?.trim()) {
      custom.push({ name, look: copy(state.look) })
      saveCustom()
    }
  })
  button(r, 'Import', () => by('json').click())
  for (const [i, p] of custom.entries()) {
    const a = row()
    button(a, p.name, () =>
      change(() => (state.look = copy(p.look))),
    ).style.maxWidth = '100%'
    button(a, 'Rename', () => {
      const n = prompt('New name', p.name)
      if (n?.trim()) {
        p.name = n
        saveCustom()
      }
    })
    button(a, 'Export', () =>
      download(
        new Blob([JSON.stringify(p)], { type: 'application/json' }),
        p.name + '.json',
      ),
    )
    button(a, 'Delete', () => {
      custom.splice(i, 1)
      saveCustom()
    })
  }
  const a = row()
  for (const [k, v] of Object.entries(presets))
    button(
      a,
      k,
      () => change(() => (state.look = copy(v))),
      JSON.stringify(v) === JSON.stringify(state.look),
    )
}
by('json').onchange = async (e) => {
  try {
    const f = e.target.files[0]
    if (!f || f.size > 100000) throw Error()
    const p = JSON.parse(await f.text())
    if (
      typeof p.name !== 'string' ||
      !p.look ||
      typeof p.look !== 'object' ||
      Array.isArray(p.look)
    )
      throw Error()
    const num = (v) => Number.isFinite(v) && Math.abs(v) <= 100
    for (const [key, v] of Object.entries(p.look)) {
      if (key === 'curves') {
        if (
          v.length !== 4 ||
          !v.every(
            (a) =>
              a[0][0] === 0 &&
              a.at(-1)[0] === 255 &&
              a.every(
                ([x, y], i) =>
                  Number.isInteger(x) &&
                  Number.isFinite(y) &&
                  y >= 0 &&
                  y <= 255 &&
                  (!i || x > a[i - 1][0]),
              ),
          )
        )
          throw Error()
      } else if (key === 'grade') {
        if (
          !Object.values(v).every(
            (a) => Array.isArray(a) && a.length === 2 && a.every(num),
          )
        )
          throw Error()
      } else if (key === 'mix') {
        if (
          !Object.entries(v).every(
            ([h, a]) => num(+h) && Object.values(a).every(num),
          )
        )
          throw Error()
      } else if (
        !Object.values(groups).join(' ').split(' ').includes(key) ||
        !num(v)
      )
        throw Error()
    }
    custom.push(p)
    saveCustom()
  } catch {
    toast('Invalid PixelForge preset')
  }
  e.target.value = ''
}
const fingers = new Map(),
  limit = (x) => Math.min(1, Math.max(0, x))
let drag, distance, startScale
function position(e) {
  const b = frame.getBoundingClientRect()
  return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]
}
function sample(x, y) {
  return Array.from(
    photo
      .getContext('2d')
      .getImageData(
        Math.min(photo.width - 1, (x * photo.width) | 0),
        Math.min(photo.height - 1, (y * photo.height) | 0),
        1,
        1,
      )
      .data.slice(0, 3),
  )
}
function pinch() {
  const [a, b] = fingers.values()
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}
stage.onpointerdown = (e) => {
  stage.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId, e)
  if (typeUI.down(e, fingers)) {
    drag = null
    return
  }
  if (fingers.size > 1) {
    if (drag?.edit) {
      state = copy(checkpoint)
      build()
      draw()
    }
    drag = null
    distance = pinch() || 1
    startScale = scale
    return
  }
  const [x, y] = position(e)
  drag = { x, y, X: e.clientX, Y: e.clientY, pan }
  if ([x, y].some((v) => v < 0 || v > 1) || body.classList.contains('focus'))
    return
  if (pick) {
    const [r, g, b] = sample(x, y)
    pick = false
    change(() => {
      state.look.Temperature = Math.round(
        Math.max(
          -100,
          Math.min(100, (state.look.Temperature || 0) + (b - r) / 1.3),
        ),
      )
      state.look.Tint = Math.round(
        Math.max(
          -100,
          Math.min(100, (state.look.Tint || 0) + (g - (r + b) / 2) / 0.83),
        ),
      )
    })
  } else if (tool === 'Crop') {
    const [a, b, c, d] = state.geo.box,
      box = frame.getBoundingClientRect()
    drag.box = [a, b, c, d]
    drag.edit = true
    const X = Math.abs(a - x) < Math.abs(c - x) ? a : c,
      Y = Math.abs(b - y) < Math.abs(d - y) ? b : d
    if (Math.hypot((x - X) * box.width, (y - Y) * box.height) < 36) {
      drag.x = X === a ? c : a
      drag.y = Y === b ? d : b
      drag.corner = true
    } else if (x > a && x < c && y > b && y < d) drag.move = true
  } else if (tool === 'Masks' && current()) {
    const m = current()
    drag.edit = true
    if (erase || m.type === 'Brush') {
      drag.stroke = {
        points: [[x, y]],
        size: m.size,
        opacity: m.opacity,
        feather: m.feather,
        erase,
      }
      m.strokes.push(drag.stroke)
    } else if (['Linear', 'Radial'].includes(m.type)) {
      drag.line = true
      m.line = [x, y, x + 0.01, y]
    } else m.sample = sample(x, y)
    draw()
  } else if (tool === 'Retouch') {
    const sourceMode = ['Clone', 'Heal'].includes(mode)
    if (sourceMode && !anchor) {
      anchor = [x, y]
      toast('Source set')
      build()
      return
    }
    drag.edit = true
    drag.stroke = { type: mode, points: [[x, y]], size, opacity }
    if (sourceMode)
      Object.assign(drag.stroke, { dx: anchor[0] - x, dy: anchor[1] - y })
    state.ops.push(drag.stroke)
    draw()
  }
}
stage.onpointermove = (e) => {
  if (!fingers.has(e.pointerId)) return
  fingers.set(e.pointerId, e)
  if (typeUI.move(fingers)) return
  if (fingers.size > 1) return zoom((startScale * pinch()) / distance)
  if (!drag) return
  let [x, y] = position(e).map(limit)
  const { x: a, y: b } = drag
  if (drag.box) {
    if (drag.move) {
      const [l, t, r, d] = drag.box,
        dx = Math.max(-l, Math.min(1 - r, x - a)),
        dy = Math.max(-t, Math.min(1 - d, y - b))
      state.geo.box = [l + dx, t + dy, r + dx, d + dy]
    } else {
      if (ratio) {
        const [u, v] = ratio.split(':').map(Number),
          k = ((u / v) * overlay.height) / overlay.width
        const width = Math.min(Math.abs(x - a), Math.abs(y - b) * k)
        x = a + Math.sign(x - a) * width
        y = b + (Math.sign(y - b) * width) / k
      }
      if (Math.abs(x - a) < 0.025 || Math.abs(y - b) < 0.025) return
      state.geo.box = [
        Math.min(a, x),
        Math.min(b, y),
        Math.max(a, x),
        Math.max(b, y),
      ]
    }
    grid()
  } else if (drag.line) {
    current().line = [a, b, x, y]
    draw()
  } else if (drag.stroke) {
    const s = drag.stroke,
      [u, v] = s.points.at(-1),
      n = Math.ceil(
        (Math.hypot(x - u, ((y - v) * photo.height) / photo.width) * 450) /
          s.size,
      )
    for (let i = 1; i <= n; i++)
      s.points.push([u + ((x - u) * i) / n, v + ((y - v) * i) / n])
    draw()
  } else if (scale > 1) {
    pan = [e.clientX - drag.X + drag.pan[0], e.clientY - drag.Y + drag.pan[1]]
    fit()
  }
}
stage.onpointerup = stage.onpointercancel = (e) => {
  fingers.delete(e.pointerId)
  if (typeUI.up()) {
    drag = null
    return
  }
  if (drag?.edit) commit()
  drag = null
}
stage.onwheel = (e) => {
  e.preventDefault()
  zoom(scale * Math.exp(-e.deltaY / 600))
}
async function start() {
  let p
  try {
    await initFonts(store)
    custom = (await store('settings', 'custom')) || []
    clipboard = await store('settings', 'clip')
    const last = await store('settings', 'last')
    if (last) p = await store('projects', last)
    if (p) {
      const originalFile = await store('images', last)
      if (originalFile) {
        await openProject(p, originalFile)
        if (image) return
      }
    }
  } catch {
    toast('Local storage unavailable')
  }
  const blob = await (await fetch('lake.jpg')).blob()
  p = { name: 'Alpine Lake.jpg', id: 'lake', state: defaults() }
  await openProject(p, blob)
  await store('images', 'lake', blob)
  save()
}
start()
if ('serviceWorker' in navigator)
  navigator.serviceWorker
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((r) => {
      if (navigator.onLine) r.update().catch(() => {})
    })
    .catch(() => toast('Offline cache unavailable'))
