import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/writer' },
  {
    path: '/writer',
    name: 'writer',
    component: () => import('@/views/WriterView.vue'),
  },
  {
    path: '/creation',
    name: 'creation',
    component: () => import('@/views/CreationView.vue'),
  },
  {
    path: '/characters',
    name: 'characters',
    component: () => import('@/views/CharacterWorkshop.vue'),
  },
  {
    path: '/worldbook',
    name: 'worldbook',
    component: () => import('@/views/WorldbookView.vue'),
  },
  {
    path: '/style-lab',
    name: 'style-lab',
    component: () => import('@/views/StyleLabView.vue'),
  },
  {
    path: '/theater',
    name: 'theater',
    component: () => import('@/views/TheaterView.vue'),
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
  },
]

const router = createRouter({
  // 使用 hash 路由模式,确保在 file:// 协议下(Electron 打包后)也能正常工作
  history: createWebHashHistory(),
  routes,
})

// 路由守卫:离开需要未保存检查的页面时检查未保存内容,防止数据丢失
// router 守卫在组件外执行,无法使用 Naive UI dialog,这里用 window.confirm
// 懒加载 writingStore 以避免 router 模块加载时 pinia 尚未初始化
// Task 141: 扩展路由守卫覆盖 /writer 和 /creation（均使用 writingStore.editorContent）
const DIRTY_CHECK_ROUTES = ['/writer', '/creation']
router.beforeEach(async (to, from) => {
  if (DIRTY_CHECK_ROUTES.includes(from.path) && !DIRTY_CHECK_ROUTES.includes(to.path)) {
    const { useWritingStore } = await import('@/stores/writing')
    const writingStore = useWritingStore()
    if (writingStore.isDirty) {
      return window.confirm('有未保存的更改，是否离开？')
    }
  }
  return true
})

export default router
