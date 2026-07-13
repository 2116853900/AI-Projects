// electron-main/services/transform/messageTransform.ts
//
// Task 4: ChatMessage.role 转换层
// OpenAI 格式('system'|'user'|'assistant') <-> DB 格式('system'|'author'|'character'|'god')
// 从 DatabaseService.ts 提取,保持实现完全不变。

/**
 * OpenAI role → DB type 转换(写入数据库时使用)
 * - system    → system
 * - user      → author
 * - assistant → character
 * - 其他      → author(默认)
 */
export function convertRoleToDb(role: string): string {
  switch (role) {
    case 'system':
      return 'system'
    case 'user':
      return 'author'
    case 'assistant':
      return 'character'
    default:
      return 'author'
  }
}

/**
 * DB type → OpenAI role 转换(读取数据库时使用)
 * - system    → system
 * - author    → user
 * - character → assistant
 * - god       → assistant(god 模式映射为 assistant)
 * - 其他      → user(默认)
 */
export function convertRoleFromDb(dbRole: string): string {
  switch (dbRole) {
    case 'system':
      return 'system'
    case 'author':
      return 'user'
    case 'character':
      return 'assistant'
    case 'god':
      return 'assistant'
    default:
      return 'user'
  }
}
