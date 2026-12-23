import { encode } from './encode.js'
import { dims } from './engine.js'
export function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export function exportPanel(dialog, img, state, name) {
  const [w, h] = dims(img.width, img.height, state.geo)
  dialog.insertAdjacentHTML(
    'beforeend',
    '<p>Crop resolution · ' +
      w +
      ' × ' +
      h +
      '</p><select><option>JPEG</option><option>PNG</option><option>WebP</option></select><div class=row><input aria-label=Width type=number style="width:42%" value=' +
      w +
      '> × <input aria-label=Height type=number style="width:42%" value=' +
      h +
      '></div><label>Quality <output>95%</output><input type=range min=1 max=100 value=95></label><p></p><div class=row><button class=blue>Download</button><button>Share</button></div>',
  )
  const [x, y, q] = dialog.querySelectorAll('input'),
    fmt = dialog.querySelector('select'),
    info = dialog.querySelectorAll('p')[1],
    [save, share] = dialog.querySelectorAll('.row:last-child button')
  let file,
    timer,
    revision = 0,
    cancel
  dialog.onclose = () => {
    clearTimeout(timer)
    cancel?.()
    dialog.onclose = null
  }
  async function prepare(id, ...args) {
    if (
      state.texts?.some((l) => !l.hidden) ||
      !window.OffscreenCanvas ||
      !window.createImageBitmap ||
      !window.Worker
    )
      return encode(img, ...args)
    try {
      const bitmap = await createImageBitmap(img)
      if (id !== revision || !dialog.open) {
        bitmap.close()
        return
      }
      const worker = new Worker('encode.js', { type: 'module' })
      const blob = await new Promise((resolve) => {
        cancel = () => {
          worker.terminate()
          resolve(null)
        }
        worker.onmessage = (e) => {
          resolve(e.data)
          worker.terminate()
        }
        worker.onerror = cancel
        worker.postMessage([bitmap, ...args], [bitmap])
      })
      if (blob || id !== revision || !dialog.open) return blob
    } catch {}
    return encode(img, ...args)
  }
  function update(e) {
    if (e?.target === x) y.value = Math.round((x.value * h) / w)
    if (e?.target === y) x.value = Math.round((y.value * w) / h)
    const id = ++revision,
      W = +x.value,
      H = +y.value
    cancel?.()
    file = null
    save.disabled = share.disabled = true
    q.parentNode.hidden = fmt.value === 'PNG'
    dialog.querySelector('output').textContent = q.value + '%'
    clearTimeout(timer)
    if (
      !Number.isInteger(W) ||
      !Number.isInteger(H) ||
      W < 1 ||
      H < 1 ||
      W * H > 40000000 ||
      Math.max(W, H) > 16384
    )
      return (info.textContent =
        'Enter positive dimensions up to 40 MP and 16384 px per side.')
    info.textContent = 'Preparing file…'
    timer = setTimeout(async () => {
      if (!dialog.open || !info.isConnected) return
      try {
        const type = 'image/' + fmt.value.toLowerCase()
        const blob = await prepare(id, W, H, state, type, q.value / 100)
        if (id !== revision) return
        if (!blob || blob.type !== type)
          throw Error('Unsupported format. Try PNG or JPEG.')
        file = new File(
          [blob],
          name.replace(/\.[^.]+$/, '') + '-PixelForge.' + type.slice(6),
          { type },
        )
        info.textContent =
          (blob.size / 1048576).toFixed(2) + ' MB · ' + W + ' × ' + H
        save.disabled = false
        share.hidden = !navigator.canShare?.({ files: [file] })
        share.disabled = false
      } catch (err) {
        info.textContent = err.message + ' Try smaller dimensions.'
      }
    }, 350)
  }
  share.onclick = async () => {
    try {
      await navigator.share({ files: [file] })
    } catch (e) {
      if (e.name !== 'AbortError') info.textContent = e.message
    }
  }
  save.onclick = () => download(file, file.name)
  for (const el of [fmt, x, y, q]) el.oninput = update
  let last = 0
  q.onpointerup = () => {
    if (Date.now() - last < 450) {
      q.value = 95
      update()
    }
    last = Date.now()
  }
  update()
}
