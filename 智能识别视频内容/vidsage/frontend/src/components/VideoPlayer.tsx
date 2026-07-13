import { useState, useRef, useCallback, forwardRef, useEffect } from 'react';

interface Marker {
  time: number;
  label: string;
}

interface VideoPlayerProps {
  src: string;
  markers?: Marker[];
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

const VideoPlayer = forwardRef<HTMLVideoElement, VideoPlayerProps>(
  function VideoPlayer({ src, markers = [] }, ref) {
    const innerRef = useRef<HTMLVideoElement>(null);
    const videoEl = (ref as React.RefObject<HTMLVideoElement>) || innerRef;
    const [playing, setPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(1);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const resetHideTimer = useCallback(() => {
      setShowControls(true);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (playing) {
        hideTimerRef.current = setTimeout(() => setShowControls(false), 3000);
      }
    }, [playing]);

    useEffect(() => {
      return () => {
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      };
    }, []);

    const togglePlay = () => {
      const el = videoEl.current;
      if (!el) return;
      if (el.paused) {
        el.play();
        setPlaying(true);
      } else {
        el.pause();
        setPlaying(false);
      }
    };

    const handleTimeUpdate = () => {
      const el = videoEl.current;
      if (!el) return;
      setCurrentTime(el.currentTime);
    };

    const handleLoadedMetadata = () => {
      const el = videoEl.current;
      if (!el) return;
      setDuration(el.duration);
    };

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
      const el = videoEl.current;
      if (!el) return;
      const t = Number(e.target.value);
      el.currentTime = t;
      setCurrentTime(t);
    };

    const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const el = videoEl.current;
      if (!el) return;
      const v = Number(e.target.value);
      el.volume = v;
      setVolume(v);
    };

    const toggleFullscreen = () => {
      const container = (videoEl.current as HTMLVideoElement | null)?.parentElement;
      if (!container) return;
      if (!document.fullscreenElement) {
        container.requestFullscreen();
        setIsFullscreen(true);
      } else {
        document.exitFullscreen();
        setIsFullscreen(false);
      }
    };

    const jumpTo = (time: number) => {
      const el = videoEl.current;
      if (!el) return;
      el.currentTime = time;
      setCurrentTime(time);
      if (el.paused) {
        el.play();
        setPlaying(true);
      }
    };

    const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

    return (
      <div
        style={{
          display: 'flex',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            background: '#000',
            position: 'relative',
          }}
          onMouseMove={resetHideTimer}
          onMouseLeave={() => playing && setShowControls(false)}
        >
          <video
            ref={videoEl}
            src={src}
            style={{
              flex: 1,
              width: '100%',
              objectFit: 'contain',
            }}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onEnded={() => setPlaying(false)}
            onClick={togglePlay}
          />

          {/* 自定义控制栏 */}
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              background: 'linear-gradient(transparent, rgba(0,0,0,0.8))',
              padding: '30px 12px 10px',
              opacity: showControls ? 1 : 0,
              transition: 'opacity 0.3s ease',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {/* 进度条 */}
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              style={{
                width: '100%',
                accentColor: 'var(--accent)',
                height: 3,
                cursor: 'pointer',
              }}
            />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  onClick={togglePlay}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#fff',
                    cursor: 'pointer',
                    fontSize: 16,
                    padding: 2,
                    lineHeight: 1,
                  }}
                >
                  {playing ? '⏸' : '▶'}
                </button>
                <span
                  style={{ color: '#fff', fontSize: 12, fontFamily: 'var(--font-mono)' }}
                >
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ color: '#fff', fontSize: 14 }}>🔊</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={handleVolumeChange}
                  style={{
                    width: 60,
                    accentColor: 'var(--accent)',
                    height: 3,
                    cursor: 'pointer',
                  }}
                />
                <button
                  onClick={toggleFullscreen}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#fff',
                    cursor: 'pointer',
                    fontSize: 14,
                    padding: '2px 6px',
                    lineHeight: 1,
                  }}
                >
                  {isFullscreen ? '↙' : '⛶'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* AI标签列表 */}
        {markers.length > 0 && (
          <div
            style={{
              width: 180,
              borderLeft: '1px solid var(--border-color)',
              overflow: 'auto',
              padding: '8px 0',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                padding: '0 12px 8px',
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text-secondary)',
                borderBottom: '1px solid var(--border-color)',
                marginBottom: 4,
              }}
            >
              AI识别标签
            </div>
            {markers.map((m, i) => (
              <div
                key={i}
                onClick={() => jumpTo(m.time)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 12px',
                  cursor: 'pointer',
                  transition: 'background var(--transition-fast)',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(0, 240, 255, 0.06)';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'transparent';
                }}
              >
                <span
                  style={{
                    fontSize: 11,
                    color: 'var(--accent)',
                    fontFamily: 'var(--font-mono)',
                    flexShrink: 0,
                  }}
                >
                  {formatTime(m.time)}
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {m.label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
);

export default VideoPlayer;
