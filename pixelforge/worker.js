import { render, geometry } from './engine.js'
import { accelerate } from './gpu.js'
let image
onmessage = ({ data: { source, args, id } }) => {
  try {
    if (source) {
      image?.close()
      image = source
    }
    const [w, h, s, original] = args
    let bitmap, overlay
    if (
      !original &&
      !s.masks.length &&
      !s.ops.length &&
      !s.geo.Skew &&
      !s.geo.Keystone &&
      Object.keys(s.look).length
    ) {
      bitmap = accelerate(geometry(image, w, h, s.geo).canvas, s.look)
    }
    if (!bitmap) {
      const result = render(image, ...args)
      bitmap = result.canvas.transferToImageBitmap()
      overlay = result.overlay
    }
    postMessage({ bitmap, overlay, id }, [
      bitmap,
      ...(overlay ? [overlay.buffer] : []),
    ])
  } catch (e) {
    postMessage({ error: e.message })
  }
}
