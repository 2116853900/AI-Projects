const fs = require('fs')
const path = require('path')

const buildDir = path.join(__dirname, '..', 'build')
if (!fs.existsSync(buildDir)) {
  fs.mkdirSync(buildDir, { recursive: true })
}

const placeholderNote = 'Icon placeholder - replace with actual .ico file'
fs.writeFileSync(path.join(buildDir, 'icon-readme.txt'), placeholderNote, 'utf8')
console.log('Build directory prepared. Replace build/icon.ico with actual app icon.')
