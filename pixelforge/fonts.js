import { catalog } from './catalog.js'
const packs = new Map(),
  faces = new Map()
let store,
  imported = {},
  favorites = new Set()
export async function initFonts(adapter) {
  store = adapter
  imported = (await store('settings', 'type.library')) || {}
  favorites = new Set((await store('settings', 'type.favorites')) || [])
}
export const meta = (id) => catalog[id] || imported[id]
export const family = (id) => 'PF_' + id.replaceAll('-', '_')
async function bytes(id) {
  const f = meta(id)
  if (!f) throw Error('Font missing. Choose another font.')
  if (!f.pack) return store('settings', 'type.file.' + id)
  if (!packs.has(f.pack)) {
    packs.set(
      f.pack,
      fetch('./faces' + f.pack + '.bin')
        .then((r) => {
          if (!r.ok) throw Error('Font pack unavailable')
          return r.arrayBuffer()
        })
        .catch((e) => {
          packs.delete(f.pack)
          throw e
        }),
    )
  }
  return (await packs.get(f.pack)).slice(f.offset, f.offset + f.size)
}
async function register(id, data) {
  const face = await new FontFace(family(id), data).load()
  document.fonts.add(face)
  return face
}
export function loadFace(id) {
  if (!faces.has(id))
    faces.set(
      id,
      bytes(id)
        .then((data) => register(id, data))
        .catch((e) => {
          faces.delete(id)
          throw e
        }),
    )
  return faces.get(id)
}
export const ready = (layers) =>
  Promise.all(layers.filter((l) => !l.hidden).map((l) => loadFace(l.font)))
export function fontBrowser({
  modal,
  dialog,
  el,
  button,
  row,
  select,
  choose,
  active,
  refresh,
}) {
  modal('Fonts')
  dialog.addEventListener('close', refresh, { once: true })
  const header = row(dialog),
    input = el(header, 'input')
  input.type = 'search'
  input.placeholder = 'Search fonts'
  input.className = 'fontSearch'
  const category = select(
    header,
    [
      'All',
      'Favorites',
      'Imported',
      ...new Set(Object.values(catalog).map((f) => f.category)),
    ],
    'All',
    list,
  )
  const file = el(dialog, 'input')
  file.hidden = true
  file.type = 'file'
  file.accept = '.ttf,.otf,.woff,.woff2'
  const actions = row(dialog)
  button(actions, 'Import font', () => file.click())
  const a = el(actions, 'a', 'Licenses')
  a.href = './FONT-LICENSES.txt'
  a.target = '_blank'
  const status = el(dialog, 'small'),
    scroll = el(dialog, 'div', '', 'fontList')
  let iteration = 0
  file.onchange = async () => {
    const f = file.files[0]
    if (!f) return
    file.value = ''
    try {
      if (!/\.(ttf|otf|woff2?)$/i.test(f.name)) throw Error()
      const id = 'custom-' + crypto.randomUUID(),
        data = await f.arrayBuffer()
      const face = await register(id, data)
      await store('settings', 'type.file.' + id, data)
      imported[id] = {
        name: f.name.replace(/\.[^.]+$/, ''),
        category: 'Imported',
      }
      await store('settings', 'type.library', imported)
      faces.set(id, Promise.resolve(face))
      input.value = ''
      category.value = 'Imported'
      list()
    } catch {
      status.textContent =
        'Import failed. Check the font file and available storage.'
    }
  }
  async function list() {
    const token = ++iteration
    const query = input.value.trim().toLowerCase(),
      filter = category.value
    const items = Object.entries({ ...catalog, ...imported })
      .filter(
        ([id, f]) =>
          f.name.toLowerCase().includes(query) &&
          (filter === 'All' ||
            filter === f.category ||
            (filter === 'Favorites' && favorites.has(id))),
      )
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
    scroll.replaceChildren()
    scroll.scrollTop = 0
    status.textContent = items.length + ' fonts'
    for (const [id, f] of items) {
      if (token !== iteration || !dialog.open || !scroll.isConnected) return
      const item = row(scroll),
        star = button(item, favorites.has(id) ? '★' : '☆', async () => {
          if (favorites.has(id)) favorites.delete(id)
          else favorites.add(id)
          star.textContent = favorites.has(id) ? '★' : '☆'
          await store('settings', 'type.favorites', [...favorites])
          if (filter === 'Favorites') list()
        })
      star.title = 'Favorite ' + f.name
      const b = button(
        item,
        f.name,
        () => {
          choose(id)
          dialog.close()
        },
        active === id,
      )
      b.classList.add('typeSample')
      b.disabled = true
      loadFace(id)
        .then(() => {
          b.style.fontFamily = family(id)
          b.disabled = false
        })
        .catch(() => {
          b.textContent = f.name + ' (unavailable)'
        })
      if (!imported[id]) continue
      button(item, 'Rename', async () => {
        const name = prompt('Font name', f.name)?.trim()
        if (!name) return
        f.name = name
        await store('settings', 'type.library', imported)
        list()
      })
      button(item, 'Delete', async () => {
        const projects = await store('projects')
        if (
          projects.some((p) => p.state.texts?.some((l) => l.font === id)) ||
          id === active
        ) {
          status.textContent =
            'Replace this font in saved projects before deleting it.'
          return
        }
        if (!confirm('Delete ' + f.name + ' from this device?')) return
        delete imported[id]
        favorites.delete(id)
        await store('settings', 'type.library', imported)
        await store('settings', 'type.favorites', [...favorites])
        await store('settings', 'type.file.' + id, null)
        if (faces.has(id)) document.fonts.delete(await faces.get(id))
        faces.delete(id)
        list()
      })
    }
  }
  input.oninput = list
  list()
}
