export function openLocalStore(databaseName) {
  const db = new Promise((resolve, reject) => {
    const req = indexedDB.open(databaseName, 1)
    req.onupgradeneeded = () =>
      ['projects', 'images', 'settings'].forEach((k) =>
        req.result.createObjectStore(k),
      )
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return async function store(table, key, value) {
    // Store bytes to avoid WebKit failures persisting File and Blob records.
    if (table === 'images' && value instanceof Blob)
      value = { bytes: await value.arrayBuffer(), type: value.type }
    const tx = (await db).transaction(
        table,
        value === undefined ? 'readonly' : 'readwrite',
      ),
      s = tx.objectStore(table)
    const q =
      value === undefined
        ? key === undefined
          ? s.getAll()
          : s.get(key)
        : value === null
          ? s.delete(key)
          : s.put(value, key)
    return new Promise((resolve, reject) => {
      tx.oncomplete = () =>
        resolve(
          table === 'images' && q.result?.bytes instanceof ArrayBuffer
            ? new Blob([q.result.bytes], { type: q.result.type })
            : q.result,
        )
      tx.onabort = () => reject(tx.error)
    })
  }
}
