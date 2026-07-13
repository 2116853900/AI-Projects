import { useAppStore } from '@/stores/appStore';
import { useApplyRename } from '@/hooks/useApi';

function getDeviationColor(deviation: number): string {
  if (deviation < 0.3) return 'var(--success)';
  if (deviation < 0.6) return 'var(--warning)';
  return 'var(--danger)';
}

function getDeviationLabel(deviation: number): string {
  if (deviation < 0.3) return '正常';
  if (deviation < 0.6) return '轻微偏差';
  return '严重偏差';
}

export default function RenamePreviewModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const renamePreviews = useAppStore((s) => s.renamePreviews);
  const updateRenamePreview = useAppStore((s) => s.updateRenamePreview);
  const applyMutation = useApplyRename();

  const handleApply = () => {
    applyMutation.mutate(
      renamePreviews.map((p) => ({
        original_path: p.original_path,
        new_name: p.new_name,
      })),
      {
        onSuccess: () => {
          onClose();
        },
      }
    );
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        animation: 'fade-in 0.2s ease',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.6)',
          backdropFilter: 'blur(8px)',
        }}
        onClick={onClose}
      />

      <div
        className="glass"
        style={{
          position: 'relative',
          width: '90vw',
          maxWidth: 900,
          maxHeight: '85vh',
          borderRadius: 'var(--radius-xl)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: '1px solid var(--glass-border)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 24px',
            borderBottom: '1px solid var(--border-color)',
          }}
        >
          <h2
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: 'var(--text-primary)',
            }}
          >
            重命名预览对照表 ({renamePreviews.length})
          </h2>
          <button
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            style={{ fontSize: 18, padding: '4px 8px' }}
          >
            ✕
          </button>
        </div>

        <div
          style={{
            flex: 1,
            overflow: 'auto',
            padding: '16px 24px',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr
                style={{
                  borderBottom: '1px solid var(--border-color)',
                  textAlign: 'left',
                }}
              >
                <th
                  style={{
                    padding: '8px 10px',
                    color: 'var(--text-muted)',
                    fontWeight: 500,
                    fontSize: 11,
                    width: 50,
                  }}
                >
                  #
                </th>
                <th
                  style={{
                    padding: '8px 10px',
                    color: 'var(--text-muted)',
                    fontWeight: 500,
                    fontSize: 11,
                  }}
                >
                  原文件名
                </th>
                <th
                  style={{
                    padding: '8px 10px',
                    color: 'var(--text-muted)',
                    fontWeight: 500,
                    fontSize: 11,
                  }}
                >
                  新文件名
                </th>
                <th
                  style={{
                    padding: '8px 10px',
                    color: 'var(--text-muted)',
                    fontWeight: 500,
                    fontSize: 11,
                    width: 100,
                    textAlign: 'center',
                  }}
                >
                  风格偏差
                </th>
              </tr>
            </thead>
            <tbody>
              {renamePreviews.map((item, i) => {
                const deviationColor = getDeviationColor(item.style_deviation);
                return (
                  <tr
                    key={i}
                    style={{
                      borderBottom: '1px solid var(--border-color)',
                      transition: 'background var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.background = 'rgba(0, 240, 255, 0.03)';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.background = 'transparent';
                    }}
                  >
                    <td
                      style={{
                        padding: '10px',
                        color: 'var(--text-muted)',
                        fontSize: 12,
                      }}
                    >
                      {i + 1}
                    </td>
                    <td
                      style={{
                        padding: '10px',
                        color: 'var(--text-muted)',
                        fontSize: 12,
                        textDecoration: 'line-through',
                        maxWidth: 250,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.original_name}
                    </td>
                    <td style={{ padding: '10px' }}>
                      <input
                        className="input"
                        value={item.new_name}
                        onChange={(e) => updateRenamePreview(i, e.target.value)}
                        style={{
                          fontSize: 12,
                          padding: '6px 10px',
                          background: 'var(--bg-tertiary)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--accent)',
                        }}
                      />
                    </td>
                    <td style={{ padding: '10px', textAlign: 'center' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '3px 10px',
                          borderRadius: '12px',
                          fontSize: 11,
                          fontWeight: 600,
                          color: deviationColor,
                          background: `${deviationColor}15`,
                          border: `1px solid ${deviationColor}33`,
                        }}
                      >
                        {getDeviationLabel(item.style_deviation)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {renamePreviews.length === 0 && (
            <div
              style={{
                textAlign: 'center',
                padding: 60,
                color: 'var(--text-muted)',
                fontSize: 13,
              }}
            >
              暂无重命名预览数据
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 10,
            padding: '14px 24px',
            borderTop: '1px solid var(--border-color)',
          }}
        >
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-ghost btn-sm">🎨 批量优化风格</button>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleApply}
            disabled={applyMutation.isPending || renamePreviews.length === 0}
          >
            {applyMutation.isPending ? '⏳ 执行中...' : '✅ 确认执行'}
          </button>
        </div>
      </div>
    </div>
  );
}
