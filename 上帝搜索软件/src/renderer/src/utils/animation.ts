export const easing = {
  easeOut: [0, 0, 0.2, 1] as const,
  easeIn: [0.4, 0, 1, 1] as const,
  easeInOut: [0.4, 0, 0.2, 1] as const,
  spring: [0.34, 1.56, 0.64, 1] as const,
  bouncy: [0.68, -0.55, 0.265, 1.55] as const,
  decelerate: [0, 0, 0, 1] as const,
  accelerate: [0.4, 0, 0.7, 0] as const,
}

export function cubicBezier(p1x: number, p1y: number, p2x: number, p2y: number): string {
  return `cubic-bezier(${p1x}, ${p1y}, ${p2x}, ${p2y})`
}

export function springBezier(): string {
  return cubicBezier(...easing.spring)
}

export function easeOutBezier(): string {
  return cubicBezier(...easing.easeOut)
}

export function transition(
  properties: string | string[],
  duration: number = 100,
  bezier: string = easeOutBezier()
): string {
  const props = Array.isArray(properties) ? properties : [properties]
  return props.map(p => `${p} ${duration}ms ${bezier}`).join(', ')
}

export function staggerDelay(index: number, baseDelay: number = 15, maxDelay: number = 150): number {
  return Math.min(index * baseDelay, maxDelay)
}

export function shouldAnimate(element: HTMLElement, threshold: number = 0.1): boolean {
  const rect = element.getBoundingClientRect()
  return rect.top < window.innerHeight * (1 + threshold) && rect.bottom > -window.innerHeight * threshold
}

export function rafThrottle<T extends (...args: any[]) => void>(fn: T): T {
  let rafId: number | null = null
  return ((...args: any[]) => {
    if (rafId) return
    rafId = requestAnimationFrame(() => {
      fn(...args)
      rafId = null
    })
  }) as unknown as T
}

export function smoothScrollTo(
  element: HTMLElement,
  target: number,
  duration: number = 150
): void {
  const start = element.scrollTop
  const diff = target - start
  const startTime = performance.now()

  function step(currentTime: number) {
    const elapsed = currentTime - startTime
    const progress = Math.min(elapsed / duration, 1)
    const eased = 1 - Math.pow(1 - progress, 3)
    element.scrollTop = start + diff * eased
    if (progress < 1) {
      requestAnimationFrame(step)
    }
  }

  requestAnimationFrame(step)
}

export function createFpsCounter(): { start: () => void; stop: () => number } {
  let frames = 0
  let lastTime = performance.now()
  let running = false
  let rafId: number | null = null

  function tick() {
    frames++
    rafId = requestAnimationFrame(tick)
  }

  return {
    start() {
      if (running) return
      frames = 0
      lastTime = performance.now()
      running = true
      rafId = requestAnimationFrame(tick)
    },
    stop() {
      running = false
      if (rafId) cancelAnimationFrame(rafId)
      const elapsed = (performance.now() - lastTime) / 1000
      return Math.round(frames / elapsed)
    },
  }
}
