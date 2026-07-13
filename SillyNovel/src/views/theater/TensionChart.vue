<template>
  <div class="tension-chart">
    <svg viewBox="0 0 300 80" preserveAspectRatio="none" overflow="visible">
      <!-- Grid lines -->
      <line x1="0" y1="20" x2="300" y2="20" stroke="var(--border-neutral-l1)" stroke-width="0.5"/>
      <line x1="0" y1="40" x2="300" y2="40" stroke="var(--border-neutral-l1)" stroke-width="0.5"/>
      <line x1="0" y1="60" x2="300" y2="60" stroke="var(--border-neutral-l1)" stroke-width="0.5"/>
      <!-- Gradient fill -->
      <defs>
        <linearGradient id="tensionGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--bg-brand)" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="var(--bg-brand)" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <polygon points="0,65 50,55 100,40 140,30 180,15 210,10 230,20 260,25 300,35 300,80 0,80" fill="url(#tensionGrad)"/>
      <!-- Tension line -->
      <polyline points="0,65 50,55 100,40 140,30 180,15 210,10 230,20 260,25 300,35" fill="none" stroke="var(--bg-brand)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>

      <!-- 9 data points: tip-bg for point 6 (高潮) uses brand-popup + border-brand -->
      <g class="data-point" style="cursor:pointer">
        <circle cx="0" cy="65" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="0" cy="65" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="-20" y="-16" width="40" height="16" rx="4" fill="var(--bg-base-tertiary)" stroke="var(--border-neutral-l2)" stroke-width="0.5" class="tip-bg"/>
        <text x="0" y="-5" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-family-default)" class="tip-text">开场</text>
      </g>
      <g class="data-point" style="cursor:pointer">
        <circle cx="50" cy="55" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="50" cy="55" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="30" y="36" width="40" height="16" rx="4" fill="var(--bg-base-tertiary)" stroke="var(--border-neutral-l2)" stroke-width="0.5" class="tip-bg"/>
        <text x="50" y="47" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-family-default)" class="tip-text">出场</text>
      </g>
      <g class="data-point" style="cursor:pointer">
        <circle cx="100" cy="40" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="100" cy="40" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="80" y="21" width="40" height="16" rx="4" fill="var(--bg-base-tertiary)" stroke="var(--border-neutral-l2)" stroke-width="0.5" class="tip-bg"/>
        <text x="100" y="32" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-family-default)" class="tip-text">升温</text>
      </g>
      <g class="data-point" style="cursor:pointer">
        <circle cx="140" cy="30" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="140" cy="30" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="120" y="11" width="40" height="16" rx="4" fill="var(--bg-base-tertiary)" stroke="var(--border-neutral-l2)" stroke-width="0.5" class="tip-bg"/>
        <text x="140" y="22" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-family-default)" class="tip-text">试探</text>
      </g>
      <g class="data-point" style="cursor:pointer">
        <circle cx="180" cy="15" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="180" cy="15" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="160" y="-4" width="40" height="16" rx="4" fill="var(--bg-base-tertiary)" stroke="var(--border-neutral-l2)" stroke-width="0.5" class="tip-bg"/>
        <text x="180" y="7" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-family-default)" class="tip-text">推进</text>
      </g>
      <!-- 高潮 (point 6): brand-popup bg + border-brand + brand text -->
      <g class="data-point" style="cursor:pointer">
        <circle cx="210" cy="10" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="210" cy="10" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="185" y="-16" width="50" height="16" rx="4" fill="var(--bg-brand-popup)" stroke="var(--border-brand)" stroke-width="0.5" class="tip-bg"/>
        <text x="210" y="-5" text-anchor="middle" fill="var(--text-brand)" font-size="9" font-weight="500" font-family="var(--font-family-default)" class="tip-text">高潮</text>
      </g>
      <g class="data-point" style="cursor:pointer">
        <circle cx="230" cy="20" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="230" cy="20" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="210" y="1" width="40" height="16" rx="4" fill="var(--bg-base-tertiary)" stroke="var(--border-neutral-l2)" stroke-width="0.5" class="tip-bg"/>
        <text x="230" y="12" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-family-default)" class="tip-text">分歧</text>
      </g>
      <g class="data-point" style="cursor:pointer">
        <circle cx="260" cy="25" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="260" cy="25" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="240" y="6" width="40" height="16" rx="4" fill="var(--bg-base-tertiary)" stroke="var(--border-neutral-l2)" stroke-width="0.5" class="tip-bg"/>
        <text x="260" y="17" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-family-default)" class="tip-text">缓和</text>
      </g>
      <g class="data-point" style="cursor:pointer">
        <circle cx="300" cy="35" r="6" fill="var(--bg-brand)" opacity="0" class="dot-ring"/>
        <circle cx="300" cy="35" r="3" fill="var(--bg-brand)" class="dot"/>
        <rect x="280" y="16" width="40" height="16" rx="4" fill="var(--bg-base-tertiary)" stroke="var(--border-neutral-l2)" stroke-width="0.5" class="tip-bg"/>
        <text x="300" y="27" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-family-default)" class="tip-text">回落</text>
      </g>

      <!-- Labels -->
      <text x="5" y="74" fill="var(--text-tertiary)" font-size="8">开场</text>
      <text x="200" y="74" fill="var(--text-tertiary)" font-size="8">高潮</text>
      <text x="265" y="74" fill="var(--text-tertiary)" font-size="8">回落</text>
    </svg>
  </div>
</template>

<script setup lang="ts">
// Tension chart — SVG with 9 data points + hover effects + climax (point 6) brand highlight
import { getCurrentInstance, onMounted, onUnmounted, watch } from 'vue'

// 张力曲线数据点（数据驱动：父组件传入后动态重绘 SVG）
interface TensionPoint {
  label: string
  value: number  // 0-100
}

const props = withDefaults(defineProps<{
  points?: TensionPoint[]
}>(), {
  points: () => [],
})

const instance = getCurrentInstance()

let hoverAbort: AbortController | null = null

function renderSvg() {
  // 未传入 points 时保留默认硬编码 SVG（向后兼容）
  if (!props.points || props.points.length === 0) return
  const root = instance?.proxy?.$el as HTMLElement | undefined
  if (!root) return
  const svg = root.querySelector('svg') as SVGSVGElement | null
  if (!svg) return

  // 终止旧的 hover 监听器,避免内存泄漏与重复绑定
  hoverAbort?.abort()
  // Task 137: 使用局部变量持有 AbortController,避免后续 hoverAbort!.signal 非空断言
  const abort = new AbortController()
  hoverAbort = abort

  // 清空旧的 polygon / polyline / 数据点 / 静态标签（保留 defs 渐变与 grid lines）
  svg.querySelectorAll('polygon, polyline, g.data-point, text').forEach(el => el.remove())

  const ns = 'http://www.w3.org/2000/svg'
  const W = 300, H = 80
  const pad = 10
  const n = props.points.length
  const xs = n === 1 ? [W / 2] : props.points.map((_, i) => (i / (n - 1)) * W)
  const ys = props.points.map(p => H - pad - (Math.min(100, Math.max(0, p.value)) / 100) * (H - pad * 2))

  // 渐变填充区域
  const poly = document.createElementNS(ns, 'polygon')
  poly.setAttribute('points', xs.map((x, i) => `${x},${ys[i]}`).join(' ') + ` ${W},${H} 0,${H}`)
  poly.setAttribute('fill', 'url(#tensionGrad)')
  svg.appendChild(poly)

  // 张力折线
  const line = document.createElementNS(ns, 'polyline')
  line.setAttribute('points', xs.map((x, i) => `${x},${ys[i]}`).join(' '))
  line.setAttribute('fill', 'none')
  line.setAttribute('stroke', 'var(--bg-brand)')
  line.setAttribute('stroke-width', '2')
  line.setAttribute('stroke-linejoin', 'round')
  line.setAttribute('stroke-linecap', 'round')
  svg.appendChild(line)

  // 数据点 + 悬浮提示 + hover 交互（用内联 style + design tokens，不依赖 scoped 样式）
  props.points.forEach((p, i) => {
    const g = document.createElementNS(ns, 'g')
    g.setAttribute('class', 'data-point')
    g.style.cursor = 'pointer'

    const ring = document.createElementNS(ns, 'circle')
    ring.setAttribute('cx', String(xs[i]))
    ring.setAttribute('cy', String(ys[i]))
    ring.setAttribute('r', '6')
    ring.setAttribute('fill', 'var(--bg-brand)')
    ring.style.opacity = '0'
    ring.style.transition = 'opacity 0.15s ease'
    g.appendChild(ring)

    const dot = document.createElementNS(ns, 'circle')
    dot.setAttribute('cx', String(xs[i]))
    dot.setAttribute('cy', String(ys[i]))
    dot.setAttribute('r', '3')
    dot.setAttribute('fill', 'var(--bg-brand)')
    g.appendChild(dot)

    const tipBg = document.createElementNS(ns, 'rect')
    tipBg.setAttribute('x', String(xs[i] - 20))
    tipBg.setAttribute('y', String(ys[i] - 16))
    tipBg.setAttribute('width', '40')
    tipBg.setAttribute('height', '16')
    tipBg.setAttribute('rx', '4')
    tipBg.setAttribute('fill', 'var(--bg-base-tertiary)')
    tipBg.setAttribute('stroke', 'var(--border-neutral-l2)')
    tipBg.setAttribute('stroke-width', '0.5')
    tipBg.style.opacity = '0'
    tipBg.style.transition = 'opacity 0.15s ease'
    g.appendChild(tipBg)

    const tipText = document.createElementNS(ns, 'text')
    tipText.setAttribute('x', String(xs[i]))
    tipText.setAttribute('y', String(ys[i] - 5))
    tipText.setAttribute('text-anchor', 'middle')
    tipText.setAttribute('fill', 'var(--text-secondary)')
    tipText.setAttribute('font-size', '9')
    tipText.setAttribute('font-family', 'var(--font-family-default)')
    tipText.style.opacity = '0'
    tipText.style.transition = 'opacity 0.15s ease'
    tipText.style.pointerEvents = 'none'
    tipText.textContent = p.label
    g.appendChild(tipText)

    // hover 交互：显示 ring + tip，放大 dot
    g.addEventListener('mouseenter', () => {
      ring.style.opacity = '0.2'
      dot.setAttribute('r', '4')
      tipBg.style.opacity = '1'
      tipText.style.opacity = '1'
    }, { signal: abort.signal })
    g.addEventListener('mouseleave', () => {
      ring.style.opacity = '0'
      dot.setAttribute('r', '3')
      tipBg.style.opacity = '0'
      tipText.style.opacity = '0'
    }, { signal: abort.signal })

    svg.appendChild(g)
  })
}

onMounted(() => {
  renderSvg()
})

// Task 132: props.points 来自父组件 computed(tensionPoints),每次依赖变化返回新数组引用,
// 引用变化即可触发 watch,无需 deep: true
watch(() => props.points, () => {
  renderSvg()
})

onUnmounted(() => {
  hoverAbort?.abort()
  hoverAbort = null
})
</script>

<style scoped>
.tension-chart {
  padding: var(--spacer-8);
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-8);
}

.tension-chart svg {
  width: 100%;
  height: 80px;
  display: block;
}

/* Hidden by default, shown on hover */
.data-point .dot-ring,
.data-point .tip-bg,
.data-point .tip-text {
  opacity: 0;
  transition: opacity 0.15s ease;
}

.data-point:hover .dot-ring {
  opacity: 0.2;
}

.data-point:hover .dot {
  r: 4;
}

.data-point:hover .tip-bg,
.data-point:hover .tip-text {
  opacity: 1;
}
</style>
