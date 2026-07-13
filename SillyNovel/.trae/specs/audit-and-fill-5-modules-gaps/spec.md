# 五大模块精准查漏补缺 Spec

## Why
上一轮全功能审核显示角色工坊(97%)、世界书房(97%)、写作编辑器(97%)、风格实验室(89%)、交互剧场(89%) 五个模块尚未达到 100% 完成度。需要一次精准的逐条核对，定位所有尚未在代码中实现的功能点，并补齐至 100%。

## What Changes
- 对 5 个模块共 95 个功能点(A1-A24, B1-B19, C1-C20, D1-D14, E1-E18)逐条在代码中验证存在性
- 输出结构化缺失功能审查报告，标注每项的实现位置或缺失状态
- 对所有缺失项给出修复建议
- 对确认缺失的功能点进行补齐实现(仅补齐完全找不到代码的项,不重构已有实现)
- 补齐后重新执行 vue-tsc + vite build + repack 验证

## Impact
- Affected specs: 无(本次为独立审查任务)
- Affected code: 视审查结果而定，可能涉及以下目录:
  - `src/views/CharacterWorkshop.vue` 及子组件
  - `src/views/WorldbookView.vue` 及子组件
  - `src/views/writer/` 下组件
  - `src/views/StyleLabView.vue` 及子组件
  - `src/views/TheaterView.vue` 及子组件
  - `src/stores/` 下 character/worldbook/writing/style/theater.ts
  - `electron-main/main.ts` IPC handler

## ADDED Requirements

### Requirement: 精准缺失功能定位
系统 SHALL 对 5 个模块的 95 个功能点逐条核对代码实现，输出每项的实现位置(文件:函数)或缺失标记。

#### Scenario: 已实现功能点
- **WHEN** 在代码中搜索到功能点对应的组件/方法/IPC handler
- **THEN** 标记为 ✅，记录文件路径和函数名

#### Scenario: 缺失功能点
- **WHEN** 在代码中完全找不到任何对应实现
- **THEN** 标记为 ❌，给出修复实现建议

### Requirement: 缺失功能补齐
对审查中标记为 ❌ 的功能点，SHALL 进行最小化补齐实现，不重构已有代码。

#### Scenario: 补齐实现
- **WHEN** 某功能点确认缺失
- **THEN** 按修复建议实现，遵循"外科手术般精准修改"原则，只新增缺失部分

#### Scenario: 验证通过
- **WHEN** 所有缺失项补齐完成
- **THEN** vue-tsc 零错误 + vite build 通过 + repack 验证通过

## MODIFIED Requirements
无

## REMOVED Requirements
无
