import { useAppStore } from '@/stores/appStore';

interface VidsageAPI {
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<void>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
  };
}

function getVidsage(): VidsageAPI | undefined {
  return (window as Record<string, unknown>).vidsage as VidsageAPI | undefined;
}

const isElectron = typeof getVidsage() !== 'undefined';

export default function Layout({ children }: { children: React.ReactNode }) {
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const handleMinimize = () => getVidsage()?.window.minimize();
  const handleMaximize = () => getVidsage()?.window.maximize();
  const handleClose = () => getVidsage()?.window.close();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        overflow: 'hidden',
      }}
    >
      <div
        className="glass"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 36,
          padding: '0 12px',
          flexShrink: 0,
          WebkitAppRegion: isElectron ? 'drag' : undefined,
          borderBottom: '1px solid var(--border-color)',
          zIndex: 100,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span
            style={{
              fontSize: 18,
              fontWeight: 700,
              background: 'linear-gradient(135deg, var(--accent), var(--accent-secondary))',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: 1,
            }}
          >
            VidSage·智析
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <button
            onClick={toggleTheme}
            title={theme === 'dark' ? '切换亮色模式' : '切换深色模式'}
            className="btn btn-ghost btn-sm"
            style={{
              fontSize: 16,
              padding: '4px 8px',
              WebkitAppRegion: 'no-drag',
            }}
          >
            {theme === 'dark' ? '🌙' : '☀️'}
          </button>

          {isElectron && (
            <>
              <button
                onClick={handleMinimize}
                className="btn btn-ghost btn-sm"
                style={{
                  fontSize: 14,
                  padding: '4px 10px',
                  WebkitAppRegion: 'no-drag',
                  lineHeight: 1,
                }}
                title="最小化"
              >
                ─
              </button>
              <button
                onClick={handleMaximize}
                className="btn btn-ghost btn-sm"
                style={{
                  fontSize: 14,
                  padding: '4px 10px',
                  WebkitAppRegion: 'no-drag',
                  lineHeight: 1,
                }}
                title="最大化"
              >
                □
              </button>
              <button
                onClick={handleClose}
                className="btn btn-ghost btn-sm"
                style={{
                  fontSize: 14,
                  padding: '4px 10px',
                  WebkitAppRegion: 'no-drag',
                  lineHeight: 1,
                  color: 'var(--danger)',
                }}
                title="关闭"
              >
                ✕
              </button>
            </>
          )}
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'hidden' }}>{children}</div>
    </div>
  );
}
