import { useState, useCallback, DragEvent } from 'react';
import { useAppStore } from '@/stores/appStore';
import { useScanDirectory, useSetOutputDir } from '@/hooks/useApi';

interface DirectoryNode {
  name: string; path: string;
  files: Array<{ name: string; path: string; size: number; ext: string; renamed: boolean }>;
  children: DirectoryNode[];
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}

function FileRow({ file }: { file: { name: string; path: string; size: number; ext: string; renamed: boolean } }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 'var(--radius-sm)', fontSize: 13 }}>
      <span style={{ flexShrink: 0 }}>🎬</span>
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>{file.name}</span>
      <span style={{ flexShrink: 0, color: 'var(--text-muted)', fontSize: 11 }}>{formatSize(file.size)}</span>
    </div>
  );
}

function DirTree({ node, depth = 0 }: { node: DirectoryNode; depth?: number }) {
  const [expanded, setExpanded] = useState(depth < 2);
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', paddingLeft: 8 + depth * 16, cursor: 'pointer', borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }} onClick={() => setExpanded(!expanded)}>
        <span style={{ fontSize: 10, width: 14, textAlign: 'center' }}>{expanded ? '▼' : '▶'}</span>
        <span>📁</span><span>{node.name}</span>
        <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>({node.files.length})</span>
      </div>
      {expanded && (
        <div>
          {node.files.map((f) => <div key={f.path} style={{ paddingLeft: (depth + 1) * 16 + 14 }}><FileRow file={f} /></div>)}
          {node.children.map((child) => <DirTree key={child.path} node={child} depth={depth + 1} />)}
        </div>
      )}
    </div>
  );
}

export default function MediaLibrary() {
  const scanData = useAppStore((s) => s.scanData);
  const setScanData = useAppStore((s) => s.setScanData);
  const tasks = useAppStore((s) => s.tasks);
  const setTasks = useAppStore((s) => s.setTasks);
  const modelMode = useAppStore((s) => s.modelMode);
  const setModelMode = useAppStore((s) => s.setModelMode);
  const outputDir = useAppStore((s) => s.outputDir);
  const setOutputDir = useAppStore((s) => s.setOutputDir);
  const sourceDir = useAppStore((s) => s.sourceDir);
  const setSourceDir = useAppStore((s) => s.setSourceDir);

  const scanMutation = useScanDirectory();
  const setOutputDirMutation = useSetOutputDir();

  const [isDragOver, setIsDragOver] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [localSource, setLocalSource] = useState(sourceDir || 'D:\\测试视频识别源文件');
  const [localOutput, setLocalOutput] = useState(outputDir || 'D:\\视频输出目录');

  const doScan = useCallback((dirPath: string) => {
    if (!dirPath.trim()) return;
    setScanStatus('扫描中...');
    setSourceDir(dirPath);
    scanMutation.mutate(dirPath, {
      onSuccess: (data: unknown) => {
        const d = data as { tree?: DirectoryNode; tasks?: unknown[]; task_count?: number };
        if (d.tree) setScanData(d.tree);
        if (d.tasks) setTasks(d.tasks as never[]);
        setScanStatus(`已发现 ${d.task_count || 0} 个视频文件`);
      },
      onError: (err) => setScanStatus('扫描失败: ' + (err as Error).message),
    });
  }, [scanMutation, setScanData, setTasks, setSourceDir]);

  const handleScan = () => doScan(localSource);

  const handleBrowseSource = async () => {
    const api = (window as Record<string, unknown>).vidsage as { dialog: { openDirectory: () => Promise<string | null> } } | undefined;
    if (api?.dialog?.openDirectory) {
      const dir = await api.dialog.openDirectory();
      if (dir) { setLocalSource(dir); doScan(dir); }
    }
  };

  const handleBrowseOutput = async () => {
    const api = (window as Record<string, unknown>).vidsage as { dialog: { openOutputDirectory: () => Promise<string | null> } } | undefined;
    if (api?.dialog?.openOutputDirectory) {
      const dir = await api.dialog.openOutputDirectory();
      if (dir) setLocalOutput(dir);
    }
  };

  const handleSaveOutput = () => {
    setOutputDir(localOutput);
    setOutputDirMutation.mutate(localOutput, {
      onSuccess: () => setScanStatus('输出目录已设置: ' + localOutput),
    });
  };

  const handleDragOver = useCallback((e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragOver(true); }, []);
  const handleDragLeave = useCallback((e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragOver(false); }, []);

  const videoCount = tasks.length;
  const completedCount = tasks.filter(t => t.status === 'completed').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* 源目录配置 */}
      <div className="card-glass" style={{ margin: '10px 12px 6px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>📂 源文件目录</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="input" type="text" value={localSource} onChange={e => setLocalSource(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') doScan(localSource); }} placeholder="输入视频源目录路径..." style={{ flex: 1, fontSize: 12, padding: '6px 10px' }} />
          <button className="btn btn-ghost btn-sm" onClick={handleBrowseSource} style={{ flexShrink: 0, fontSize: 11, padding: '4px 10px' }}>📁</button>
          <button className="btn btn-primary btn-sm" onClick={handleScan} disabled={scanMutation.isPending} style={{ flexShrink: 0, fontSize: 11, padding: '4px 10px' }}>
            {scanMutation.isPending ? '⏳' : '🔍'} 扫描
          </button>
        </div>

        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>📤 输出目录</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="input" type="text" value={localOutput} onChange={e => setLocalOutput(e.target.value)} placeholder="输入输出目录路径..." style={{ flex: 1, fontSize: 12, padding: '6px 10px' }} />
          <button className="btn btn-ghost btn-sm" onClick={handleBrowseOutput} style={{ flexShrink: 0, fontSize: 11, padding: '4px 10px' }}>📁</button>
          <button className="btn btn-ghost btn-sm" onClick={handleSaveOutput} style={{ flexShrink: 0, fontSize: 11, padding: '4px 10px', color: 'var(--success)' }}>💾 确认</button>
        </div>

        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
          当前输出: {outputDir || '未设置'}
        </div>

        {scanStatus && (
          <div style={{ fontSize: 11, color: scanStatus.includes('失败') ? 'var(--danger)' : 'var(--success)', textAlign: 'center' }}>
            {scanStatus}
          </div>
        )}
      </div>

      {/* 文件列表 */}
      <div onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDragLeave}
        style={{ flex: 1, overflow: 'auto', padding: '0 12px 8px', minHeight: 0, border: isDragOver ? '2px dashed var(--accent)' : '2px dashed transparent', borderRadius: 'var(--radius-md)' }}>
        {scanData ? <DirTree node={scanData} /> : (
          <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-muted)', fontSize: 13 }}>
            {scanMutation.isPending ? '正在扫描目录...' : '请输入源文件目录并点击「扫描」'}
          </div>
        )}
      </div>

      {/* 底部模型切换 + 统计 */}
      <div style={{ margin: '0 12px 10px', padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: videoCount > 0 ? 8 : 0 }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>引擎:</span>
          <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setModelMode('local'); }}
            style={{ flex: 1, padding: '6px 10px', borderRadius: 'var(--radius-sm)', border: modelMode === 'local' ? '2px solid var(--accent)' : '1px solid var(--border-color)', background: modelMode === 'local' ? 'rgba(0,240,255,0.12)' : 'transparent', color: modelMode === 'local' ? 'var(--accent)' : 'var(--text-secondary)', fontWeight: modelMode === 'local' ? 600 : 400, fontSize: 11, cursor: 'pointer' }}>
            💻 本地
          </button>
          <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setModelMode('cloud'); }}
            style={{ flex: 1, padding: '6px 10px', borderRadius: 'var(--radius-sm)', border: modelMode === 'cloud' ? '2px solid var(--accent-secondary)' : '1px solid var(--border-color)', background: modelMode === 'cloud' ? 'rgba(123,97,255,0.12)' : 'transparent', color: modelMode === 'cloud' ? 'var(--accent-secondary)' : 'var(--text-secondary)', fontWeight: modelMode === 'cloud' ? 600 : 400, fontSize: 11, cursor: 'pointer' }}>
            ☁️ 云端
          </button>
        </div>
        {videoCount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)' }}>
            <span>📹 {videoCount} 个视频</span>
            {completedCount > 0 && <span>✅ 已处理 {completedCount}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
