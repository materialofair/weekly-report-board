import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'

const read = name => readFileSync('dist/' + name, 'utf8')
const dataUri = (path, mime) => 'data:' + mime + ';base64,' + readFileSync('dist/' + path).toString('base64')
const assets = {
  './reports.json': dataUri('reports.json', 'application/json'),
  './mark.svg': dataUri('mark.svg', 'image/svg+xml'),
}
const imageTypes = new Map(Object.entries({
  '.webp': 'webp', '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg',
  '.gif': 'gif', '.avif': 'avif', '.svg': 'svg+xml'
}))
for (const file of readdirSync('dist/images', { recursive: true })) {
  const mime = imageTypes.get(extname(file).toLowerCase())
  if (mime) assets['./images/' + file.replaceAll('\\', '/')] = dataUri('images/' + file, 'image/' + mime)
}

const html = read('index.html')
const [, js] = html.match(/<script [^>]*src="([^"]+)"><\/script>/)
const [, css] = html.match(/<link rel="stylesheet" [^>]*href="([^"]+)">/)
const inline = JSON.stringify(assets).replaceAll('<', '\\u003c')
const standalone = html
  .replace('./mark.svg', assets['./mark.svg'])
  .replace(/<link rel="stylesheet" [^>]*>/, () =>
    '<style>' + read(css) + '</style>')
  .replace(/<script [^>]*src="[^"]+"><\/script>/, () =>
    '<script id="offline-assets" type="application/json">' + inline + '</script>' +
    '<script type="module">' + read(js).replace(/<\/script/gi, '<\\/script') + '</script>')
writeFileSync('部门经营周报-离线看板.html', standalone)
console.log('离线看板已生成，共 ' + Math.ceil(Buffer.byteLength(standalone) / 1024) + ' KB')
