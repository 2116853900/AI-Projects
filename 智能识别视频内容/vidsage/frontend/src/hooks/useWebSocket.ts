import { useEffect, useRef, useCallback, useState } from 'react';
import { useAppStore } from '@/stores/appStore';

const WS_URL = 'ws://127.0.0.1:8000/ws';
const PING_INTERVAL = 30000;
const MAX_RECONNECT_DELAY = 5000;
const INITIAL_RECONNECT_DELAY = 1000;

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectDelayRef = useRef(INITIAL_RECONNECT_DELAY);
  const mountedRef = useRef(true);
  const [connected, setConnected] = useState(false);

  const setTaskProgress = useAppStore((s) => s.setTaskProgress);
  const setCurrentTask = useAppStore((s) => s.setCurrentTask);
  const setHardwareStats = useAppStore((s) => s.setHardwareStats);
  const setTasks = useAppStore((s) => s.setTasks);
  const setRenamePreviews = useAppStore((s) => s.setRenamePreviews);
  const setProcessingMode = useAppStore((s) => s.setProcessingMode);
  const setBackendConfig = useAppStore((s) => s.setBackendConfig);
  const setScanData = useAppStore((s) => s.setScanData);
  const setPromptAnalysis = useAppStore((s) => s.setPromptAnalysis);
  const setWsConnected = useAppStore((s) => s.setWsConnected);

  const clearTimers = useCallback(() => {
    if (pingTimerRef.current) { clearInterval(pingTimerRef.current); pingTimerRef.current = null; }
    if (reconnectTimerRef.current) { clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null; }
  }, []);

  const startPing = useCallback((ws: WebSocket) => {
    pingTimerRef.current = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
    }, PING_INTERVAL);
  }, []);

  const connect = useCallback(() => {
    if (!mountedRef.current) return;
    if (wsRef.current) wsRef.current.close();

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectDelayRef.current = INITIAL_RECONNECT_DELAY;
      setConnected(true);
      setWsConnected(true);
      startPing(ws);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case 'task_progress':
            if (msg.progress != null) setTaskProgress(msg.progress);
            if (msg.video_name) setCurrentTask({ id: msg.task_id, video_name: msg.video_name, status: msg.status, video_path: '', retry_count: 0 });
            if (msg.status === 'completed' || msg.status === 'failed') setProcessingMode('idle');
            break;
          case 'hardware_stats':
            if (msg.stats) setHardwareStats(msg.stats);
            break;
          case 'task_list':
            if (msg.tasks) setTasks(msg.tasks);
            break;
          case 'scan_complete':
            if (msg.data) setScanData(msg.data);
            break;
          case 'rename_preview':
            if (msg.previews) setRenamePreviews(msg.previews);
            break;
          case 'prompt_analysis':
            if (msg.analysis) setPromptAnalysis(msg.analysis);
            break;
          case 'backend_ready':
            if (msg.config) setBackendConfig(msg.config);
            break;
          case 'model_mode_changed':
            if (msg.mode) useAppStore.getState().setModelMode(msg.mode);
            break;
          case 'output_dir_changed':
            if (msg.outputDir) useAppStore.getState().setOutputDir(msg.outputDir);
            break;
          case 'rename_applied':
            break;
        }
      } catch (_) {}
    };

    ws.onclose = () => {
      setConnected(false);
      setWsConnected(false);
      if (pingTimerRef.current) { clearInterval(pingTimerRef.current); pingTimerRef.current = null; }
      wsRef.current = null;
      if (mountedRef.current) {
        reconnectTimerRef.current = setTimeout(() => {
          connect();
          reconnectDelayRef.current = Math.min(reconnectDelayRef.current * 1.5, MAX_RECONNECT_DELAY);
        }, reconnectDelayRef.current);
      }
    };

    ws.onerror = () => { ws.close(); };
  }, [setTaskProgress, setCurrentTask, setHardwareStats, setTasks, setRenamePreviews, setProcessingMode, setBackendConfig, setScanData, setPromptAnalysis, setWsConnected, startPing]);

  useEffect(() => {
    mountedRef.current = true;
    connect();
    return () => { mountedRef.current = false; clearTimers(); if (wsRef.current) { wsRef.current.close(); wsRef.current = null; } };
  }, [connect, clearTimers]);

  return { connected };
}
