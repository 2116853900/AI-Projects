import type { Directive } from 'vue'

interface AutoResizeElement extends HTMLTextAreaElement {
  _autoResize?: {
    adjust: () => void
    cleanup: () => void
  }
}

function setupAutoResize(el: HTMLTextAreaElement) {
  const adjust = () => {
    const computed = getComputedStyle(el)
    const maxHeightRaw = computed.maxHeight
    const maxHeight = maxHeightRaw === 'none' ? window.innerHeight * 0.4 : parseFloat(maxHeightRaw)
    const minHeightRaw = computed.minHeight
    // 未设置 min-height 时回退到 2 行高度,避免 textarea 塌陷为 0
    // line-height: normal 时 parseFloat 返回 NaN,回退到 1.5
    const lineHeightNum = parseFloat(computed.lineHeight)
    const safeLineHeight = isNaN(lineHeightNum) ? 1.5 : lineHeightNum
    const minHeight = minHeightRaw === '0px' ? safeLineHeight * 2 : parseFloat(minHeightRaw)

    el.style.height = 'auto'
    const targetHeight = Math.max(minHeight, Math.min(el.scrollHeight, maxHeight))
    el.style.height = `${targetHeight}px`
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }

  adjust()
  el.addEventListener('input', adjust)

  return {
    adjust,
    cleanup: () => {
      el.removeEventListener('input', adjust)
      el.style.height = ''
      el.style.overflowY = ''
    },
  }
}

const vAutoResize: Directive<AutoResizeElement> = {
  mounted(el) {
    el._autoResize = setupAutoResize(el)
  },
  updated(el) {
    el._autoResize?.adjust()
  },
  unmounted(el) {
    el._autoResize?.cleanup()
    delete el._autoResize
  },
}

export default vAutoResize
