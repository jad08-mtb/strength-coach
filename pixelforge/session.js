// Account providers can supply a stable opaque account ID after authentication.
// A sync adapter can wrap openStore, keeping network access outside the editor.
// Never merge device projects into an account without an explicit migration.
export function createSession(openStore, accountId = null) {
  const scope = new URL('./', import.meta.url).pathname
  const owner =
    accountId === null ? 'device' : 'account:' + encodeURIComponent(accountId)
  return Object.freeze({
    accountId,
    store: openStore('PixelForge:' + scope + ':' + owner),
  })
}
