import { fontBrowser, meta, ready, family, loadFace } from './fonts.js'
import { makeLayer, paintText, rad } from './lettering.js'
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const wrap = (a) => ((a + 540) % 360) - 180
const hex = (rgb) =>
  '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')
export function typography(api) {
  const {
    panel,
    frame,
    el,
    button,
    row,
    slider,
    change,
    commit,
    build,
    toast,
    sample,
  } = api
  const canvas = document.querySelector('#lettering'),
    marks = document.querySelector('#guides')
  const layers = () => api.state().texts || []
  let id,
    tab = 'Type',
    picker,
    boxes = [],
    gesture,
    guides = [],
    version = 0
  const selected = () => layers().find((l) => l.id === id)
  function repaint() {
    const token = ++version
    const c = canvas.getContext('2d')
    c.clearRect(0, 0, canvas.width, canvas.height)
    boxes = []
    decorate()
    if (api.hide() || !layers().length) return
    ready(layers())
      .then(() => {
        if (token !== version) return
        boxes = paintText(c, layers())
        decorate()
      })
      .catch((e) => {
        if (token === version) toast(e.message)
      })
  }
  function decorate() {
    const g = marks.getContext('2d'),
      w = marks.width,
      h = marks.height
    g.clearRect(0, 0, w, h)
    if (!api.active() || api.hide()) return
    const box = boxes.find((b) => b.id === id)
    if (!box) return
    const k = w / Math.max(1, frame.clientWidth)
    g.save()
    g.lineWidth = k
    g.strokeStyle = '#76baff'
    for (const [axis, v] of guides) {
      g.beginPath()
      g.moveTo(axis === 'x' ? v : 0, axis === 'y' ? v : 0)
      g.lineTo(axis === 'x' ? v : w, axis === 'y' ? v : h)
      g.stroke()
    }
    g.translate(box.x, box.y)
    g.rotate(rad(box.rotation))
    if (selected()?.locked) g.setLineDash([5 * k, 4 * k])
    const x = box.w / 2 + 4 * k,
      y = box.h / 2 + 4 * k
    g.strokeRect(-x, -y, x * 2, y * 2)
    g.fillStyle = 'white'
    if (!selected()?.locked)
      for (const a of [-x, x])
        for (const b of [-y, y]) g.fillRect(a - 2 * k, b - 2 * k, 4 * k, 4 * k)
    g.restore()
  }
  function update(fn) {
    change(fn)
    repaint()
  }
  function selectLayer(l) {
    id = l.id
    build()
    decorate()
  }
  function add(base) {
    const l = base
      ? {
          ...base,
          id: crypto.randomUUID(),
          x: Math.min(95, base.x + 4),
          y: Math.min(95, base.y + 6),
          locked: false,
          hidden: false,
        }
      : makeLayer(layers().length)
    id = l.id
    picker = null
    tab = 'Type'
    panel.scrollTop = 0
    update(() => {
      ;(api.state().texts ??= []).push(l)
    })
  }
  function controls() {
    const all = layers()
    if (!selected()) {
      id = all.at(-1)?.id
      picker = null
    }
    const l = selected()
    document.querySelector('#reset').disabled = !l || l.locked
    const head = row()
    head.classList.add('typeBar')
    button(head, '＋ Text', () => add()).className = 'blue'
    if (!l) {
      el(
        panel,
        'p',
        'Add a text layer, then drag it on the photo. Pinch with two fingers to resize and rotate.',
      )
      return
    }
    for (const key of ['Type', 'Style', 'Move', 'Layers'])
      button(
        head,
        key === 'Layers' ? key + ' ' + all.length : key,
        () => {
          tab = key
          picker = null
          panel.scrollTop = 0
          build()
        },
        tab === key,
      )
    if (tab === 'Layers') {
      for (const item of [...all].reverse()) {
        const r = row()
        r.classList.add('layerRow')
        const b = button(
          r,
          item.text.trim() || 'Empty text',
          () => selectLayer(item),
          item === l,
        )
        b.className += ' layerName'
        button(r, item.hidden ? 'Show' : 'Hide', () =>
          update(() => (item.hidden = !item.hidden)),
        )
        button(r, item.locked ? 'Unlock' : 'Lock', () =>
          update(() => (item.locked = !item.locked)),
        )
      }
      const actions = row(),
        i = all.indexOf(l)
      button(actions, 'Duplicate', () => add(l))
      for (const [title, delta] of [
        ['Raise', 1],
        ['Lower', -1],
      ]) {
        button(actions, title, () =>
          update(() => {
            all.splice(i, 1)
            all.splice(i + delta, 0, l)
          }),
        ).disabled = l.locked || !all[i + delta]
      }
      button(actions, 'Delete', () =>
        update(() => {
          all.splice(i, 1)
          id = all.at(-1)?.id
        }),
      ).disabled = l.locked
      return
    }
    if (l.locked || l.hidden) {
      button(row(), l.locked ? 'Unlock layer' : 'Show layer', () =>
        update(() => {
          if (l.locked) l.locked = false
          else l.hidden = false
        }),
      )
      return
    }
    function slide(k, min, max, step = 1) {
      slider(l, k, min, max, makeLayer()[k], step, repaint)
    }
    function toggle(r, title, k) {
      button(r, title, () => update(() => (l[k] = !l[k])), l[k])
    }
    function color(k, title) {
      const r = row()
      r.classList.add('colorRow')
      el(r, 'span', title)
      const swatch = el(r, 'input')
      swatch.type = 'color'
      swatch.value = l[k]
      swatch.setAttribute('aria-label', title)
      const field = el(r, 'input')
      field.value = l[k]
      field.maxLength = 7
      field.setAttribute('aria-label', title + ' HEX')
      const pick = button(
        r,
        picker === k ? 'Cancel' : 'Pick',
        () => {
          picker = picker === k ? null : k
          build()
          if (picker) toast('Tap a color on the photo')
        },
        picker === k,
      )
      pick.title = 'Eyedropper'
      const channels = row()
      channels.classList.add('channels')
      const nums = ['R', 'G', 'B'].map((key, i) => {
        const lab = el(channels, 'label', key),
          n = el(lab, 'input')
        Object.assign(n, {
          type: 'number',
          min: 0,
          max: 255,
          inputMode: 'numeric',
        })
        n.oninput = () => {
          if (n.value && n.validity.valid)
            set(hex(nums.map((x) => Number(x.value))), n)
        }
        n.onchange = () => {
          set(l[k])
          commit()
        }
        return n
      })
      function set(value, source) {
        l[k] = value
        if (source !== field) field.value = value
        swatch.value = value
        nums.forEach((n, i) => {
          if (n !== source)
            n.value = parseInt(value.slice(i * 2 + 1, i * 2 + 3), 16)
        })
        if (source) repaint()
      }
      set(l[k])
      swatch.oninput = () => set(swatch.value, swatch)
      swatch.onchange = commit
      field.oninput = () => {
        if (/^#?[a-f0-9]{6}$/i.test(field.value))
          set('#' + field.value.slice(-6), field)
      }
      field.onchange = () => {
        set(l[k])
        commit()
      }
    }
    if (tab === 'Type') {
      const text = el(panel, 'textarea')
      text.value = l.text
      text.rows = 2
      text.placeholder = 'Enter text'
      text.setAttribute('aria-label', 'Layer text')
      text.oninput = () => {
        l.text = text.value
        repaint()
        commit(false)
      }
      const r = row(),
        b = button(r, (meta(l.font)?.name || 'Choose font') + '  ▾', () =>
          fontBrowser({
            ...api,
            active: l.font,
            refresh: build,
            choose: (font) => update(() => (l.font = font)),
          }),
        )
      b.classList.add('fontChoice')
      loadFace(l.font)
        .then(() => (b.style.fontFamily = family(l.font)))
        .catch(() => {})
      button(
        r,
        'Bold',
        () =>
          update(() => {
            l.weight = l.weight > 400 ? 400 : 700
            l.bold = l.weight > 400
          }),
        l.weight > 400,
      )
      toggle(r, 'Italic', 'italic')
      slide('size', 5, 500)
      slide('weight', 400, 900, 50)
      slide('spacing', -10, 80)
      slide('leading', 50, 300)
      const a = row()
      for (const align of ['left', 'center', 'right'])
        button(
          a,
          align,
          () => update(() => (l.align = align)),
          align === l.align,
        )
      slide('arc', -250, 250)
    } else if (tab === 'Style') {
      color('fill', 'Fill')
      slide('opacity', 0, 100)
      toggle(row(), 'Gradient', 'gradient')
      if (l.gradient) {
        color('end', 'End')
        slide('gradientAngle', -180, 180)
      }
      slide('outline', 0, 40, 0.5)
      color('stroke', 'Outline')
      toggle(row(), 'Shadow', 'shadow')
      if (l.shadow) {
        color('shade', 'Shadow')
        slide('blur', 0, 100)
        slide('distance', 0, 150)
        slide('angle', -180, 180)
      }
      toggle(row(), 'Background', 'background')
      if (l.background) {
        color('back', 'Backdrop')
        slide('padding', 0, 100)
      }
    } else {
      el(panel, 'small', 'Drag to align. Pinch and twist to resize and rotate.')
      for (const k of ['x', 'y', 'rotation', 'size']) {
        const min = k === 'rotation' ? -180 : k === 'size' ? 5 : 0,
          max = k === 'rotation' ? 180 : k === 'size' ? 500 : 100
        const r = row(),
          input = el(r, 'input')
        Object.assign(input, {
          type: 'number',
          value: l[k],
          step: 0.1,
          min,
          max,
        })
        input.setAttribute('aria-label', k)
        input.onchange = () =>
          update(() => (l[k] = clamp(+input.value, min, max)))
        for (const delta of [-0.1, 0.1])
          button(r, delta > 0 ? '+0.1' : '−0.1', () =>
            update(() => (l[k] = +clamp(l[k] + delta, min, max).toFixed(1))),
          )
        slide(k, min, max, 0.1)
      }
      button(row(), 'Center layer', () =>
        update(() => {
          l.x = l.y = 50
        }),
      )
    }
  }
  function point(e) {
    const r = frame.getBoundingClientRect()
    return [
      ((e.clientX - r.left) * canvas.width) / r.width,
      ((e.clientY - r.top) * canvas.height) / r.height,
    ]
  }
  function hit(e) {
    const [x, y] = point(e),
      pad = (canvas.width / frame.getBoundingClientRect().width) * 10
    return [...boxes].reverse().find((b) => {
      if (layers().find((l) => l.id === b.id)?.locked) return false
      const a = rad(b.rotation),
        dx = x - b.x,
        dy = y - b.y
      return (
        Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= b.w / 2 + pad &&
        Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= b.h / 2 + pad
      )
    })
  }
  function pose(points) {
    const [[x, y], [u, v] = [x, y]] = Array.from(points.values(), point)
    return {
      x: (x + u) / 2,
      y: (y + v) / 2,
      d: Math.hypot(u - x, v - y) || 1,
      a: (Math.atan2(v - y, u - x) * 180) / Math.PI,
    }
  }
  function down(e, points) {
    if (!api.active()) return false
    if (picker && selected() && !selected().locked && !selected().hidden) {
      const [x, y] = point(e)
      if (x < 0 || y < 0 || x > canvas.width || y > canvas.height) return false
      const k = picker
      picker = null
      update(
        () =>
          (selected()[k] = hex(sample(x / canvas.width, y / canvas.height))),
      )
      return true
    }
    if (points.size === 1) {
      const b = hit(e)
      if (!b) return false
      if (id !== b.id) selectLayer(layers().find((l) => l.id === b.id))
    } else if (!selected() || selected().locked || selected().hidden)
      return false
    gesture = { start: pose(points), layer: { ...selected() } }
    return true
  }
  function move(points) {
    if (!gesture) return false
    const { start, layer } = gesture,
      l = selected()
    if (!l || layer.id !== l.id) return false
    const now = pose(points)
    guides = []
    for (const axis of ['x', 'y']) {
      const dimension = axis === 'x' ? canvas.width : canvas.height
      let value = (layer[axis] * dimension) / 100 + now[axis] - start[axis]
      const targets = [
        dimension / 2,
        ...boxes.filter((b) => b.id !== id).map((b) => b[axis]),
      ]
      const snap = targets.find(
        (t) =>
          Math.abs(value - t) <
          (canvas.width * 5) / frame.getBoundingClientRect().width,
      )
      if (snap !== undefined) {
        value = snap
        guides.push([axis, snap])
      }
      l[axis] = +clamp((100 * value) / dimension, 0, 100).toFixed(2)
    }
    if (points.size === 2) {
      l.size = +clamp((layer.size * now.d) / start.d, 5, 500).toFixed(1)
      l.rotation = +wrap(layer.rotation + now.a - start.a).toFixed(1)
    }
    repaint()
    return true
  }
  function up() {
    if (!gesture) return false
    gesture = null
    guides = []
    commit(false)
    build()
    repaint()
    return true
  }
  return {
    controls,
    repaint,
    down,
    move,
    up,
    leave() {
      picker = null
      gesture = null
      guides = []
    },
    reset() {
      const l = selected()
      if (l && !l.locked)
        update(() =>
          Object.assign(l, makeLayer(), {
            id: l.id,
            text: l.text,
            hidden: l.hidden,
          }),
        )
    },
  }
}
