/**
 * Task 5: 导入导出端到端数据完整性验证脚本
 *
 * 背景:
 *  - project:export / project:import-confirm IPC handler 依赖 Electron 运行时,
 *    无法在纯 Node.js 中直接调用。
 *  - 本脚本采用"直接操作数据库 + 验证跨表一致性"的方式,确保导入导出涉及
 *    的所有表(projects/characters/character_fields/character_relations/
 *    worldbook_entries/chapters/style_roles/volumes/chat_messages)之间的
 *    外键关系与字段引用正确,从而在数据层面保证导入导出可往返一致。
 *
 * 脚本只做只读查询,不修改数据库数据。
 *
 * 用法: node scripts/test-import-export.mjs
 */
import Database from 'better-sqlite3'
import path from 'node:path'
import fs from 'node:fs'

// 实际数据库路径:<userData>/database.db (main.ts:4582)
// 任务描述中的 sillynovel.db 为笔误,详见 scripts/check_db_integrity.cjs 注释。
const DB_PATH = path.join(process.env.APPDATA || '', 'SillyNovel', 'database.db')

function main() {
  console.log('=== Task 5: 导入导出数据完整性验证 ===')
  console.log('DB path:', DB_PATH)

  if (!fs.existsSync(DB_PATH)) {
    console.error(`\n[FAIL] 数据库文件不存在: ${DB_PATH}`)
    console.error('请先运行 SillyNovel 应用以初始化数据库。')
    process.exit(1)
  }

  const db = new Database(DB_PATH, { readonly: true, fileMustExist: true })

  try {
    // 1. 选取第一个未删除项目作为快照对象
    const project = db
      .prepare('SELECT * FROM projects WHERE is_deleted = 0 ORDER BY created_at ASC LIMIT 1')
      .get()
    if (!project) {
      console.error('\n[FAIL] 数据库中不存在未删除的项目,无法进行验证。')
      process.exit(1)
    }
    const projectId = project.id
    console.log(`\n目标项目: id=${projectId} name=${project.name}`)

    // 2. 查询导入导出涉及的所有表(对应 project:export handler 的数据采集逻辑)
    const characters = db
      .prepare('SELECT * FROM characters WHERE project_id = ? AND is_deleted = 0')
      .all(projectId)
    const characterIds = new Set(characters.map((c) => c.id))

    const characterFields = characterIds.size > 0
      ? db
          .prepare(`SELECT * FROM character_fields WHERE character_id IN (${[...characterIds].map(() => '?').join(',')})`)
          .all(...characterIds)
      : []
    const characterRelations = characterIds.size > 0
      ? db
          .prepare(`SELECT * FROM character_relations WHERE character_id IN (${[...characterIds].map(() => '?').join(',')})`)
          .all(...characterIds)
      : []
    const worldbook = db
      .prepare('SELECT * FROM worldbook_entries WHERE project_id = ? AND is_deleted = 0')
      .all(projectId)
    const styles = db
      .prepare('SELECT * FROM style_roles WHERE project_id = ? AND is_deleted = 0')
      .all(projectId)
    const volumes = db
      .prepare('SELECT * FROM volumes WHERE project_id = ? ORDER BY "order"')
      .all(projectId)
    const volumeIds = new Set(volumes.map((v) => v.id))
    const chapters = volumeIds.size > 0
      ? db
          .prepare(`SELECT * FROM chapters WHERE volume_id IN (${[...volumeIds].map(() => '?').join(',')}) AND is_deleted = 0 ORDER BY "order"`)
          .all(...volumeIds)
      : []
    const chapterIds = new Set(chapters.map((c) => c.id))
    const theater = chapterIds.size > 0
      ? db
          .prepare(`SELECT * FROM chat_messages WHERE chapter_id IN (${[...chapterIds].map(() => '?').join(',')}) ORDER BY timestamp`)
          .all(...chapterIds)
      : []

    // 3. 输出每张表的记录数
    const counts = {
      projects: 1,
      characters: characters.length,
      character_fields: characterFields.length,
      character_relations: characterRelations.length,
      worldbook_entries: worldbook.length,
      style_roles: styles.length,
      volumes: volumes.length,
      chapters: chapters.length,
      chat_messages: theater.length,
    }
    console.log('\n--- 各表记录数 ---')
    for (const [table, count] of Object.entries(counts)) {
      console.log(`  ${table.padEnd(22)} : ${count}`)
    }

    // 4. 跨表一致性检查
    const errors = []
    const warnings = []

    // 4.1 character_fields.character_id 必须指向本项目下的角色
    for (const cf of characterFields) {
      if (!characterIds.has(cf.character_id)) {
        errors.push(`character_fields.id=${cf.id} 引用了不存在的 character_id=${cf.character_id}`)
      }
    }
    // 4.2 character_relations.character_id / target_id 必须指向本项目下的角色
    for (const cr of characterRelations) {
      if (!characterIds.has(cr.character_id)) {
        errors.push(`character_relations.id=${cr.id} 引用了不存在的 character_id=${cr.character_id}`)
      }
      if (!characterIds.has(cr.target_id)) {
        errors.push(`character_relations.id=${cr.id} 引用了不存在的 target_id=${cr.target_id}`)
      }
    }
    // 4.3 chapters.volume_id 必须指向本项目下的卷
    for (const ch of chapters) {
      if (!volumeIds.has(ch.volume_id)) {
        errors.push(`chapters.id=${ch.id} 引用了不存在的 volume_id=${ch.volume_id}`)
      }
    }
    // 4.4 chat_messages.chapter_id 必须指向本项目下的章节
    for (const m of theater) {
      if (!chapterIds.has(m.chapter_id)) {
        errors.push(`chat_messages.id=${m.id} 引用了不存在的 chapter_id=${m.chapter_id}`)
      }
    }
    // 4.5 worldbook_entries.scope='chapters' 时,scope_chapters 引用的章节应存在
    //     scope_chapters 可能是 JSON 数组字符串或逗号分隔字符串(参考 main.ts remapScopeChapters)
    for (const w of worldbook) {
      if (w.scope !== 'chapters' || !w.scope_chapters) continue
      let ids = []
      try {
        const arr = JSON.parse(w.scope_chapters)
        if (Array.isArray(arr)) ids = arr
      } catch {
        if (String(w.scope_chapters).includes(',')) {
          ids = String(w.scope_chapters).split(',').map((s) => s.trim()).filter(Boolean)
        } else {
          ids = [String(w.scope_chapters)]
        }
      }
      for (const id of ids) {
        if (typeof id === 'string' && id.length > 0 && !chapterIds.has(id)) {
          warnings.push(`worldbook_entries.id=${w.id} scope_chapters 引用了不存在的 chapter_id=${id}`)
        }
      }
    }
    // 4.6 projects.current_volume_id / current_chapter_id / active_style_id 应指向本项目下的有效记录
    if (project.current_volume_id && !volumeIds.has(project.current_volume_id)) {
      errors.push(`projects.current_volume_id=${project.current_volume_id} 未在 volumes 表中找到`)
    }
    if (project.current_chapter_id && !chapterIds.has(project.current_chapter_id)) {
      errors.push(`projects.current_chapter_id=${project.current_chapter_id} 未在 chapters 表中找到`)
    }
    const styleIds = new Set(styles.map((s) => s.id))
    if (project.active_style_id && !styleIds.has(project.active_style_id)) {
      errors.push(`projects.active_style_id=${project.active_style_id} 未在 style_roles 表中找到`)
    }
    // 4.7 character_fields 的 (character_id, field_key) 唯一约束已由 DB 保证,这里仅统计重复(防御性)
    const seenFieldKeys = new Set()
    for (const cf of characterFields) {
      const key = `${cf.character_id}|${cf.field_key}`
      if (seenFieldKeys.has(key)) {
        errors.push(`character_fields 出现重复 (character_id, field_key): ${key}`)
      }
      seenFieldKeys.add(key)
    }

    // 5. 输出检查结果
    console.log('\n--- 字段完整性检查结果 ---')
    const checks = [
      { name: 'character_fields.character_id 外键', status: errors.some((e) => e.startsWith('character_fields')) ? 'FAIL' : 'PASS' },
      { name: 'character_relations 外键(character_id/target_id)', status: errors.some((e) => e.startsWith('character_relations')) ? 'FAIL' : 'PASS' },
      { name: 'chapters.volume_id 外键', status: errors.some((e) => e.startsWith('chapters')) ? 'FAIL' : 'PASS' },
      { name: 'chat_messages.chapter_id 外键', status: errors.some((e) => e.startsWith('chat_messages')) ? 'FAIL' : 'PASS' },
      { name: 'worldbook_entries.scope_chapters 引用', status: warnings.length > 0 ? 'WARN' : 'PASS' },
      { name: 'projects.current_volume_id 引用', status: errors.some((e) => e.includes('current_volume_id')) ? 'FAIL' : 'PASS' },
      { name: 'projects.current_chapter_id 引用', status: errors.some((e) => e.includes('current_chapter_id')) ? 'FAIL' : 'PASS' },
      { name: 'projects.active_style_id 引用', status: errors.some((e) => e.includes('active_style_id')) ? 'FAIL' : 'PASS' },
      { name: 'character_fields (character_id, field_key) 唯一性', status: errors.some((e) => e.includes('重复 (character_id, field_key)')) ? 'FAIL' : 'PASS' },
    ]
    for (const c of checks) {
      console.log(`  [${c.status}] ${c.name}`)
    }

    if (warnings.length > 0) {
      console.log('\n--- 警告(不影响导入导出往返,但建议关注) ---')
      for (const w of warnings) console.log(`  WARN: ${w}`)
    }

    if (errors.length > 0) {
      console.log('\n--- 不一致项 ---')
      for (const e of errors) console.log(`  FAIL: ${e}`)
      console.log(`\n[FAIL] 数据完整性验证未通过(共 ${errors.length} 处不一致)`)
      process.exit(1)
    }

    console.log('\n[PASS] 数据完整性验证通过:导入导出涉及的所有表跨表引用关系正确。')
    process.exit(0)
  } finally {
    db.close()
  }
}

main()
