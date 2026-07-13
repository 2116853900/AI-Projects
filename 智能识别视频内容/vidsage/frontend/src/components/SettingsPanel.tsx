import { useState } from 'react';
import { useAppStore } from '@/stores/appStore';
import { useTestOllama, useSaveOllamaSettings, useSaveCloudSettings, useSetModelMode } from '@/hooks/useApi';

export default function SettingsPanel() {
  const modelMode = useAppStore((s) => s.modelMode);
  const setModelMode = useAppStore((s) => s.setModelMode);
  const backendConfig = useAppStore((s) => s.backendConfig);
  const wsConnected = useAppStore((s) => s.wsConnected);

  const [ollamaUrl, setOllamaUrl] = useState(backendConfig?.ollamaUrl || 'http://localhost:11434');
  const [ollamaModel, setOllamaModel] = useState(backendConfig?.ollamaModel || 'qwen2.5:7b');
  const [ollamaStatus, setOllamaStatus] = useState('');
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);

  const [cloudApiKey, setCloudApiKey] = useState('');
  const [cloudApiUrl, setCloudApiUrl] = useState(backendConfig?.cloudApiUrl || 'https://api.openai.com/v1');
  const [cloudModel, setCloudModel] = useState(backendConfig?.cloudModel || 'gpt-4o');
  const [cloudStatus, setCloudStatus] = useState('');

  const testOllama = useTestOllama();
  const saveOllama = useSaveOllamaSettings();
  const saveCloud = useSaveCloudSettings();
  const setModeMutation = useSetModelMode();

  const handleTestOllama = () => {
    setOllamaStatus('正在连接 Ollama...');
    testOllama.mutate(ollamaUrl, {
      onSuccess: (data: unknown) => {
        const r = data as { connected: boolean; models: string[]; message: string };
        setOllamaStatus(r.message || (r.connected ? '连接成功' : '连接失败'));
        if (r.models) setOllamaModels(r.models);
        if (r.connected) saveOllama.mutate({ url: ollamaUrl });
      },
      onError: (err: unknown) => setOllamaStatus('连接失败: ' + (err as Error).message),
    });
  };

  const handleSaveOllama = () => {
    saveOllama.mutate({ url: ollamaUrl, model: ollamaModel }, {
      onSuccess: () => setOllamaStatus('Ollama 设置已保存'),
    });
  };

  const handleSaveCloud = () => {
    saveCloud.mutate({ apiKey: cloudApiKey, apiUrl: cloudApiUrl, model: cloudModel }, {
      onSuccess: () => setCloudStatus('云端设置已保存'),
      onError: (err: unknown) => setCloudStatus('保存失败: ' + (err as Error).message),
    });
  };

  const handleModeSwitch = (mode: 'local' | 'cloud') => {
    setModelMode(mode);
    setModeMutation.mutate(mode);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '12px', overflow: 'auto' }}>
      {/* 连接状态 */}
      <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
        后端: {wsConnected ? '🟢 已连接' : '🔴 未连接'} | 模式: {modelMode === 'local' ? '💻 本地' : '☁️ 云端'}
      </div>

      {/* Ollama 本地模型设置 */}
      <div className="card-glass" style={{ padding: '12px 14px' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)', marginBottom: 8, display: 'block' }}>💻 本地 Ollama 配置</span>

        <label style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>Ollama 服务地址</label>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <input className="input" type="text" value={ollamaUrl} onChange={e => setOllamaUrl(e.target.value)} placeholder="http://localhost:11434" style={{ flex: 1, fontSize: 12, padding: '6px 10px' }} />
          <button className="btn btn-primary btn-sm" onClick={handleTestOllama} disabled={testOllama.isPending} style={{ flexShrink: 0, fontSize: 11 }}>
            {testOllama.isPending ? '⏳' : '🔗'} 测试
          </button>
        </div>

        <label style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>模型名称</label>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <input className="input" type="text" value={ollamaModel} onChange={e => setOllamaModel(e.target.value)} placeholder="qwen2.5:7b" style={{ flex: 1, fontSize: 12, padding: '6px 10px' }} />
          <button className="btn btn-ghost btn-sm" onClick={handleSaveOllama} style={{ flexShrink: 0, fontSize: 11 }}>💾 保存</button>
        </div>

        {ollamaModels.length > 0 && (
          <div style={{ marginBottom: 8 }}>
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>可用模型:</span>
            <select className="input" style={{ fontSize: 11, padding: '4px 8px', marginTop: 3 }} onChange={e => setOllamaModel(e.target.value)} value={ollamaModel}>
              {ollamaModels.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        )}

        {ollamaStatus && <div style={{ fontSize: 11, color: ollamaStatus.includes('成功') ? 'var(--success)' : 'var(--warning)' }}>{ollamaStatus}</div>}
      </div>

      {/* 云端 API 设置 */}
      <div className="card-glass" style={{ padding: '12px 14px' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-secondary)', marginBottom: 8, display: 'block' }}>☁️ 云端 API 配置</span>

        <label style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>API 地址 (OpenAI 兼容)</label>
        <input className="input" type="text" value={cloudApiUrl} onChange={e => setCloudApiUrl(e.target.value)} placeholder="https://api.openai.com/v1" style={{ fontSize: 12, padding: '6px 10px', marginBottom: 8 }} />

        <label style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>API Key</label>
        <input className="input" type="password" value={cloudApiKey} onChange={e => setCloudApiKey(e.target.value)} placeholder="sk-..." style={{ fontSize: 12, padding: '6px 10px', marginBottom: 8 }} />

        <label style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 3, display: 'block' }}>模型</label>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <input className="input" type="text" value={cloudModel} onChange={e => setCloudModel(e.target.value)} placeholder="gpt-4o" style={{ flex: 1, fontSize: 12, padding: '6px 10px' }} />
          <button className="btn btn-ghost btn-sm" onClick={handleSaveCloud} style={{ flexShrink: 0, fontSize: 11 }}>💾 保存</button>
        </div>
        {cloudStatus && <div style={{ fontSize: 11, color: cloudStatus.includes('保存') ? 'var(--success)' : 'var(--warning)' }}>{cloudStatus}</div>}
      </div>

      {/* 模式切换 */}
      <div className="card-glass" style={{ padding: '12px 14px' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, display: 'block' }}>⚡ 当前工作模式</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleModeSwitch('local'); }} style={{
            flex: 1, padding: '8px 12px', borderRadius: 'var(--radius-sm)',
            border: modelMode === 'local' ? '2px solid var(--accent)' : '1px solid var(--border-color)',
            background: modelMode === 'local' ? 'rgba(0,240,255,0.12)' : 'transparent',
            color: modelMode === 'local' ? 'var(--accent)' : 'var(--text-secondary)',
            fontWeight: modelMode === 'local' ? 600 : 400, fontSize: 12, cursor: 'pointer',
          }}>💻 本地引擎</button>
          <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleModeSwitch('cloud'); }} style={{
            flex: 1, padding: '8px 12px', borderRadius: 'var(--radius-sm)',
            border: modelMode === 'cloud' ? '2px solid var(--accent-secondary)' : '1px solid var(--border-color)',
            background: modelMode === 'cloud' ? 'rgba(123,97,255,0.12)' : 'transparent',
            color: modelMode === 'cloud' ? 'var(--accent-secondary)' : 'var(--text-secondary)',
            fontWeight: modelMode === 'cloud' ? 600 : 400, fontSize: 12, cursor: 'pointer',
          }}>☁️ 云端 API</button>
        </div>
      </div>
    </div>
  );
}
