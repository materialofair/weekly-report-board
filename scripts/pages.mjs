import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

// The single-report page shares the app bundle but resolves data and images locally.
mkdirSync('dist/sample')
const html = readFileSync('dist/index.html', 'utf8')
writeFileSync('dist/sample/index.html', html.replaceAll('"./assets/', '"../assets/'))
copyFileSync('examples/weekly-report.json', 'dist/sample/reports.json')
copyFileSync('dist/mark.svg', 'dist/sample/mark.svg')
cpSync('dist/images', 'dist/sample/images', { recursive: true })

writeFileSync('dist/.nojekyll', '')
copyFileSync('LICENSE', 'dist/LICENSE')
const notices = ['react', 'react-dom', 'scheduler', 'lucide-react', 'prosemirror-commands',
  'prosemirror-history', 'prosemirror-keymap', 'prosemirror-model', 'prosemirror-state', 'prosemirror-transform',
  'prosemirror-view', 'orderedmap', 'rope-sequence', 'w3c-keyname'].map(name =>
  name + '\n\n' + readFileSync('node_modules/' + name + '/LICENSE', 'utf8').trim()
)
writeFileSync('dist/THIRD-PARTY-NOTICES.txt', notices.join('\n\n') + '\n')
