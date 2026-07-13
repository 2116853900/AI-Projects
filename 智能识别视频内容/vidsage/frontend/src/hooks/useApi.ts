import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

const API_BASE = 'http://127.0.0.1:8000';

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export function useScanDirectory() {
  return useMutation({
    mutationFn: (dirPath: string) =>
      apiFetch('/api/scan', { method: 'POST', body: JSON.stringify({ path: dirPath }) }),
  });
}

export function useSubmitTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (videoPaths: string[]) =>
      apiFetch('/api/tasks/submit', { method: 'POST', body: JSON.stringify({ video_paths: videoPaths }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['taskStatus'] }),
  });
}

export function useHardwareStats() {
  return useQuery({
    queryKey: ['hardwareStats'],
    queryFn: () => apiFetch('/api/hardware/stats'),
    refetchInterval: 5000,
  });
}

export function useAnalyzeStyle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (examples: string[]) =>
      apiFetch('/api/style/analyze', { method: 'POST', body: JSON.stringify({ file_paths: examples }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['renamePreview'] }),
  });
}

export function useApplyRename() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<{ original_path: string; new_name: string }>) =>
      apiFetch('/api/rename/apply', { method: 'POST', body: JSON.stringify({ items }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['renamePreview'] }); qc.invalidateQueries({ queryKey: ['scanData'] }); },
  });
}

export function useUndoRename() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch('/api/rename/undo', { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['renamePreview'] }); qc.invalidateQueries({ queryKey: ['scanData'] }); },
  });
}

export function usePromptAnalyze() {
  return useMutation({
    mutationFn: (prompt: string) =>
      apiFetch('/api/prompt/analyze', { method: 'POST', body: JSON.stringify({ prompt }) }),
  });
}

export function usePromptAnalyzeAI() {
  return useMutation({
    mutationFn: (prompt: string) =>
      apiFetch('/api/prompt/analyze/ai', { method: 'POST', body: JSON.stringify({ prompt }) }),
  });
}

export function useTestOllama() {
  return useMutation({
    mutationFn: (url: string) =>
      apiFetch('/api/settings/ollama/test', { method: 'POST', body: JSON.stringify({ url }) }),
  });
}

export function useSaveOllamaSettings() {
  return useMutation({
    mutationFn: (settings: { url?: string; model?: string }) =>
      apiFetch('/api/settings/ollama', { method: 'POST', body: JSON.stringify(settings) }),
  });
}

export function useSaveCloudSettings() {
  return useMutation({
    mutationFn: (settings: { apiKey?: string; apiUrl?: string; model?: string }) =>
      apiFetch('/api/settings/cloud', { method: 'POST', body: JSON.stringify(settings) }),
  });
}

export function useSetModelMode() {
  return useMutation({
    mutationFn: (mode: string) =>
      apiFetch('/api/settings/model-mode', { method: 'POST', body: JSON.stringify({ mode }) }),
  });
}

export function useSetOutputDir() {
  return useMutation({
    mutationFn: (directory: string) =>
      apiFetch('/api/settings/output-dir', { method: 'POST', body: JSON.stringify({ directory }) }),
  });
}
