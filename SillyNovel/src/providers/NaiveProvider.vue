<template>
  <NConfigProvider :theme="darkTheme" :theme-overrides="themeOverrides">
    <NLoadingBarProvider>
      <NNotificationProvider>
        <NMessageProvider>
          <NDialogProvider>
            <slot />
          </NDialogProvider>
        </NMessageProvider>
      </NNotificationProvider>
    </NLoadingBarProvider>
  </NConfigProvider>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NConfigProvider, NLoadingBarProvider, NNotificationProvider, NMessageProvider, NDialogProvider, darkTheme, type GlobalThemeOverrides } from 'naive-ui'

/**
 * Read a CSS custom property value from :root.
 * This ensures the Naive UI theme stays in sync with design tokens
 * without hardcoding color literals in JS.
 */
function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/**
 * 构建 NaiveUI 主题覆盖：从 :root 读取设计令牌 CSS 变量。
 * --bg-brand 为空时( setup 阶段 DOM 未就绪)返回空串,onMounted 会重新读取覆盖。
 * 品牌色字面量统一由 tokens.css 的 --bg-brand 令牌定义,JS 侧不再硬编码。
 */
function buildThemeOverrides(): GlobalThemeOverrides {
  const brand = cssVar('--bg-brand')
  return {
    common: {
      primaryColor: brand,
      primaryColorHover: cssVar('--bg-brand-hover'),
      primaryColorPressed: brand,
      primaryColorSuppl: brand,
      textColorBase: cssVar('--text-default'),
      textColor1: cssVar('--text-default'),
      textColor2: cssVar('--text-default'),
      textColor3: cssVar('--text-secondary'),
      textColorDisabled: cssVar('--text-disabled'),
      placeholderColor: cssVar('--text-tertiary'),
      placeholderColorDisabled: cssVar('--text-disabled'),
      iconColor: cssVar('--icon-default'),
      iconColorHover: cssVar('--icon-default-hover'),
      iconColorPressed: cssVar('--icon-default-active'),
      iconColorDisabled: cssVar('--icon-disabled'),
      borderColor: cssVar('--border-neutral-l2'),
      borderRadius: cssVar('--radius-sm'),
      borderRadiusSmall: cssVar('--radius-xs'),
      fontFamily: cssVar('--font-family-default'),
      fontFamilyMono: cssVar('--font-family-mono'),
    },
  }
}

// 主题覆盖使用 ref，以便在 onMounted 中重新读取（修复 setup 阶段 DOM 未就绪导致读取空值的竞态）
const themeOverrides = ref<GlobalThemeOverrides>(buildThemeOverrides())

onMounted(() => {
  // DOM 已 ready、CSS 已注入，重新读取 CSS 变量并更新主题覆盖
  themeOverrides.value = buildThemeOverrides()
})
</script>
