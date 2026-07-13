import { create } from 'zustand';

interface VideoFile {
  name: string; path: string; size: number; ext: string; renamed: boolean;
}
interface DirectoryNode {
  name: string; path: string; files: VideoFile[]; children: DirectoryNode[];
}
interface TaskItem {
  id: number; video_path: string; video_name: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'skipped';
  retry_count: number;
}
interface HardwareStats {
  gpu_available: boolean; gpu_name: string;
  gpu_memory_total: number; gpu_memory_used: number; gpu_memory_free: number;
  gpu_utilization: number; gpu_temperature: number;
  ram_total: number; ram_used: number; ram_free: number; ram_percent: number;
  cpu_usage?: number; cpu_cores?: number;
}
interface RenamePreviewItem {
  original_name: string; new_name: string; original_path: string; style_deviation: number;
}
interface StyleProfile {
  sentiment_score: number; liveliness: number; professionalism: number;
  length_preference: number; uses_emoji: boolean; tone_keywords: string[];
}
interface PromptAnalysis {
  keywords?: Array<{ word: string; count: number }>;
  tone_map?: Record<string, number>;
  length_avg?: number;
  pattern?: string;
  prefix_style?: string;
  separator_style?: string;
  bracket_style?: string;
  char_categories?: Record<string, number>;
  local?: unknown;
  ai?: unknown;
}
interface BackendConfig {
  ollamaUrl: string; ollamaModel: string; ollamaOnline: boolean;
  cloudApiUrl: string; cloudModel: string; hasCloudApiKey: boolean;
  outputDir: string; sourceDir: string; modelMode: string;
}

interface AppState {
  scanData: DirectoryNode | null;
  setScanData: (data: DirectoryNode | null) => void;
  tasks: TaskItem[];
  setTasks: (tasks: TaskItem[]) => void;
  currentTask: TaskItem | null;
  setCurrentTask: (task: TaskItem | null) => void;
  taskProgress: number;
  setTaskProgress: (p: number) => void;
  hardwareStats: HardwareStats;
  setHardwareStats: (s: Partial<HardwareStats>) => void;
  styleExamples: string[];
  setStyleExamples: (e: string[]) => void;
  styleProfile: StyleProfile | null;
  setStyleProfile: (p: StyleProfile | null) => void;
  renamePreviews: RenamePreviewItem[];
  setRenamePreviews: (items: RenamePreviewItem[]) => void;
  updateRenamePreview: (index: number, newName: string) => void;
  promptAnalysis: PromptAnalysis | null;
  setPromptAnalysis: (a: PromptAnalysis | null) => void;
  promptText: string;
  setPromptText: (t: string) => void;
  backendConfig: BackendConfig | null;
  setBackendConfig: (c: BackendConfig | null) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  modelMode: 'local' | 'cloud';
  setModelMode: (m: 'local' | 'cloud') => void;
  processingMode: 'idle' | 'running' | 'paused';
  setProcessingMode: (m: 'idle' | 'running' | 'paused') => void;
  outputDir: string;
  setOutputDir: (d: string) => void;
  sourceDir: string;
  setSourceDir: (d: string) => void;
  wsConnected: boolean;
  setWsConnected: (v: boolean) => void;
}

const defaultHardwareStats: HardwareStats = {
  gpu_available: false, gpu_name: '', gpu_memory_total: 0, gpu_memory_used: 0,
  gpu_memory_free: 0, gpu_utilization: 0, gpu_temperature: 0,
  ram_total: 0, ram_used: 0, ram_free: 0, ram_percent: 0,
  cpu_usage: 0, cpu_cores: 0,
};

export const useAppStore = create<AppState>((set) => ({
  scanData: null,
  setScanData: (data) => set({ scanData: data }),
  tasks: [],
  setTasks: (tasks) => set({ tasks }),
  currentTask: null,
  setCurrentTask: (task) => set({ currentTask: task }),
  taskProgress: 0,
  setTaskProgress: (p) => set({ taskProgress: p }),
  hardwareStats: { ...defaultHardwareStats },
  setHardwareStats: (s) => set((state) => ({ hardwareStats: { ...state.hardwareStats, ...s } })),
  styleExamples: [],
  setStyleExamples: (e) => set({ styleExamples: e }),
  styleProfile: null,
  setStyleProfile: (p) => set({ styleProfile: p }),
  renamePreviews: [],
  setRenamePreviews: (items) => set({ renamePreviews: items }),
  updateRenamePreview: (index, newName) =>
    set((state) => ({ renamePreviews: state.renamePreviews.map((item, i) => (i === index ? { ...item, new_name: newName } : item)) })),
  promptAnalysis: null,
  setPromptAnalysis: (a) => set({ promptAnalysis: a }),
  promptText: '',
  setPromptText: (t) => set({ promptText: t }),
  backendConfig: null,
  setBackendConfig: (c) => set({ backendConfig: c }),
  theme: 'dark',
  toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
  modelMode: 'local',
  setModelMode: (m) => set({ modelMode: m }),
  processingMode: 'idle',
  setProcessingMode: (m) => set({ processingMode: m }),
  outputDir: '',
  setOutputDir: (d) => set({ outputDir: d }),
  sourceDir: '',
  setSourceDir: (d) => set({ sourceDir: d }),
  wsConnected: false,
  setWsConnected: (v) => set({ wsConnected: v }),
}));
