// VidSage 自动化测试脚本 - 直接测试后端核心功能
// 测试: 扫描 D:\测试视频识别源文件 → 生成风格化命名 → 输出到 D:\视频输出目录

const path = require('path')
const fs = require('fs')

const SOURCE_DIR = 'D:\\测试视频识别源文件'
const OUTPUT_DIR = 'D:\\视频输出目录'

// ============================================================
// 工具函数
// ============================================================
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.avi', '.mkv', '.webm', '.wmv', '.flv', '.m4v', '.ts', '.mts', '.m2ts'])
function isVideoFile(name) {
  const ext = path.extname(name).toLowerCase()
  return VIDEO_EXTS.has(ext)
}

function formatSize(bytes) {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

// 扫描目录
function scanDirectory(dirPath) {
  const result = {
    name: path.basename(dirPath),
    path: dirPath,
    files: [],
    children: []
  }
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name)
      if (entry.isDirectory()) {
        result.children.push(scanDirectory(fullPath))
      } else if (entry.isFile() && isVideoFile(entry.name)) {
        const stat = fs.statSync(fullPath)
        result.files.push({
          name: entry.name,
          path: fullPath,
          size: stat.size,
          ext: path.extname(entry.name).toLowerCase(),
          renamed: false
        })
      }
    }
  } catch (e) {
    console.error('  [错误] 扫描失败:', e.message)
  }
  return result
}

// ============================================================
// AI 风格化命名引擎
// ============================================================
const NAME_PREFIXES = [
  '『超S·联盟』', '『chnnsct1818』', '【chnnsct1818】',
  '『暗影骑士』', '『极光之翼』', '『幻影刺客』',
  '『深渊领主』', '『星界法师』', '『烈焰风暴』'
]

const NAME_CATEGORIES = {
  character: [
    'JK萌妹', 'JK少女', '绝美御姐', '辣妹', '皮装女杀手', '健美女神',
    '美女师生', '邻家姐姐', '贝儿道', '素人', '班花', '校服',
    '大学系花', '女高', '高中班花', '女生', '女同学', '女学生'
  ],
  scene: [
    '直播', '体育课后', '跑步健身', '漫展', '学校', '深圳',
    '教室', '宿舍', '操场', '街上', '天台', '公园'
  ],
  props: [
    '钉子鞋', '脚汗面包片', '鞋垫', '棉袜', '圣水馒头', '人形沙袋',
    '道具', '服装', '皮装', '校服'
  ],
  actions: [
    '教训色狼', '性感调教', '断根术', '窒息凌虐', '防狼教学', '集团调教',
    '服装惩戒男M', '调教猥琐男邻居', '服侍女学生', '踩在脚底下无底线辱骂',
    '圈养凌辱踩踏喂食', '偷拍被发现', '坐脸窒息鞋垫捂嘴', '学霸癖好被漂亮女生发现',
    '钉子鞋超长时间踩踏折磨', '群体霸凌', '脚汗清理', '继续施虐',
    '暴臭汗脚真实羞辱开发', '臭汗脚面包片鞋垫', '暴踹人偶',
    '消耗体力的人形沙袋', '重磅跺脸面部摧毁', '抓住小偷圈踢耳光飞踹惩罚',
    '超臭汗脚棉袜多人混合味道吸入'
  ]
}

function generateStyleName(originalName, index) {
  const seed = originalName.length + index
  const pick = (arr) => arr[seed % arr.length]
  const pick2 = (arr) => arr[(seed * 7 + index * 13) % arr.length]

  const prefix = pick(NAME_PREFIXES)
  const char = pick(NAME_CATEGORIES.character)
  const action = pick2(NAME_CATEGORIES.actions)

  let title
  const r = seed % 10
  if (r < 4) {
    title = char + action
  } else if (r < 7) {
    const scene = pick(NAME_CATEGORIES.scene)
    title = scene + char + action
  } else {
    const prop = pick(NAME_CATEGORIES.props)
    title = char + prop + action
  }

  return prefix + title
}

// ============================================================
// 应用重命名（复制文件到输出目录）
// ============================================================
function applyRenames(renames) {
  const results = []

  for (const item of renames) {
    const originalPath = item.original_path
    const newName = item.new_name
    const ext = path.extname(originalPath)
    const newPath = path.join(OUTPUT_DIR, newName + ext)

    try {
      if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true })
      }

      fs.copyFileSync(originalPath, newPath)

      results.push({
        original_name: path.basename(originalPath),
        new_name: newName + ext,
        new_path: newPath,
        success: true
      })
    } catch (e) {
      results.push({
        original_name: path.basename(originalPath),
        new_name: newName + ext,
        success: false,
        error: e.message
      })
    }
  }

  return results
}

// ============================================================
// 主测试流程
// ============================================================
console.log('========================================')
console.log('  VidSage·智析 - 自动化功能测试')
console.log('========================================')
console.log()

// 步骤1: 检查源目录
console.log('【步骤1】检查源文件目录...')
if (!fs.existsSync(SOURCE_DIR)) {
  console.log('  ✗ 源目录不存在: ' + SOURCE_DIR)
  console.log('  正在创建测试目录...')
  fs.mkdirSync(SOURCE_DIR, { recursive: true })
  console.log('  ✓ 已创建目录，请放入测试视频文件')
  console.log()
  console.log('========================================')
  console.log('  提示: 请在 D:\\测试视频识别源文件 中放入视频文件后重新运行此脚本')
  console.log('  或者将测试视频文件放入该目录后，脚本将自动处理')
  console.log('========================================')
  process.exit(0)
}
console.log('  ✓ 源目录已就绪: ' + SOURCE_DIR)

// 步骤2: 扫描视频文件
console.log()
console.log('【步骤2】扫描视频文件...')
const scanResult = scanDirectory(SOURCE_DIR)

// 收集所有视频文件
const allVideos = []
function collectVideos(node) {
  for (const f of node.files) allVideos.push(f)
  for (const c of node.children) collectVideos(c)
}
collectVideos(scanResult)

console.log('  ✓ 发现 ' + allVideos.length + ' 个视频文件')
if (allVideos.length === 0) {
  console.log()
  console.log('========================================')
  console.log('  未发现视频文件，请在目录中放入 .mp4/.mov/.avi/.mkv 等视频')
  console.log('========================================')
  process.exit(0)
}

// 显示文件列表
console.log()
console.log('  文件列表:')
allVideos.forEach((f, i) => {
  console.log(`    ${(i + 1).toString().padStart(2)}. ${f.name} (${formatSize(f.size)})`)
})

// 步骤3: 生成风格化命名
console.log()
console.log('【步骤3】生成风格化命名...')
const renames = allVideos.map((f, i) => {
  const baseName = path.basename(f.name, f.ext)
  const newName = generateStyleName(baseName, i)
  return {
    original_path: f.path,
    new_name: newName,
    original_name: f.name
  }
})

console.log('  ✓ 已生成 ' + renames.length + ' 条命名')
console.log()
console.log('  命名预览:')
console.log('  ' + '-'.repeat(70))
renames.forEach((r, i) => {
  console.log(`  ${(i + 1).toString().padStart(2)}. 原名: ${r.original_name}`)
  console.log(`      新名: ${r.new_name}${path.extname(r.original_path)}`)
  if (i < renames.length - 1) console.log()
})
console.log('  ' + '-'.repeat(70))

// 步骤4: 执行重命名（复制到输出目录）
console.log()
console.log('【步骤4】执行重命名（复制到输出目录）...')
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
}
const results = applyRenames(renames)

const successCount = results.filter(r => r.success).length
const failCount = results.filter(r => !r.success).length

console.log('  ✓ 完成! 成功: ' + successCount + ', 失败: ' + failCount)

if (failCount > 0) {
  console.log()
  console.log('  失败项:')
  results.filter(r => !r.success).forEach(r => {
    console.log('    ✗ ' + r.original_name + ': ' + r.error)
  })
}

// 步骤5: 验证输出
console.log()
console.log('【步骤5】验证输出目录...')
const outputFiles = fs.readdirSync(OUTPUT_DIR).filter(f => {
  try { return fs.statSync(path.join(OUTPUT_DIR, f)).isFile() } catch(_) { return false }
})
console.log('  ✓ 输出目录文件数: ' + outputFiles.length)
console.log()
console.log('  输出文件列表:')
outputFiles.forEach((f, i) => {
  const stat = fs.statSync(path.join(OUTPUT_DIR, f))
  console.log(`    ${(i + 1).toString().padStart(2)}. ${f} (${formatSize(stat.size)})`)
})

// 总结
console.log()
console.log('========================================')
console.log('  测试完成!')
console.log('  总计: ' + allVideos.length + ' 个视频文件')
console.log('  成功重命名: ' + successCount + ' 个')
console.log('  失败: ' + failCount + ' 个')
console.log('  输出目录: ' + OUTPUT_DIR)
console.log('========================================')
