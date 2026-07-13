import { useState } from 'react';
import { useAppStore } from '@/stores/appStore';
import { useAnalyzeStyle, useApplyRename, useUndoRename } from '@/hooks/useApi';
import RadarChart from '@/components/RadarChart';

export default function StyleWorkspace({ onPreviewAll }: { onPreviewAll?: () => void }) {
  const styleExamples = useAppStore((s) => s.styleExamples);
  const setStyleExamples = useAppStore((s) => s.setStyleExamples);
  const styleProfile = useAppStore((s) => s.styleProfile);
  const setStyleProfile = useAppStore((s) => s.setStyleProfile);
  const renamePreviews = useAppStore((s) => s.renamePreviews);
  const setRenamePreviews = useAppStore((s) => s.setRenamePreviews);
  const tasks = useAppStore((s) => s.tasks);
  const promptAnalysis = useAppStore((s) => s.promptAnalysis);

  const analyzeMutation = useAnalyzeStyle();
  const applyMutation = useApplyRename();
  const undoMutation = useUndoRename();

  const [textValue, setTextValue] = useState(styleExamples.join('\n'));
  const [sentimentSlider, setSentimentSlider] = useState(50);
  const [toneSlider, setToneSlider] = useState(50);
  const [statusMsg, setStatusMsg] = useState('');

  const handleAnalyze = () => {
    const examples = textValue.split('\n').map(s => s.trim()).filter(Boolean);
    setStyleExamples(examples);
    analyzeMutation.mutate(examples, { onSuccess: (data) => setStyleProfile(data as NonNullable<typeof styleProfile>) });
  };

  const handlePreviewRename = async () => {
    setStatusMsg('正在生成命名预览...');
    try {
      const videoPaths = tasks.filter(t => t.status === 'pending' || t.status === 'completed').map(t => t.video_path);
      if (videoPaths.length === 0) { setStatusMsg('没有可预览的视频，请先扫描目录'); return; }

      const res = await fetch('http://127.0.0.1:8000/api/rename/preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videos: videoPaths }),
      });
      const data = await res.json();
      if (data.previews) {
        setRenamePreviews(data.previews);
        setStatusMsg(`已生成 ${data.previews.length} 条命名预览` + (data.prompt_analysis ? ' (已注入提示词特征)' : ''));
        onPreviewAll?.();
      }
    } catch (e) { setStatusMsg('命名预览失败: ' + (e as Error).message); }
  };

  const handleApply = async () => {
    setStatusMsg('正在应用重命名...');
    applyMutation.mutate(
      renamePreviews.map(p => ({ original_path: p.original_path, new_name: p.new_name })),
      {
        onSuccess: (data: unknown) => {
          const result = data as { results?: Array<{ success: boolean }> };
          const successCount = result?.results?.filter(r => r.success).length || 0;
          setStatusMsg(`成功重命名 ${successCount} 个文件到输出目录`);
        },
        onError: (err) => setStatusMsg('重命名失败: ' + (err as Error).message),
      }
    );
  };

  const handleUndo = () => {
    undoMutation.mutate(undefined, {
      onSuccess: (data: unknown) => {
        const result = data as { undone?: number; message?: string };
        setStatusMsg(result?.message || '已撤销');
      },
    });
  };

  const radarData = styleProfile ? {
    '情感': styleProfile.sentiment_score,
    '活泼': styleProfile.liveliness,
    '专业': styleProfile.professionalism,
    '长度': styleProfile.length_preference,
    'emoji': styleProfile.uses_emoji ? 0.8 : 0.1,
  } : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'auto', padding: '12px 16px 16px', gap: 14 }}>
      {/* 提示词分析状态 */}
      <div className="card-glass" style={{ padding: '12px 14px' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>
          🎨 智能重命名
        </span>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
          基于AI分析视频内容，自动生成风格化命名
        </div>
        {promptAnalysis ? (
          <div style={{ fontSize: 11, color: 'var(--success)', marginBottom: 8 }}>
            ✅ 已加载提示词分析特征
          </div>
        ) : (
          <div style={{ fontSize: 11, color: 'var(--warning)', marginBottom: 8 }}>
            ⚠ 尚未分析提示词，切换至「提示词」标签页进行分析
          </div>
        )}
        <button className="btn btn-primary btn-sm" onClick={handlePreviewRename} disabled={tasks.length === 0} style={{ width: '100%' }}>
          🔮 生成命名预览
        </button>
      </div>

      {/* 范例文本编辑区 */}
      <div className="card-glass" style={{ padding: '12px 14px' }}>
        <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6, display: 'block' }}>范例文本 (每行一条)</label>
        <textarea className="input" rows={5} placeholder="输入3-5条范例命名风格" value={textValue} onChange={e => setTextValue(e.target.value)} style={{ resize: 'vertical', minHeight: 80, fontSize: 12, lineHeight: 1.7 }} />
        <button className="btn btn-primary btn-sm" onClick={handleAnalyze} disabled={analyzeMutation.isPending} style={{ marginTop: 8, width: '100%' }}>{analyzeMutation.isPending ? '⏳ 分析中...' : '🔍 分析风格'}</button>
      </div>

      {/* 风格雷达图 */}
      {radarData && (
        <div className="card-glass" style={{ padding: '12px 14px' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6, display: 'block' }}>风格雷达图</span>
          <div style={{ display: 'flex', justifyContent: 'center' }}><RadarChart data={radarData} size={180} /></div>
        </div>
      )}

      {/* 风格滑块 */}
      <div className="card-glass" style={{ padding: '12px 14px' }}>
        <div style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
            <span style={{ color: 'var(--text-secondary)' }}>抒情</span>
            <span style={{ color: 'var(--text-muted)' }}>{sentimentSlider}%</span>
            <span style={{ color: 'var(--text-secondary)' }}>硬核</span>
          </div>
          <input type="range" min={0} max={100} value={sentimentSlider} onChange={e => setSentimentSlider(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)', height: 4 }} />
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
            <span style={{ color: 'var(--text-secondary)' }}>活泼</span>
            <span style={{ color: 'var(--text-muted)' }}>{toneSlider}%</span>
            <span style={{ color: 'var(--text-secondary)' }}>严肃</span>
          </div>
          <input type="range" min={0} max={100} value={toneSlider} onChange={e => setToneSlider(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent-secondary)', height: 4 }} />
        </div>
      </div>

      {/* 状态消息 */}
      {statusMsg && (
        <div style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-tertiary)', fontSize: 12, color: statusMsg.includes('失败') ? 'var(--danger)' : 'var(--success)', textAlign: 'center' }}>
          {statusMsg}
        </div>
      )}

      {/* 命名预览卡片 */}
      {renamePreviews.length > 0 && (
        <div className="card-glass" style={{ padding: '12px 14px' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, display: 'block' }}>命名预览 ({renamePreviews.length})</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 250, overflow: 'auto' }}>
            {renamePreviews.map((item, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '6px 8px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-tertiary)', fontSize: 11 }}>
                <span style={{ color: 'var(--text-muted)', textDecoration: 'line-through' }}>原名: {item.original_name}</span>
                <span style={{ color: 'var(--accent)' }}>新名: {item.new_name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 底部操作按钮组 */}
      <div className="card-glass" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button className="btn btn-primary btn-sm" style={{ width: '100%' }} onClick={onPreviewAll}>👁 预览全部更改</button>
        <button className="btn btn-sm" style={{ width: '100%', background: 'linear-gradient(135deg, var(--success), var(--accent))', color: '#FFF', fontWeight: 600 }} onClick={handleApply} disabled={applyMutation.isPending || renamePreviews.length === 0}>
          {applyMutation.isPending ? '⏳ 应用...' : '✅ 应用全部重命名'}
        </button>
        <button className="btn btn-danger btn-sm" style={{ width: '100%' }} onClick={handleUndo} disabled={undoMutation.isPending}>
          {undoMutation.isPending ? '⏳ 撤销...' : '↩ 撤销本次重命名'}
        </button>
      </div>
    </div>
  );
}
