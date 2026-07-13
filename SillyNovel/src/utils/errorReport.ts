import { useMessage } from 'naive-ui'

let messageApi: ReturnType<typeof useMessage> | null = null

export function initErrorReport(msg: ReturnType<typeof useMessage>) {
  messageApi = msg
}

export function reportError(scope: string, action: string, e: unknown, showMessage = true) {
  console.error(`[${scope}] ${action}失败:`, e)
  if (showMessage && messageApi) {
    const msg = e instanceof Error ? e.message : String(e)
    messageApi.error(`${action}失败：${msg}`)
  }
}
