import { useRef, useEffect } from 'react';

interface RadarChartProps {
  data: Record<string, number>;
  size?: number;
  maxValue?: number;
}

export default function RadarChart({ data, size = 180, maxValue = 1 }: RadarChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);

    const keys = Object.keys(data);
    const values = Object.values(data);
    const count = keys.length;
    if (count < 3) return;

    const cx = size / 2;
    const cy = size / 2;
    const radius = size * 0.35;
    const levels = 5;
    const startAngle = -Math.PI / 2;

    let animProgress = 0;
    const duration = 800;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      animProgress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - animProgress, 3);

      ctx.clearRect(0, 0, size, size);

      // 背景网格
      for (let level = 1; level <= levels; level++) {
        const r = (radius / levels) * level;
        ctx.beginPath();
        for (let i = 0; i <= count; i++) {
          const angle = startAngle + (i / count) * Math.PI * 2;
          const px = cx + r * Math.cos(angle);
          const py = cy + r * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = level === levels ? 'rgba(136, 144, 181, 0.25)' : 'rgba(136, 144, 181, 0.1)';
        ctx.lineWidth = level === levels ? 1 : 0.5;
        ctx.stroke();
      }

      // 轴线
      for (let i = 0; i < count; i++) {
        const angle = startAngle + (i / count) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
        ctx.strokeStyle = 'rgba(136, 144, 181, 0.12)';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }

      // 数据区域填充
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const value = Math.min(values[i] / maxValue, 1) * eased;
        const angle = startAngle + (i / count) * Math.PI * 2;
        const px = cx + radius * value * Math.cos(angle);
        const py = cy + radius * value * Math.sin(angle);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 240, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 数据点
      for (let i = 0; i < count; i++) {
        const value = Math.min(values[i] / maxValue, 1) * eased;
        const angle = startAngle + (i / count) * Math.PI * 2;
        const px = cx + radius * value * Math.cos(angle);
        const py = cy + radius * value * Math.sin(angle);
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#00F0FF';
        ctx.fill();
      }

      // 标签
      for (let i = 0; i < count; i++) {
        const angle = startAngle + (i / count) * Math.PI * 2;
        const labelR = radius + 18;
        const px = cx + labelR * Math.cos(angle);
        const py = cy + labelR * Math.sin(angle);
        ctx.font = '11px "Inter", "PingFang SC", sans-serif';
        ctx.fillStyle = '#8890B5';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(keys[i], px, py);
      }

      if (animProgress < 1) {
        animRef.current = requestAnimationFrame(drawFrame);
      }
    };

    cancelAnimationFrame(animRef.current);
    animRef.current = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(animRef.current);
    };
  }, [data, size, maxValue]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
    />
  );
}
