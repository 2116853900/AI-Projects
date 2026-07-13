import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * O-17: 项目上下文 store
 *
 * 从 writing.ts 抽出 currentProjectId / currentChapterId,供 character / theater /
 * style / worldbook 等 store 通过静态 import 获取,消除 10 处
 * `const { useWritingStore } = await import('@/stores/writing')` 动态 import。
 *
 * 设计约束:
 *  - 本 store 不依赖任何其他 store,避免循环依赖(writing.ts 单向引用本 store)
 *  - 类型与 writing.ts 原定义保持一致(currentProjectId: string,currentChapterId: string | null)
 *  - writing.ts 通过 computed 委托读取,写入通过 setCurrentProject / setCurrentChapter 委托
 */
export const useProjectContextStore = defineStore('projectContext', () => {
  // 当前项目 ID（用于 ContextWeaver 构建上下文，默认 'default-project' 由主进程确保存在）
  const currentProjectId = ref<string>('default-project')
  // 当前章节 ID（用于自动保存定位数据库章节记录，无值时跳过自动保存）
  const currentChapterId = ref<string | null>(null)

  function setCurrentProject(id: string) {
    currentProjectId.value = id
  }

  function setCurrentChapter(id: string | null) {
    currentChapterId.value = id
  }

  return {
    currentProjectId,
    currentChapterId,
    setCurrentProject,
    setCurrentChapter,
  }
})
