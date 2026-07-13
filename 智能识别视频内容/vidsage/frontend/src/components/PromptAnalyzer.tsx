import { useState } from 'react';
import { useAppStore } from '@/stores/appStore';
import { usePromptAnalyze, usePromptAnalyzeAI } from '@/hooks/useApi';

export default function PromptAnalyzer() {
  const promptText = useAppStore((s) => s.promptText);
  const setPromptText = useAppStore((s) => s.setPromptText);
  const promptAnalysis = useAppStore((s) => s.promptAnalysis);
  const setPromptAnalysis = useAppStore((s) => s.setPromptAnalysis);
  const modelMode = useAppStore((s) => s.modelMode);

  const analyzeMutation = usePromptAnalyze();
  const analyzeAIMutation = usePromptAnalyzeAI();
  const [statusMsg, setStatusMsg] = useState('');

  const DEFAULT_EXAMPLES = `『超S·联盟』JK萌妹直播教训色狼
『超S·联盟』绝美御姐性感调教
『超S·联盟』辣妹的断根术
『超S·联盟』皮装女杀手室息凌虐
『超S·联盟』防狼教学篇第五期
『chnnsct1818』兄妹一起服侍女学生
『chnnsct1818』被女高踩在脚底下无底线辱骂
【chnnsct1818】女生圈养凌辱踩踏喂食圣水馒头
【chnnsct1818】校服坐脸室息鞋垫捂嘴无保护踢档
【chnnsct1818】学霸癖好被班里漂亮女生发现了`;

  const handleAnalyze = () => {
    if (!promptText.trim()) {
      setPromptText(DEFAULT_EXAMPLES);
    }
    setStatusMsg('正在分析命名风格...');
    analyzeMutation.mutate(promptText || DEFAULT_EXAMPLES, {
      onSuccess: (data: unknown) => {
        const d = data as { analysis?: unknown };
        if (d.analysis) setPromptAnalysis(d.analysis);
        setStatusMsg('分析完成 ✓ 命名引擎已加载提示词特征');
      },
      onError: (err) => setStatusMsg('分析失败: ' + (err as Error).message),
    });
  };

  const handleAnalyzeWithAI = () => {
    setStatusMsg(`正在通过 ${modelMode === 'local' ? '本地模型' : '云端 API'} 深度分析...`);
    analyzeAIMutation.mutate(promptText || DEFAULT_EXAMPLES, {
      onSuccess: (data: unknown) => {
        const d = data as { analysis?: { local?: unknown; ai?: unknown } };
        if (d.analysis) setPromptAnalysis(d.analysis);
        setStatusMsg('AI 深度分析完成 ✓');
      },
      onError: (err) => setStatusMsg('AI 分析失败: ' + (err as Error).message),
    });
  };

  const analysis = promptAnalysis as Record<string, unknown> | null;
  const localAnalysis = (analysis?.local || analysis) as Record<string, unknown> | null;
  const aiAnalysis = analysis?.ai as Record<string, unknown> | null;
  const keywords = (localAnalysis?.keywords as Array<{ word: string; count: number }>) || [];
  const toneMap = localAnalysis?.tone_map as Record<string, number> | undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '12px', overflow: 'auto' }}>
      {/* 提示词输入 */}
      <div className="card-glass" style={{ padding: '12px 14px' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)', marginBottom: 6, display: 'block' }}>
          📝 提示词分析
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8, display: 'block' }}>
          输入你的命名范例（每行一个），AI 将深度分析风格特征并用于视频命名
        </span>
        <textarea
          className="input"
          rows={6}
          placeholder={DEFAULT_EXAMPLES}
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
          style={{ resize: 'vertical', minHeight: 100, fontSize: 12, lineHeight: 1.6, fontFamily: 'var(--font-mono)' }}
        />
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleAnalyze}
            disabled={analyzeMutation.isPending}
            style={{ flex: 1 }}
          >
            {analyzeMutation.isPending ? '⏳ 分析中...' : '🔍 本地分析'}
          </button>
          <button
            className="btn btn-sm"
            onClick={handleAnalyzeWithAI}
            disabled={analyzeAIMutation.isPending}
            style={{
              flex: 1,
              background: 'linear-gradient(135deg, var(--accent-secondary), var(--accent))',
              color: '#FFF',
            }}
          >
            {analyzeAIMutation.isPending ? '⏳ 请求中...' : `🤖 AI 增强 (${modelMode === 'local' ? '本地' : '云端'})`}
          </button>
        </div>
        {statusMsg && (
          <div style={{
            marginTop: 8, fontSize: 11,
            color: statusMsg.includes('完成') ? 'var(--success)' : statusMsg.includes('失败') ? 'var(--danger)' : 'var(--text-muted)',
            textAlign: 'center',
          }}>
            {statusMsg}
          </div>
        )}
      </div>

      {/* 分析结果 */}
      {analysis && (
        <div className="card-glass" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', display: 'block' }}>
            📊 分析结果
          </span>

          {localAnalysis?.pattern && (
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Tag label="风格模式" value={localAnalysis.pattern as string} color="var(--accent)" />
              <Tag label="前缀风格" value={localAnalysis.prefix_style as string} color="var(--accent-secondary)" />
              <Tag label="括号类型" value={localAnalysis.bracket_style as string} color="var(--warning)" />
              <Tag label="平均长度" value={(localAnalysis.length_avg as number) + '字'} color="var(--success)" />
            </div>
          )}

          {toneMap && (
            <div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>语气分布</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <Bar label="激进" value={toneMap.aggressive || 0} max={(toneMap.aggressive || 0) + (toneMap.playful || 0) + 1} color="var(--danger)" />
                <Bar label="轻松" value={toneMap.playful || 0} max={(toneMap.aggressive || 0) + (toneMap.playful || 0) + 1} color="var(--success)" />
                <Bar label="专业" value={toneMap.professional || 0} max={(toneMap.aggressive || 0) + (toneMap.playful || 0) + 1} color="var(--accent-secondary)" />
              </div>
            </div>
          )}

          {keywords.length > 0 && (
            <div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>高频关键词</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {keywords.slice(0, 10).map((kw, i) => (
                  <span key={i} style={{
                    padding: '2px 8px', borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-tertiary)', fontSize: 11,
                    color: i < 3 ? 'var(--accent)' : 'var(--text-secondary)',
                    fontWeight: i < 3 ? 600 : 400,
                  }}>
                    {kw.word} ({kw.count})
                  </span>
                ))}
              </div>
            </div>
          )}

          {aiAnalysis && (
            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 8 }}>
              <span style={{ fontSize: 11, color: 'var(--accent)', marginBottom: 4, display: 'block' }}>🤖 AI 增强分析</span>
              <pre style={{ fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', background: 'var(--bg-tertiary)', padding: '6px 10px', borderRadius: 'var(--radius-sm)', maxHeight: 150, overflow: 'auto' }}>
                {typeof aiAnalysis === 'string' ? aiAnalysis : JSON.stringify(aiAnalysis, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* 说明：提示词分析结果表示命名引擎已就绪 */}
      {analysis && (
        <div style={{
          padding: '6px 12px', borderRadius: 'var(--radius-sm)',
          background: 'rgba(0,230,118,0.1)', border: '1px solid rgba(0,230,118,0.2)',
          fontSize: 11, color: 'var(--success)', textAlign: 'center',
        }}>
          ✅ 提示词特征已注入命名引擎。生成命名预览时将基于这些风格自动匹配。
        </div>
      )}
    </div>
  );
}

function Tag({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ fontSize: 11, fontWeight: 500, color, background: 'var(--bg-tertiary)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>{value}</span>
    </div>
  );
}

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 10, color: 'var(--text-muted)', textAlign: 'center' }}>{label}</span>
      <div style={{ height: 8, borderRadius: 4, background: 'var(--bg-tertiary)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 4, background: color, transition: 'width 0.5s ease' }} />
      </div>
      <span style={{ fontSize: 10, color: 'var(--text-muted)', textAlign: 'center' }}>{value}</span>
    </div>
  );
}
