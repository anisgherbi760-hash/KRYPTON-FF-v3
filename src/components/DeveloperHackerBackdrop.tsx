import React, { useEffect, useRef } from 'react';

export const DeveloperHackerBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const glyphs = '01KRYPTONABCDEF#$%&*+-/<>';
    const fontSize = 14;
    let width = 0;
    let height = 0;
    let columns = 0;
    let drops: number[] = [];
    let rafId = 0;
    let lastDraw = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      columns = Math.max(12, Math.floor(width / (fontSize * 1.45)));
      drops = Array.from({ length: columns }, () => Math.random() * -40);
      ctx.fillStyle = '#030504';
      ctx.fillRect(0, 0, width, height);
    };

    resize();
    window.addEventListener('resize', resize);

    const draw = (ts: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (ts - lastDraw < 75) return; // Balanced ~13fps keeps CPU ultra-low
      lastDraw = ts;

      ctx.fillStyle = 'rgba(3, 5, 4, 0.11)';
      ctx.fillRect(0, 0, width, height);
      ctx.font = `500 ${fontSize}px "JetBrains Mono", monospace`;

      for (let i = 0; i < columns; i += 1) {
        const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
        const x = i * fontSize * 1.45;
        const y = drops[i] * fontSize;
        const isOrangeAccent = (i + Math.floor(drops[i])) % 23 === 0;
        ctx.fillStyle = isOrangeAccent
          ? 'rgba(255, 107, 0, 0.34)'
          : 'rgba(0, 255, 135, 0.28)';
        ctx.fillText(ch, x, y);

        if (y > height && Math.random() > 0.965) {
          drops[i] = Math.random() * -12;
        }
        drops[i] += 0.85;
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#030504]" aria-hidden="true">
      <canvas ref={canvasRef} className="block h-full w-full opacity-55" />
      <div className="absolute inset-0 dev-hacker-grid opacity-50" />
      <div className="absolute inset-0 dev-hacker-scanlines opacity-65" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 50% 15%, rgba(0,255,135,0.07), transparent 60%), radial-gradient(ellipse 55% 40% at 85% 85%, rgba(255,107,0,0.08), transparent 60%), radial-gradient(ellipse at center, transparent 40%, rgba(2,4,3,0.9) 100%)',
        }}
      />
    </div>
  );
};
