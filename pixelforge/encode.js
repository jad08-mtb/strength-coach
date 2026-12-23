import { render } from './engine.js'
export async function encode(img, W, H, state, type, quality) {
  const texts = state.texts?.filter((l) => !l.hidden) || []
  let paintText
  if (texts.length) {
    const { ready } = await import('./fonts.js')
    await ready(texts)
    paintText = (await import('./lettering.js')).paintText
  }
  const { canvas } = render(img, W, H, state)
  try {
    if (paintText) paintText(canvas.getContext('2d'), texts)
    if (type === 'image/jpeg') {
      const c = canvas.getContext('2d')
      c.globalCompositeOperation = 'destination-over'
      c.fillStyle = 'white'
      c.fillRect(0, 0, W, H)
    }
    return await (canvas.convertToBlob
      ? canvas.convertToBlob({ type, quality })
      : new Promise((r) => canvas.toBlob(r, type, quality)))
  } finally {
    canvas.width = 1
  }
}
if (typeof document === 'undefined') {
  self.onmessage = async ({ data }) => {
    try {
      self.postMessage(await encode(...data))
    } catch (e) {
      self.postMessage(null)
    } finally {
      data[0].close()
    }
  }
}
