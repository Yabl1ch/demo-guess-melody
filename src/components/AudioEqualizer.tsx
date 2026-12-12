import { useEffect, useRef } from 'react';
import { soundEngine } from '../audio/soundEngine';

interface AudioEqualizerProps {
  isPlaying: boolean;
}

const BAR_COUNT = 36;

export function AudioEqualizer({ isPlaying }: AudioEqualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let freqData: Uint8Array<ArrayBuffer> | null = null;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.floor(rect.width * dpr));
      const nextH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = (timeMs: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const analyser = soundEngine.getAnalyser();
      let hasLiveEnergy = false;

      if (isPlaying && analyser) {
        if (!freqData || freqData.length !== analyser.frequencyBinCount) {
          freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        }
        analyser.getByteFrequencyData(freqData);
        for (let i = 0; i < freqData.length; i++) {
          if (freqData[i] > 4) {
            hasLiveEnergy = true;
            break;
          }
        }
      }

      const smoothed = smoothedRef.current;
      const t = timeMs * 0.004;
      const padX = Math.max(6, w * 0.02);
      const usableW = w - padX * 2;
      const slotW = usableW / BAR_COUNT;
      const barW = Math.max(3, slotW * 0.56);
      const centerY = h * 0.5;
      const maxHalfH = h * 0.44;

      const grad = ctx.createLinearGradient(0, centerY - maxHalfH, 0, centerY + maxHalfH);
      grad.addColorStop(0, '#FFD479');
      grad.addColorStop(0.5, '#F5A623');
      grad.addColorStop(1, '#C96D24');

      for (let i = 0; i < BAR_COUNT; i++) {
        let target = 0.08;
        const normPos = i / (BAR_COUNT - 1);
        const arch = Math.sin(normPos * Math.PI);

        if (isPlaying) {
          if (hasLiveEnergy && freqData) {
            // Map lower-mid frequencies symmetrically from center for a balanced studio look
            const symIdx = Math.abs(i - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2);
            const bin = Math.min(freqData.length - 1, Math.floor(symIdx * (freqData.length * 0.62)));
            const raw = freqData[bin] / 255;
            target = Math.min(1, 0.12 + raw * 0.92 * (0.55 + arch * 0.45));
          } else if (!reducedMotion) {
            // Graceful warm synth fallback curve if browser throttles analyser on headless/first frame
            const wave =
              0.42 +
              0.28 * Math.sin(t * 2.1 + i * 0.55) +
              0.18 * Math.cos(t * 3.4 - i * 0.32);
            target = Math.max(0.14, Math.min(0.95, wave * (0.45 + arch * 0.55)));
          } else {
            target = 0.3 + arch * 0.35;
          }
        } else {
          // Calm vinyl lounge resting wave
          target = 0.07 + arch * 0.09;
        }

        const lerp = isPlaying ? 0.24 : 0.1;
        smoothed[i] = smoothed[i] + (target - smoothed[i]) * lerp;

        const halfH = Math.max(3, smoothed[i] * maxHalfH);
        const x = padX + i * slotW + (slotW - barW) * 0.5;
        const y = centerY - halfH;
        const radius = Math.min(barW * 0.5, halfH);

        ctx.fillStyle = isPlaying ? grad : 'rgba(245, 166, 35, 0.28)';
        ctx.beginPath();
        ctx.roundRect(x, y, barW, halfH * 2, radius);
        ctx.fill();
      }

      // Subtle center horizon line
      ctx.fillStyle = 'rgba(247, 243, 235, 0.08)';
      ctx.fillRect(padX, centerY - 0.5, usableW, 1);

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [isPlaying]);

  return (
    <div className="relative w-full h-28 sm:h-32 rounded-2xl bg-[#131018] border border-[#F7F3EB]/[0.08] overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: isPlaying ? 1 : 0.35,
          background:
            'radial-gradient(ellipse 65% 80% at 50% 50%, rgba(245, 166, 35, 0.12), transparent 72%)',
        }}
      />
      <canvas
        ref={canvasRef}
        className="relative z-10 w-full h-full block"
        aria-label="Визуализатор звуковой волны"
      />
    </div>
  );
}
