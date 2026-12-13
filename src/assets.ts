// The offline dashboard embeds the source data and local evidence files.
const embedded = document.getElementById('offline-assets')
const assets: Record<string, string> = embedded ? JSON.parse(embedded.textContent || '{}') : {}

export function assetUrl(path: string) {
  if (!embedded) return path
  const key = path.replace(/^\/?images\//, './images/')
  return Object.hasOwn(assets, key) ? assets[key] : path
}
