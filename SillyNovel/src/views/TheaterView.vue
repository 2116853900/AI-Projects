<template>
  <div class="main-body" :class="{ 'drawer-expanded': drawerExpanded }">
    <!-- LEFT PANEL — Collapsible Drawer -->
    <div class="left-panel">
      <DrawerHeader>
        <DrawerToggle :expanded="drawerExpanded" @toggle="toggleDrawer" />
      </DrawerHeader>

      <DrawerIcons :expanded="drawerExpanded">
        <DrawerIconBtn title="场景设定" :active="activeDrawerSection === 'scene'" @click="expandDrawerWithSection('scene')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
        </DrawerIconBtn>
        <DrawerIconBtn title="交互模式" :active="activeDrawerSection === 'mode'" @click="expandDrawerWithSection('mode')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
        </DrawerIconBtn>
        <DrawerIconBtn title="推演控制" :active="activeDrawerSection === 'control'" @click="expandDrawerWithSection('control')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" x2="20" y1="21" y2="14"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="8" y2="3"/><circle cx="16" cy="8" r="2"/><circle cx="8" cy="16" r="2"/></svg>
        </DrawerIconBtn>
        <DrawerIconBtn title="保存对话" :active="activeDrawerSection === 'save'" @click="expandDrawerWithSection('save')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/></svg>
        </DrawerIconBtn>
      </DrawerIcons>

      <DrawerContent :expanded="drawerExpanded">
        <div class="drawer-content-wrapper">
        <!-- ===== 第一区：场景设定 ===== -->
        <div class="panel-header" ref="sceneSectionRef">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
          场景设定
        </div>

        <FormSection>
          <FormLabel>当前章节</FormLabel>
          <FormSelect v-model="theaterChapterId" @change="onChapterChange">
            <option value="">未选择章节</option>
            <option v-for="ch in writingStore.chapters" :key="ch.id" :value="ch.id">{{ ch.title }}</option>
          </FormSelect>
        </FormSection>

        <FormSection>
          <FormLabel>地点</FormLabel>
          <FormInput v-model="theaterStore.sceneContext.location" placeholder="输入地点..." />
        </FormSection>

        <!-- E2: 近期事件输入(每行一个事件,数组与文本双向代理) -->
        <FormSection>
          <FormLabel>近期事件</FormLabel>
          <FormInput v-model="recentEventsText" placeholder="每行一个事件..." />
        </FormSection>

        <!-- 续写上下文：可选的前情提示，帮助 AI 把握章节背景 -->
        <FormSection>
          <FormLabel>前情提示</FormLabel>
          <FormInput v-model="theaterStore.theaterControls.contextHint" placeholder="补充章节前情，如：林默刚发现密室" />
        </FormSection>

        <!-- ===== 第二区：交互模式与角色 ===== -->
        <div ref="modeSectionRef">
          <FormSection>
            <FormLabel>交互模式</FormLabel>
            <ModeToggle>
              <ModeOption label="询问模式" desc="以创作者身份提问" :active="theaterStore.mode === 'ask'" @click="onModeClick('ask')" />
              <ModeOption label="推演模式" desc="上帝指令推动剧情" :active="theaterStore.mode === 'god'" @click="onModeClick('god')" />
            </ModeToggle>
          </FormSection>
        </div>

        <!-- E6: 询问模式下选择目标角色(仅 ask 模式显示) -->
        <FormSection v-if="theaterStore.mode === 'ask'">
          <FormLabel>目标角色</FormLabel>
          <FormSelect v-model="theaterStore.targetCharacterId">
            <option value="">请选择角色...</option>
            <option v-for="char in characterStore.characters" :key="char.id" :value="char.id">{{ char.name }}</option>
          </FormSelect>
        </FormSection>

        <!-- 在场角色行为提示：仅显示已选在场的角色 -->
        <FormSection v-if="activeCharacterObjects.length > 0">
          <FormLabel>角色行为提示</FormLabel>
          <div class="char-hint-list">
            <div v-for="char in activeCharacterObjects" :key="char.id" class="char-hint-row">
              <span class="char-hint-name">{{ char.name }}</span>
              <input
                type="text"
                class="char-hint-input"
                :value="theaterStore.getCharHint(char.id)"
                @input="theaterStore.setCharHint(char.id, ($event.target as HTMLInputElement).value)"
                placeholder="如：试图隐瞒真相"
              />
            </div>
          </div>
        </FormSection>

        <!-- ===== 第三区：推演控制（类似创作页面的滑块+档位文字） ===== -->
        <div class="panel-header sub-header" ref="controlSectionRef">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" x2="20" y1="21" y2="14"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="8" y2="3"/><circle cx="16" cy="8" r="2"/><circle cx="8" cy="16" r="2"/></svg>
          推演控制
        </div>

        <FormSection>
          <FormLabel>推演风格</FormLabel>
          <FormSelect v-model="theaterStore.theaterControls.narrativeStyle">
            <option v-for="opt in theaterStyleOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </FormSelect>
        </FormSection>

        <FormSection>
          <FormLabel>
            推演响应长度
            <span class="slider-value">{{ theaterStore.theaterControls.responseLength }}</span>
          </FormLabel>
          <input
            type="range"
            min="0"
            max="10"
            step="1"
            v-model.number="theaterStore.theaterControls.responseLength"
            class="theater-slider"
          />
          <span class="slider-hint">{{ getSliderHint('responseLength', theaterStore.theaterControls.responseLength) }}</span>
        </FormSection>

        <FormSection>
          <FormLabel>
            情绪强度
            <span class="slider-value">{{ theaterStore.theaterControls.emotionalIntensity }}</span>
          </FormLabel>
          <input
            type="range"
            min="0"
            max="10"
            step="1"
            v-model.number="theaterStore.theaterControls.emotionalIntensity"
            class="theater-slider"
          />
          <span class="slider-hint">{{ getSliderHint('emotionalIntensity', theaterStore.theaterControls.emotionalIntensity) }}</span>
        </FormSection>

        <FormSection>
          <FormLabel>
            对话密度
            <span class="slider-value">{{ theaterStore.theaterControls.dialogueDensity }}</span>
          </FormLabel>
          <input
            type="range"
            min="0"
            max="10"
            step="1"
            v-model.number="theaterStore.theaterControls.dialogueDensity"
            class="theater-slider"
          />
          <span class="slider-hint">{{ getSliderHint('dialogueDensity', theaterStore.theaterControls.dialogueDensity) }}</span>
        </FormSection>

        <FormSection>
          <FormLabel>
            旁白比例
            <span class="slider-value">{{ theaterStore.theaterControls.narrationRatio }}</span>
          </FormLabel>
          <input
            type="range"
            min="0"
            max="10"
            step="1"
            v-model.number="theaterStore.theaterControls.narrationRatio"
            class="theater-slider"
          />
          <span class="slider-hint">{{ getSliderHint('narrationRatio', theaterStore.theaterControls.narrationRatio) }}</span>
        </FormSection>

        <!-- 重置推演控制按钮 -->
        <button type="button" class="ui-btn-ghost btn-reset" @click="theaterStore.resetTheaterControls()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
          重置推演控制
        </button>

        <!-- ===== 续写上下文区 ===== -->
        <div class="panel-header sub-header" ref="contextSectionRef">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/></svg>
          续写上下文
        </div>

        <FormSection>
          <FormLabel>
            启用上下文
            <n-switch v-model:value="contextEnabled" size="small" />
          </FormLabel>
          <template v-if="contextEnabled">
            <n-input v-model:value="contextText" type="textarea" :rows="4" placeholder="输入剧场前情上下文..." />
            <button type="button" class="ui-btn-ghost btn-import-context" @click="importContextFromEditor">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
              从编辑器导入
            </button>
          </template>
        </FormSection>

        <!-- ===== 仿写文段区 ===== -->
        <div class="panel-header sub-header" ref="rewriteSectionRef">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          仿写文段
        </div>

        <FormSection>
          <n-input v-model:value="creationStore.rewriteSourceText" type="textarea" :rows="4" placeholder="粘贴需要仿写的外部文本..." />
        </FormSection>
        </div>
      </DrawerContent>

      <DrawerFooter :expanded="drawerExpanded">
        <button type="button" class="ui-btn-ghost btn-secondary" ref="saveSectionRef" @click="onSaveConversationAsExample">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/></svg>
          保存对话为角色示例
        </button>
      </DrawerFooter>
    </div>

    <!-- CENTER PANEL — Dialogue Area -->
    <div class="center-panel">
      <ChatHeader @clear="onClearMessages">
        <template #title>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>
          交互剧场 — {{ theaterStore.sceneContext.chapter }}
        </template>
        <template #badge>{{ modeLabel }}</template>
        <template #clear>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
          清空对话
        </template>
      </ChatHeader>

      <ChatMessages ref="chatMessagesRef">
        <!-- Task 90: 加载更多历史提示（滚动到顶部时自动触发；historyLoading 时显示加载中） -->
        <div v-if="theaterStore.messages.length > 0 && !theaterStore.historyAllLoaded" class="load-more-hint" @click="onLoadMoreClick">
          <span v-if="theaterStore.historyLoading">加载中...</span>
          <span v-else>滚动到顶部或点击加载更早的历史</span>
        </div>
        <div v-if="theaterStore.messages.length === 0" class="ui-empty-state">
          开始对话...选择角色并输入消息
        </div>
        <template v-for="group in renderGroups" :key="group.key">
          <!-- 系统消息 -->
          <MsgSystem v-if="group.type === 'system'">{{ group.message.content }}</MsgSystem>

          <!-- 创作者提问（询问模式） -->
          <MsgRow v-else-if="group.type === 'author'" variant="author">
            <MsgAvatar bg="var(--text-tertiary)">创</MsgAvatar>
            <MsgContent>
              <MsgName>创作者 <span class="timestamp">{{ formatTime(group.message.timestamp) }}</span></MsgName>
              <MsgBubble variant="author">{{ group.message.content }}</MsgBubble>
            </MsgContent>
          </MsgRow>

          <!-- 上帝指令（推演模式） -->
          <template v-else-if="group.type === 'god'">
            <GodDivider :text="godInstructionText">
              <GodPill>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                上帝指令
              </GodPill>
            </GodDivider>
            <MsgGod>
              <GodIconCircle>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              </GodIconCircle>
              {{ group.message.content }}
            </MsgGod>
          </template>

          <!-- 单条角色回复（询问模式） -->
          <MsgRow v-else-if="group.type === 'character'" variant="character" :charClass="getCharStyle(group.message.speaker).charClass">
            <MsgAvatar :bg="getCharStyle(group.message.speaker).color">{{ getAvatarText(group.message.speaker) }}</MsgAvatar>
            <MsgContent>
              <MsgName align="end">{{ group.message.speaker }} <span class="timestamp">{{ formatTime(group.message.timestamp) }}</span></MsgName>
              <MsgBubble :variant="group.message.speaker === '旁白' ? 'narration' : 'character'" @contextmenu.prevent="onBubbleContextmenu($event, group.message)">{{ group.message.content }}</MsgBubble>
              <MsgAction align="end">
                <BtnGhostBrand @click="onInsertText(group.message)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                  插入正文
                </BtnGhostBrand>
              </MsgAction>
            </MsgContent>
          </MsgRow>

          <!-- 多角色推演时间线（推演模式） -->
          <ReactionTimeline v-else-if="group.type === 'timeline'">
            <TimelineItem v-for="msg in group.messages" :key="msg.id" :charClass="getCharStyle(msg.speaker).charClass">
              <TimelineDot :border-color="getCharStyle(msg.speaker).color" :bg="getCharStyle(msg.speaker).color" />
              <TimelineContent>
                <TimelineHeader>
                  <MsgAvatar size="sm" :bg="getCharStyle(msg.speaker).color">{{ getAvatarText(msg.speaker) }}</MsgAvatar>
                  <TimelineName>{{ msg.speaker }} <span class="timestamp">{{ formatTime(msg.timestamp) }}</span></TimelineName>
                </TimelineHeader>
                <MsgBubble @contextmenu.prevent="onBubbleContextmenu($event, msg)">{{ msg.content }}</MsgBubble>
                <MsgAction align="end">
                  <BtnGhostBrand @click="onInsertText(msg)">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                    插入正文
                  </BtnGhostBrand>
                </MsgAction>
              </TimelineContent>
            </TimelineItem>

            <InsertAllRow>
              <BtnFilledBrand @click="onInsertAll">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                一键插入正文
              </BtnFilledBrand>
            </InsertAllRow>
          </ReactionTimeline>
        </template>
      </ChatMessages>

      <ChatInputArea @input="onChatInput">
        <ChatInputBox>
          <ChatTextarea v-model="inputText" placeholder="输入你的问题或上帝指令..." @send="onSend" />
          <ChatToolbar>
            <ChatTools>
              <ToolBtn title="提及角色 (@)" @click="onToolClick('提及角色 (@)')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg>
              </ToolBtn>
              <ToolBtn title="附加上下文" @click="onToolClick('附加上下文')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
              </ToolBtn>
            </ChatTools>
            <SendArea>
              <SendHint>Enter 发送</SendHint>
              <SendBtn :disabled="theaterStore.isGenerating" @send="onSend">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 0 1.272 1.272l7.627 2.843a.498.498 0 0 0 .627-.683L3.714 3.048Z"/><path d="m2 2 20 10"/><path d="M6.6 18.4 2 22"/></svg>
                发送
              </SendBtn>
            </SendArea>
          </ChatToolbar>
        </ChatInputBox>
      </ChatInputArea>
    </div>

    <!-- RIGHT PANEL — Character Roster + Scene Characters (20%) -->
    <div class="right-panel">
      <div class="panel-header">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        角色阵容
      </div>

      <div class="roster-hint">点击角色卡片切换在场状态</div>

      <CharList>
        <CharCard
          v-for="(char, i) in characterStore.characters"
          :key="char.id"
          :class="{ 'char-active': theaterStore.activeCharacters.includes(char.id) }"
          @click="toggleActiveCharacter(char.id)"
        >
          <CharCardAvatar :bg="CHAR_STYLES[i % CHAR_STYLES.length].color">{{ getAvatarText(char.name, char.avatarText) }}</CharCardAvatar>
          <CharCardInfo>
            <CharCardName>
              {{ char.name }}
              <RoleTag>{{ getRoleLabel(char.role) }}</RoleTag>
              <SecretIndicator v-if="char.role === 'antagonist'" />
            </CharCardName>
            <CharCardDesc limited>{{ getCharDescription(char) }}</CharCardDesc>
          </CharCardInfo>
        </CharCard>
      </CharList>

      <StatsSection>
        <div class="panel-header" style="padding:0 0 var(--spacer-8);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
          对话统计
        </div>
        <StatsGrid>
          <StatCard>
            <StatValue>{{ totalMessages }}</StatValue>
            <StatLabel>总消息数</StatLabel>
          </StatCard>
          <StatCard>
            <StatValue brand>{{ insertableCount }}</StatValue>
            <StatLabel>可插入正文</StatLabel>
          </StatCard>
        </StatsGrid>
      </StatsSection>

      <TensionSection>
        <div class="panel-header" style="padding:0 0 var(--spacer-8);">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          张力曲线
        </div>
        <TensionChart :points="tensionPoints" />
      </TensionSection>
    </div>

    <!-- 右键气泡上下文菜单 -->
    <div
      v-if="ctxMenu.visible"
      class="ctx-menu"
      :style="{ top: ctxMenu.y + 'px', left: ctxMenu.x + 'px' }"
      @click.stop
    >
      <button type="button" class="ctx-item" @click="onCtxSaveExample">保存为对话示例</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, h, watch, nextTick } from 'vue'
import { useMessage, useDialog } from 'naive-ui'
import { useTheaterStore, THEATER_STYLE_OPTIONS, THEATER_SLIDER_HINTS } from '@/stores/theater'
import { useCharacterStore } from '@/stores/character'
import { useWritingStore } from '@/stores/writing'
import { useCreationStore } from '@/stores/creation'
import { NInput, NSwitch } from 'naive-ui'
import type { TheaterMessage } from '@/stores/theater'
// Task 116: 导入 CharacterCard 类型,替代 getCharDescription 和 filter 中的 any
import type { CharacterCard } from '../../electron-main/types/character'
import DrawerHeader from './theater/DrawerHeader.vue'
import DrawerToggle from './theater/DrawerToggle.vue'
import DrawerIcons from './theater/DrawerIcons.vue'
import DrawerIconBtn from './theater/DrawerIconBtn.vue'
import DrawerContent from './theater/DrawerContent.vue'
import DrawerFooter from './theater/DrawerFooter.vue'
import FormSection from './theater/FormSection.vue'
import FormLabel from './theater/FormLabel.vue'
import FormInput from './theater/FormInput.vue'
import FormSelect from './theater/FormSelect.vue'
import ModeToggle from './theater/ModeToggle.vue'
import ModeOption from './theater/ModeOption.vue'
import ChatHeader from './theater/ChatHeader.vue'
import ChatMessages from './theater/ChatMessages.vue'
import MsgSystem from './theater/MsgSystem.vue'
import MsgRow from './theater/MsgRow.vue'
import MsgAvatar from './theater/MsgAvatar.vue'
import MsgContent from './theater/MsgContent.vue'
import MsgName from './theater/MsgName.vue'
import MsgBubble from './theater/MsgBubble.vue'
import MsgAction from './theater/MsgAction.vue'
import BtnGhostBrand from './theater/BtnGhostBrand.vue'
import GodDivider from './theater/GodDivider.vue'
import GodPill from './theater/GodPill.vue'
import MsgGod from './theater/MsgGod.vue'
import GodIconCircle from './theater/GodIconCircle.vue'
import ReactionTimeline from './theater/ReactionTimeline.vue'
import TimelineItem from './theater/TimelineItem.vue'
import TimelineDot from './theater/TimelineDot.vue'
import TimelineContent from './theater/TimelineContent.vue'
import TimelineHeader from './theater/TimelineHeader.vue'
import TimelineName from './theater/TimelineName.vue'
import InsertAllRow from './theater/InsertAllRow.vue'
import BtnFilledBrand from './theater/BtnFilledBrand.vue'
import ChatInputArea from './theater/ChatInputArea.vue'
import ChatInputBox from './theater/ChatInputBox.vue'
import ChatTextarea from './theater/ChatTextarea.vue'
import ChatToolbar from './theater/ChatToolbar.vue'
import ChatTools from './theater/ChatTools.vue'
import ToolBtn from './theater/ToolBtn.vue'
import SendArea from './theater/SendArea.vue'
import SendHint from './theater/SendHint.vue'
import SendBtn from './theater/SendBtn.vue'
import CharList from './theater/CharList.vue'
import CharCard from './theater/CharCard.vue'
import CharCardAvatar from './theater/CharCardAvatar.vue'
import CharCardInfo from './theater/CharCardInfo.vue'
import CharCardName from './theater/CharCardName.vue'
import RoleTag from './theater/RoleTag.vue'
import SecretIndicator from './theater/SecretIndicator.vue'
import CharCardDesc from './theater/CharCardDesc.vue'
import StatsSection from './theater/StatsSection.vue'
import StatsGrid from './theater/StatsGrid.vue'
import StatCard from './theater/StatCard.vue'
import StatValue from './theater/StatValue.vue'
import StatLabel from './theater/StatLabel.vue'
import TensionSection from './theater/TensionSection.vue'
import TensionChart from './theater/TensionChart.vue'

// ===== Store 实例 =====
const theaterStore = useTheaterStore()
const characterStore = useCharacterStore()
const writingStore = useWritingStore()
const creationStore = useCreationStore()

// ===== NaiveUI 离散 API（message/dialog，无需 Provider 包裹）=====
const message = useMessage()
const dialog = useDialog()

// ===== 抽屉展开状态 =====
const drawerExpanded = ref(false)

// ===== 抽屉当前激活区域（场景设定/交互模式/推演控制/保存对话）=====
const activeDrawerSection = ref<'scene' | 'mode' | 'control' | 'context' | 'rewrite' | 'save'>('scene')

// ===== 抽屉四个区域的模板引用（用于滚动定位）=====
const sceneSectionRef = ref<HTMLElement | null>(null)
const modeSectionRef = ref<HTMLElement | null>(null)
const controlSectionRef = ref<HTMLElement | null>(null)
const contextSectionRef = ref<HTMLElement | null>(null)
const rewriteSectionRef = ref<HTMLElement | null>(null)
const saveSectionRef = ref<HTMLElement | null>(null)

// ===== 输入框内容（本地 ref）=====
const inputText = ref('')

// ===== 续写上下文（默认关闭，开启后可从编辑器导入）=====
const contextEnabled = ref(false)
const contextText = ref('')
function importContextFromEditor() {
  contextText.value = writingStore.editorContent
}

// ===== 右键上下文菜单状态 =====
const ctxMenu = ref({
  visible: false,
  x: 0,
  y: 0,
  msg: null as TheaterMessage | null,
})

// Task 90: 聊天消息容器引用,用于监听滚动到顶部时加载更多历史
const chatMessagesRef = ref<{ $el: HTMLElement } | null>(null)

// ===== 角色配色方案（循环分配给角色列表）=====
// charClass 使用严格联合类型，与 MsgRow/TimelineItem 子组件 props 对齐
type CharClass = '' | 'char-linwq' | 'char-chenmo' | 'char-suqing'
const CHAR_STYLES: ReadonlyArray<{ charClass: CharClass; color: string }> = [
  { charClass: 'char-linwq', color: 'var(--accent-blue)' },
  { charClass: 'char-chenmo', color: 'var(--accent-teal)' },
  { charClass: 'char-suqing', color: 'var(--accent-violet)' },
]

// 根据角色名获取配色（匹配角色列表索引）
function getCharStyle(speaker: string | undefined): { charClass: CharClass; color: string } {
  if (!speaker) return { charClass: '', color: 'var(--bg-brand)' }
  const char = characterStore.characters.find(c => c.name === speaker)
  if (char) {
    const index = characterStore.characters.indexOf(char)
    return CHAR_STYLES[index % CHAR_STYLES.length]
  }
  return { charClass: '', color: 'var(--bg-brand)' }
}

// 获取头像文字（优先使用角色 avatarText 字段，否则取名字首字）
function getAvatarText(name: string | undefined, avatarText?: string): string {
  if (avatarText) return avatarText
  if (name) return name.charAt(0)
  return '?'
}

// 获取角色标签文案
function getRoleLabel(role: string | undefined): string {
  switch (role) {
    case 'protagonist': return '主角'
    case 'supporting': return '配角'
    case 'antagonist': return '反派'
    default: return role || '角色'
  }
}

// 获取角色描述（从 fieldGroups 或 sourceText 中提取）
// Task 116: 替换 any 为 CharacterCard
function getCharDescription(char: CharacterCard): string {
  if (char.fieldGroups && char.fieldGroups.length > 0) {
    // Task 116: 移除 any 注解,TypeScript 从 CharacterFieldGroup[] 自动推断 g 类型
    const desc = char.fieldGroups.find(g => {
      const key = g.fieldKey as string
      return key === 'description' || key === 'summary' || key === 'profile'
    })
    if (desc) return desc.preview || desc.content || ''
    return char.fieldGroups[0].preview || char.fieldGroups[0].content || ''
  }
  return char.sourceText || (char.keywords && char.keywords.join('、')) || ''
}

// 格式化时间戳为 HH:MM
function formatTime(timestamp: number): string {
  const d = new Date(timestamp)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

// ===== 计算属性 =====

// 模式标签
const modeLabel = computed(() =>
  theaterStore.mode === 'ask' ? '询问模式' : '推演模式'
)

// 在场角色对象列表（从 activeCharacters 解析为角色对象，点击角色卡切换）
const activeCharacterObjects = computed(() =>
  theaterStore.activeCharacters
    .map(id => characterStore.characters.find(c => c.id === id))
    // Task 116: 替换 c is any 为 c is CharacterCard
    .filter((c): c is CharacterCard => c !== undefined)
)

// 章节选择：与 writingStore.currentChapterId 双向同步
const theaterChapterId = computed({
  get: () => writingStore.currentChapterId || '',
  set: (val: string) => {
    // 选中章节后同步到 writingStore（触发章节切换）和 theaterStore（场景显示）
    if (val) {
      writingStore.switchChapter(val)
      theaterStore.loadScene(val)
      // 同步章节标题到 sceneContext.chapter（用于场景显示）
      const ch = writingStore.chapters.find(c => c.id === val)
      if (ch) theaterStore.sceneContext.chapter = ch.title
    }
  },
})

// 章节切换处理函数（FormSelect @change 事件）
function onChapterChange() {
  // theaterChapterId 的 setter 已处理同步逻辑，此处仅用于事件绑定
}

// E2: 近期事件文本代理(数组 ↔ 换行分隔字符串,供 FormInput 双向绑定)
const recentEventsText = computed({
  get: () => theaterStore.sceneContext.recentEvents.join('\n'),
  set: (val: string) => {
    theaterStore.sceneContext.recentEvents = val.split('\n').map(s => s.trim()).filter(Boolean)
  },
})

// 消息渲染分组类型（使用 discriminated union，让 TS 根据 type 收窄 message 类型）
type RenderGroup =
  | { key: string; type: 'system'; message: TheaterMessage }
  | { key: string; type: 'author'; message: TheaterMessage }
  | { key: string; type: 'god'; message: TheaterMessage }
  | { key: string; type: 'character'; message: TheaterMessage }
  | { key: string; type: 'timeline'; messages: TheaterMessage[] }

// 消息渲染分组：将连续的 assistant 消息合并为时间线（推演模式）
const renderGroups = computed<RenderGroup[]>(() => {
  const groups: RenderGroup[] = []
  const msgs = theaterStore.messages
  let i = 0
  while (i < msgs.length) {
    const msg = msgs[i]
    if (msg.role === 'system') {
      // 系统消息
      groups.push({ key: msg.id, type: 'system', message: msg })
      i++
    } else if (msg.role === 'user') {
      // 用户消息：询问模式 → 创作者提问；推演模式 → 上帝指令
      if (theaterStore.mode === 'god') {
        groups.push({ key: msg.id, type: 'god', message: msg })
      } else {
        groups.push({ key: msg.id, type: 'author', message: msg })
      }
      i++
    } else if (msg.role === 'assistant') {
      if (theaterStore.mode === 'god') {
        // 推演模式：将连续的 assistant 消息分组为时间线
        const timelineMsgs: TheaterMessage[] = []
        while (i < msgs.length && msgs[i].role === 'assistant') {
          timelineMsgs.push(msgs[i])
          i++
        }
        groups.push({
          key: `timeline-${timelineMsgs[0].id}`,
          type: 'timeline',
          messages: timelineMsgs,
        })
      } else {
        // 询问模式：单条角色回复
        groups.push({ key: msg.id, type: 'character', message: msg })
        i++
      }
    } else {
      i++
    }
  }
  return groups
})

// 总消息数
const totalMessages = computed(() => theaterStore.messages.length)

// 可插入正文数（assistant 消息数）
const insertableCount = computed(() =>
  theaterStore.messages.filter(m => m.role === 'assistant').length
)

// 张力曲线数据点（从消息流计算张力值，取最近 9 条非系统消息）
const tensionPoints = computed(() => {
  const msgs = theaterStore.messages.filter(m => m.role !== 'system').slice(-9)
  if (msgs.length === 0) return []
  const n = msgs.length
  return msgs.map((m, i) => {
    // 基础张力值：user 消息 50，assistant 消息依据内容长度
    let value = 30
    if (m.role === 'user') value = 50
    if (m.role === 'assistant') {
      value = 35 + Math.min(45, m.content.length / 4)
    }
    // 叙事弧线：中间位置张力最高
    const ratio = n === 1 ? 0.5 : i / (n - 1)
    const climaxBoost = Math.sin(ratio * Math.PI) * 25
    value = Math.min(95, Math.max(10, Math.round(value + climaxBoost)))
    const label = m.speaker || (m.role === 'user' ? '创作者' : '角色')
    return { label, value }
  })
})

// 上帝指令分隔符文案（依据当前模式动态切换）
const godInstructionText = computed(() =>
  theaterStore.mode === 'god' ? '上帝指令' : '创作者指令'
)

// ===== 生命周期 =====
onMounted(async () => {
  // 首次进入交互剧场时显示引导提示
  const guideKey = 'silly-guide-theater'
  if (!localStorage.getItem(guideKey)) {
    message.info('提示：输入消息与角色对话，切换推演模式可让多角色同时反应')
    localStorage.setItem(guideKey, '1')
  }

  // 加载角色列表（历史消息由下方 watch immediate 触发 refreshForProject 加载）
  await characterStore.loadCharacters(writingStore.currentProjectId || '')
  // E3: 加载当前章节已保存的场景状态
  if (writingStore.currentChapterId) {
    await theaterStore.loadScene(writingStore.currentChapterId)
  }
  // 点击其他地方关闭右键菜单
  document.addEventListener('click', closeCtxMenu)

  // Task 90: 监听聊天容器滚动,触顶时加载更早的历史
  nextTick(() => {
    const el = chatMessagesRef.value?.$el
    if (el) {
      el.addEventListener('scroll', onChatScroll)
    }
  })
})

onUnmounted(() => {
  document.removeEventListener('click', closeCtxMenu)
  // L-06: 重置上下文菜单状态，避免组件卸载后菜单残留
  ctxMenu.value = { visible: false, x: 0, y: 0, msg: null }
  // Task 90: 移除滚动监听器避免泄漏
  const el = chatMessagesRef.value?.$el
  if (el) {
    el.removeEventListener('scroll', onChatScroll)
  }
})

// Task 90: 聊天容器滚动事件 — 触顶( scrollTop <= 20px )时加载更早历史
function onChatScroll() {
  const el = chatMessagesRef.value?.$el
  if (!el) return
  if (el.scrollTop <= 20 && !theaterStore.historyLoading && !theaterStore.historyAllLoaded) {
    // 记录旧高度,加载后保持视觉位置(避免内容前插导致滚动条跳动)
    const oldScrollHeight = el.scrollHeight
    void theaterStore.loadMoreHistory().then((loaded) => {
      if (loaded) {
        // 加载完成后,将 scrollTop 调整为新内容上方,保持用户视觉位置不变
        nextTick(() => {
          const newScrollHeight = el.scrollHeight
          el.scrollTop = newScrollHeight - oldScrollHeight
        })
      }
    })
  }
}

// Task 90: 点击"加载更多"提示
async function onLoadMoreClick() {
  const el = chatMessagesRef.value?.$el
  const oldScrollHeight = el?.scrollHeight || 0
  const loaded = await theaterStore.loadMoreHistory()
  if (loaded && el) {
    nextTick(() => {
      el.scrollTop = el.scrollHeight - oldScrollHeight
    })
  }
}

// E17: 项目切换时重新加载历史（refreshForProject 会清空消息+角色状态后加载新项目历史）
watch(() => writingStore.currentProjectId, (newId) => {
  if (newId) {
    theaterStore.refreshForProject(newId)
  }
}, { immediate: true })

// ===== 事件处理函数 =====

// 切换抽屉展开/折叠
function toggleDrawer() {
  drawerExpanded.value = !drawerExpanded.value
}

// 展开抽屉
function expandDrawer() {
  drawerExpanded.value = true
}

// 展开抽屉并切换到指定区域，滚动到对应位置
function expandDrawerWithSection(section: 'scene' | 'mode' | 'control' | 'context' | 'rewrite' | 'save') {
  activeDrawerSection.value = section
  expandDrawer()
  // 展开后滚动到对应区域
  nextTick(() => {
    const refMap: Record<string, HTMLElement | null> = {
      scene: sceneSectionRef.value,
      mode: modeSectionRef.value,
      control: controlSectionRef.value,
      context: contextSectionRef.value,
      rewrite: rewriteSectionRef.value,
      save: saveSectionRef.value,
    }
    const target = refMap[section]
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  })
}

// 推演风格选项（从 store 导入）
const theaterStyleOptions = THEATER_STYLE_OPTIONS

// ===== 滑块档位文字描述 =====
// 滑块档位文字描述（剧场推演控制）
function getSliderHint(key: string, value: number): string {
  const fn = THEATER_SLIDER_HINTS[key]
  return fn ? fn(value) : ''
}

// 切换交互模式
// Task 89: 推演进行中切换模式会丢失上下文，弹确认对话框
function onModeClick(newMode: 'ask' | 'god') {
  if (newMode === theaterStore.mode) return
  // 有进行中的推演或已有消息时，提示用户切换会清除当前推演
  if (theaterStore.isGenerating || theaterStore.messages.length > 0) {
    dialog.warning({
      title: '切换交互模式',
      content: '切换模式将清除当前推演，是否继续？',
      positiveText: '切换',
      negativeText: '取消',
      onPositiveClick: async () => {
        theaterStore.setMode(newMode)
        // SYNC-0002: 通过 store action 清除当前推演消息，避免直接操作 store state
        await theaterStore.clearMessages()
      },
    })
  } else {
    theaterStore.setMode(newMode)
  }
}

// 发送消息
async function onSend() {
  const text = inputText.value.trim()
  if (!text) {
    message.warning('请输入消息内容')
    return
  }
  if (theaterStore.isGenerating) {
    message.warning('正在生成中，请稍候')
    return
  }
  // 获取激活的角色对象列表
  const activeChars = characterStore.characters.filter(c =>
    theaterStore.activeCharacters.includes(c.id)
  )
  try {
    // 续写上下文：仅当开关开启且有内容时传递
    const ctx = contextEnabled.value ? contextText.value : undefined
    const ok = await theaterStore.sendMessage(text, activeChars, ctx)
    if (ok) inputText.value = ''
  } catch (e) {
    message.error('发送消息失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

// 输入框 input 事件（ChatInputArea 冒泡）
function onChatInput() {
  // 由 ChatTextarea v-model 直接绑定 inputText，此处无需处理
}

// 清空对话（二次确认）
function onClearMessages() {
  dialog.warning({
    title: '确认清空',
    content: '确定要清空所有对话消息吗？此操作不可撤销。',
    positiveText: '清空',
    negativeText: '取消',
    onPositiveClick: async () => {
      await theaterStore.clearMessages()
      message.success('对话已清空')
    },
  })
}

// 插入单条消息到正文（走 theater store action，避免直接操作 writingStore）
async function onInsertText(msg: TheaterMessage) {
  try {
    await theaterStore.insertToChapter(msg.id)
    message.success('已插入正文')
  } catch (e) {
    message.error('插入正文失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

// 一键插入全部正文
async function onInsertAll() {
  try {
    await theaterStore.insertToEditor((text) => {
      writingStore.setEditorContent(writingStore.editorContent + '\n\n' + text)
    })
    message.success('已插入全部正文')
  } catch (e) {
    message.error('插入全部正文失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

// 切换角色在场状态（点击角色卡：变红=在场，再点击=取消在场）
// SYNC-0002: 通过 store action 切换，避免组件直接操作 activeCharacters / presentCharacters 数组
function toggleActiveCharacter(charId: string) {
  theaterStore.toggleActiveCharacter(charId)
}

// 工具栏按钮（提及角色/附加上下文）
function onToolClick(title: string) {
  // 提及角色：弹出角色列表，点击后将 @角色名 插入输入框
  if (title.includes('提及角色')) {
    const chars = characterStore.characters
    if (chars.length === 0) {
      message.info('暂无角色，请先创建角色')
      return
    }
    const d = dialog.create({
      title: '提及角色',
      content: () => h('div',
        { class: 'dialog-item-list dialog-item-list--scrollable' },
        chars.map(c => h('div', {
          class: 'dialog-item',
          onClick: () => {
            // 将 @角色名 插入到输入框末尾
            inputText.value = `${inputText.value} @${c.name} `
            message.success(`已提及 ${c.name}`)
            d.destroy()
          }
        }, c.name))
      ),
      negativeText: '取消',
    })
    return
  }
  // 其他工具按钮：仅提示
  message.info(title)
}

// 右键气泡 — 打开上下文菜单
function onBubbleContextmenu(event: MouseEvent, msg: TheaterMessage) {
  ctxMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    msg,
  }
}

// 关闭右键菜单
function closeCtxMenu() {
  ctxMenu.value.visible = false
}

// 保存为对话示例（右键菜单项）
async function onCtxSaveExample() {
  const msg = ctxMenu.value.msg
  closeCtxMenu()
  if (!msg) return
  if (!msg.speaker) {
    message.warning('该消息没有角色发言者，无法保存为对话示例')
    return
  }
  const char = characterStore.characters.find(c => c.name === msg.speaker)
  if (!char) {
    message.warning(`未找到角色"${msg.speaker}"`)
    return
  }
  dialog.warning({
    title: '保存为对话示例',
    content: `是否将此消息保存为"${char.name}"的对话示例？`,
    positiveText: '保存',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        await theaterStore.saveAsDialogueExample(msg, char.id)
        message.success('已保存为对话示例')
      } catch (e) {
        message.error('保存对话示例失败：' + (e instanceof Error ? e.message : String(e)))
      }
    },
  })
}

// 保存对话为角色示例（抽屉底部按钮，弹出角色选择列表）
function onSaveConversationAsExample() {
  const assistantMsgs = theaterStore.messages.filter(m => m.role === 'assistant' && m.speaker)
  if (assistantMsgs.length === 0) {
    message.warning('没有可保存的角色对话')
    return
  }
  const chars = characterStore.characters
  if (chars.length === 0) {
    message.warning('暂无角色，请先创建角色')
    return
  }
  // 用 dialog.create 渲染角色选择列表，用户选择角色后保存该角色的对话示例
  const d = dialog.create({
    title: '选择角色保存对话示例',
    content: () => h('div',
      { class: 'dialog-item-list dialog-item-list--scrollable' },
      chars.map(c => {
        // 统计该角色的对话条数
        const count = assistantMsgs.filter(m => m.speaker === c.name).length
        return h('div', {
          class: 'dialog-item dialog-item--split',
          onClick: async () => {
            const msgs = assistantMsgs.filter(m => m.speaker === c.name)
            if (msgs.length === 0) {
              message.warning(`没有"${c.name}"的对话`)
              return
            }
            try {
              for (const msg of msgs) {
                await theaterStore.saveAsDialogueExample(msg, c.id)
              }
              message.success(`已保存 ${msgs.length} 条"${c.name}"的对话示例`)
              d.destroy()
            } catch (e) {
              message.error('保存对话示例失败：' + (e instanceof Error ? e.message : String(e)))
            }
          }
        }, [
          h('span', c.name),
          h('span', { class: 'dialog-item-action' }, `${count} 条`),
        ])
      })
    ),
    negativeText: '取消',
  })
}
</script>

<style scoped>
/* ===== MAIN BODY — 40px left / 1fr center / 20% right (15% when expanded) ===== */
.main-body {
  display: grid;
  grid-template-columns: 40px 1fr 20%;
  width: 100%;
  height: 100%;
  overflow: hidden;
  transition: grid-template-columns var(--duration-panel) var(--ease-in-out);
}

.main-body.drawer-expanded {
  grid-template-columns: 15% 1fr 20%;
}

/* ===== LEFT PANEL — Collapsible Drawer ===== */
.left-panel {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-secondary);
  border-right: 1px solid var(--border-neutral-l1);
  overflow: hidden;
  transition: width var(--duration-panel) var(--ease-in-out), opacity var(--duration-panel) var(--ease-in-out), transform var(--duration-panel) var(--ease-in-out), background var(--duration-panel) var(--ease-in-out), color var(--duration-panel) var(--ease-in-out), border-color var(--duration-panel) var(--ease-in-out);
}

/* ===== PANEL HEADER (shared) ===== */
.panel-header {
  padding: var(--spacer-12) var(--spacer-12) var(--spacer-8);
  font-size: var(--heading-2xs-font-size);
  font-weight: 600;
  color: var(--text-default);
  letter-spacing: 0.02em;
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  white-space: nowrap;
}

.panel-header.sub-header {
  margin-top: var(--spacer-12);
  padding-top: var(--spacer-12);
  border-top: 1px solid var(--border-neutral-l1);
}

.panel-header svg {
  width: 20px;
  height: 20px;
  color: var(--text-secondary);
}

.panel-divider {
  height: 1px;
  background: var(--border-neutral-l1);
  margin: 0 var(--spacer-12) var(--spacer-8);
}

/* ===== Save button (drawer footer) — 附加类仅保留共享类未覆盖的特殊样式 ===== */
.btn-secondary {
  width: 100%;
}

.btn-secondary svg {
  width: 20px;
  height: 20px;
}

/* ===== 角色行为提示列表 ===== */
.char-hint-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

/* ===== 角色卡在场状态（变红） ===== */
.roster-hint {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  padding: 0 var(--spacer-12) var(--spacer-8);
}

.char-active {
  border-color: var(--border-brand) !important;
  background: var(--bg-brand-popup) !important;
}

.char-hint-row {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

.char-hint-name {
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--text-secondary);
}

.char-hint-input {
  width: 100%;
  padding: var(--spacer-4) var(--spacer-6);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-4);
  background: var(--bg-overlay-l1);
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  font-family: inherit;
  outline: none;
  transition: border-color var(--duration-fast) var(--ease-out);
}

.char-hint-input:focus {
  border-color: var(--border-brand);
}

.char-hint-input::placeholder {
  color: var(--text-tertiary);
}

.char-hint-empty {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  padding: var(--spacer-4) 0;
}

/* ===== 推演控制滑块 ===== */
.slider-value {
  font-size: var(--body-sm-font-size);
  font-weight: 400;
  color: var(--text-brand);
  font-variant-numeric: tabular-nums;
  margin-left: var(--spacer-4);
}

.theater-slider {
  width: 100%;
  height: 4px;
  -webkit-appearance: none;
  appearance: none;
  background: var(--border-neutral-l2);
  border-radius: var(--radius-full);
  outline: none;
  cursor: pointer;
}

.theater-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--bg-brand);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-out);
}

.theater-slider::-webkit-slider-thumb:hover {
  transform: scale(1.2);
}

.theater-slider::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border: none;
  border-radius: 50%;
  background: var(--bg-brand);
  cursor: pointer;
}

.slider-hint {
  display: block;
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  line-height: 1.4;
  margin-top: var(--spacer-2);
}

/* ===== 重置推演控制按钮 ===== */
.btn-reset {
  width: 100%;
  margin-top: var(--spacer-8);
}

.btn-reset svg {
  width: 16px;
  height: 16px;
}

/* ===== 左侧抽屉内容滚动容器 ===== */
.drawer-content-wrapper {
  overflow-y: auto;
  max-height: calc(100vh - 200px);
}

/* ===== 续写上下文：从编辑器导入按钮 ===== */
.btn-import-context {
  width: 100%;
  margin-top: var(--spacer-4);
}

.btn-import-context svg {
  width: 16px;
  height: 16px;
}

/* ===== CENTER PANEL — Chat Area ===== */
.center-panel {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-default);
  overflow: hidden;
}

/* ===== RIGHT PANEL — Character Roster (20%) ===== */
.right-panel {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-secondary);
  border-left: 1px solid var(--border-neutral-l1);
  overflow-y: auto;
}

/* ===== Timestamp shared ===== */
:deep(.timestamp) {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  font-weight: 400;
}

/* ===== 右键上下文菜单 ===== */
.ctx-menu {
  position: fixed;
  background: var(--bg-base-secondary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-6);
  box-shadow: 0 4px 12px var(--border-neutral-l2);
  padding: var(--spacer-4);
  z-index: 9999;
  min-width: 140px;
}

.ctx-item {
  display: block;
  width: 100%;
  padding: var(--spacer-6) var(--spacer-12);
  background: transparent;
  border: none;
  border-radius: var(--radius-4);
  font-size: var(--body-md-font-size);
  color: var(--text-default);
  cursor: pointer;
  text-align: left;
  transition: background var(--duration-normal) var(--ease-out);
}

.ctx-item:hover {
  background: var(--bg-overlay-l2);
}

/* ===== Task 7: 弹窗内列表项样式（提取自 dialog.create + h() 内联 style） ===== */
.dialog-item-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

/* ===== Task 90: 加载更多历史提示 ===== */
.load-more-hint {
  text-align: center;
  padding: var(--spacer-6);
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  cursor: pointer;
  border-radius: var(--radius-4);
  transition: background var(--duration-fast) var(--ease-out);
}

.load-more-hint:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-secondary);
}

.dialog-item-list--scrollable {
  max-height: 300px;
  overflow: auto;
}

.dialog-item {
  padding: var(--spacer-8) var(--spacer-12);
  cursor: pointer;
  border-radius: var(--radius-4);
  background: var(--bg-overlay-l2);
  font-size: var(--body-base-font-size);
}

.dialog-item--split {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.dialog-item-action {
  color: var(--text-tertiary);
  font-size: var(--body-sm-font-size);
}
</style>
