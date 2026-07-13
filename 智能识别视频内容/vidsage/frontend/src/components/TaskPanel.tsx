import { useState } from 'react';
import { useAppStore } from '@/stores/appStore';
import VideoPlayer from '@/components/VideoPlayer';

function CircularProgress({
  value,
  max,
  size = 80,
  strokeWidth = 6,
  color,
  label,
  sublabel,
}: {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  label: string;
  sublabel: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const percent = max > 0 ? Math.min(value / max, 1) : 0;
  const offset = circumference * (1 - percent);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-tertiary)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--text-primary)"
          fontSize={size > 70 ? 14 : 12}
          fontWeight={600}
        >
          {Math.round(percent * 100)}%
        </text>
      </svg>
      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{label}</span>
      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{sublabel}</span>
    </div>
  );
}

export default function TaskPanel() {
  const tasks = useAppStore((s) => s.tasks);
  const currentTask = useAppStore((s) => s.currentTask);
  const taskProgress = useAppStore((s) => s.taskProgress);
  const processingMode = useAppStore((s) => s.processingMode);
  const setProcessingMode = useAppStore((s) => s.setProcessingMode);
  const hardwareStats = useAppStore((s) => s.hardwareStats);

  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const totalCount = tasks.length;
  const overallPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const currentFileName = currentTask?.video_name || '等待任务...';

  const API_BASE = 'http://127.0.0.1:8000';

  const callApi = async (path: string, method = 'GET', body?: unknown) => {
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      return await res.json();
    } catch (e) {
      setStatusMsg('后端连接失败，请确认服务已启动');
      return null;
    }
  };

  const handleStart = async () => {
    setProcessingMode('running');
    setStatusMsg('正在启动处理任务...');
    await callApi('/api/tasks/start', 'POST');
  };

  const handlePause = () => {
    setProcessingMode('paused');
    callApi('/api/tasks/pause', 'POST');
    setStatusMsg('已暂停');
  };

  const handleStop = () => {
    setProcessingMode('idle');
    callApi('/api/tasks/stop', 'POST');
    setStatusMsg('已停止');
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      {/* 任务控制区 */}
      <div
        className="card-glass"
        style={{
          margin: '12px 12px 8px',
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              flex: 1,
              height: 6,
              borderRadius: 3,
              background: 'var(--bg-tertiary)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${overallPercent}%`,
                background: 'linear-gradient(90deg, var(--accent), var(--accent-secondary))',
                borderRadius: 3,
                transition: 'width var(--transition-normal)',
              }}
            />
          </div>
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--accent)',
              minWidth: 70,
              textAlign: 'right',
            }}
          >
            {completedCount}/{totalCount} ({overallPercent}%)
          </span>
        </div>

        <div
          style={{
            fontSize: 12,
            color: 'var(--text-secondary)',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
          }}
        >
          {processingMode === 'running' ? (
            <span>▶ 正在处理: {currentFileName}</span>
          ) : processingMode === 'paused' ? (
            <span>⏸ 已暂停 - {currentFileName}</span>
          ) : (
            <span>{currentFileName}</span>
          )}
        </div>

        {statusMsg && (
          <div style={{ fontSize: 11, color: 'var(--warning)' }}>
            {statusMsg}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          {processingMode !== 'running' ? (
            <button
              className="btn btn-primary btn-sm"
              onClick={handleStart}
              disabled={tasks.length === 0}
            >
              ▶ 开始处理
            </button>
          ) : (
            <button
              className="btn btn-ghost btn-sm"
              onClick={handlePause}
            >
              ⏸ 暂停
            </button>
          )}
          {processingMode !== 'idle' && (
            <button
              className="btn btn-danger btn-sm"
              onClick={handleStop}
            >
              ⏹ 停止
            </button>
          )}
        </div>
      </div>

      {/* 视频播放器区 */}
      <div
        style={{
          flex: 1,
          margin: '0 12px 8px',
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
        }}
      >
        {videoSrc ? (
          <VideoPlayer src={videoSrc} markers={[]} />
        ) : (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              color: 'var(--text-muted)',
            }}
          >
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              opacity={0.4}
            >
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            <span style={{ fontSize: 13 }}>
              {totalCount > 0
                ? `准备处理 ${totalCount} 个视频`
                : '请先在左侧导入视频文件夹'}
            </span>
          </div>
        )}
      </div>

      {/* 硬件资源仪表盘 */}
      <div
        className="card-glass"
        style={{
          margin: '0 12px 12px',
          padding: '14px 12px',
          display: 'flex',
          justifyContent: 'space-around',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <CircularProgress
          value={hardwareStats.gpu_utilization}
          max={100}
          size={70}
          strokeWidth={5}
          color="var(--accent)"
          label="GPU占用"
          sublabel={`${hardwareStats.gpu_utilization}%`}
        />
        <CircularProgress
          value={hardwareStats.gpu_temperature}
          max={100}
          size={70}
          strokeWidth={5}
          color="var(--warning)"
          label="GPU温度"
          sublabel={`${hardwareStats.gpu_temperature}°C`}
        />
        <CircularProgress
          value={hardwareStats.ram_percent}
          max={100}
          size={70}
          strokeWidth={5}
          color="var(--accent-secondary)"
          label="RAM使用"
          sublabel={`${(hardwareStats.ram_used / 1024 / 1024 / 1024).toFixed(1)}GB`}
        />
        <CircularProgress
          value={hardwareStats.gpu_memory_used}
          max={hardwareStats.gpu_memory_total}
          size={70}
          strokeWidth={5}
          color="var(--success)"
          label="显存使用"
          sublabel={
            hardwareStats.gpu_memory_total > 0
              ? `${(hardwareStats.gpu_memory_used / 1024).toFixed(0)}/${(hardwareStats.gpu_memory_total / 1024).toFixed(0)}MB`
              : 'N/A'
          }
        />
      </div>
    </div>
  );
}
