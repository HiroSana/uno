import { useEffect, useRef } from 'react';

type Spark = {
  vx: number;
  vy: number;
  life: number;
  width: number;
  color: string;
};

const DURATION = 1100;
const FULL_CIRCLE = Math.PI * 2;

function radialGlow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  stops: [number, string][],
) {
  const glow = context.createRadialGradient(x, y, 0, x, y, radius);
  for (const [offset, color] of stops) glow.addColorStop(offset, color);
  context.fillStyle = glow;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function CinematicBurst({ amount, tint, delay = 0 }: {
  amount: number;
  tint: string;
  delay?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const timer = window.setTimeout(() => {
      const context = canvas.getContext('2d');
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!context || !width || !height || document.hidden) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.scale(ratio, ratio);

      const x = width / 2, y = height / 2;
      const energy = Math.min(1.7, .55 + amount * .1);
      const reach = width * .43 * energy;
      const count = Math.round((width < 260 ? 43 : 66) * energy);
      const colors = ['#fff4bc', '#ffc664', '#ff8a3e', '#f3502c', tint];
      const sparks: Spark[] = Array.from({ length: count }, (_, index) => {
        const angle = Math.random() * FULL_CIRCLE;
        const speed = reach * (.38 + Math.random() * .85);
        return {
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * .69,
          life: .4 + Math.random() * .65,
          width: .85 + Math.random() * 2.15,
          color: colors[index % colors.length],
        };
      });
      const cloudCount = amount >= 6 ? 7 : 4;
      const smoke = Array.from({ length: cloudCount }, (_, index) => ({
        angle: index / cloudCount * FULL_CIRCLE + Math.random() * .6,
        size: reach * (.22 + Math.random() * .16),
        distance: reach * (.34 + Math.random() * .31),
      }));

      let start: number | undefined;
      function render(now: number) {
        if (!context) return;
        start ??= now;
        const progress = (now - start) / DURATION;
        context.clearRect(0, 0, width, height);
        if (progress >= 1 || document.hidden) return;
        const expansion = 1 - (1 - progress) ** 3;

        context.globalCompositeOperation = 'source-over';
        context.globalAlpha = Math.sin(progress * Math.PI) * .65;
        for (const cloud of smoke) {
          const distance = cloud.distance * expansion;
          radialGlow(
            context,
            x + Math.cos(cloud.angle) * distance,
            y + Math.sin(cloud.angle) * distance * .58 - progress * 15,
            cloud.size * (.26 + expansion),
            [[0, '#29180fee'], [.54, '#4d301583'], [1, '#29180f00']],
          );
        }

        context.globalCompositeOperation = 'lighter';
        if (amount >= 6 && progress < .58) {
          const heat = Math.sin((progress / .58) ** .7 * Math.PI);
          context.globalAlpha = heat * .48;
          radialGlow(context, x, y, reach * (1.05 + expansion * .25), [
            [0, '#ffcf5228'], [.35, '#ff822f64'], [.65, '#e848252d'], [1, '#ff762000'],
          ]);
          context.globalAlpha = heat * .67;
          for (const cloud of smoke) {
            const distance = cloud.distance * expansion;
            radialGlow(
              context,
              x + Math.cos(cloud.angle) * distance,
              y + Math.sin(cloud.angle) * distance * .65,
              cloud.size * (.42 + expansion),
              [[0, '#fff0aa88'], [.33, '#ff933776'], [.65, '#e9492b43'], [1, '#ff5f2000']],
            );
          }
        }
        const flash = Math.max(0, 1 - progress * 4.5);
        if (flash > 0) {
          context.globalAlpha = flash * .76;
          radialGlow(context, x, y, reach * (.32 + expansion * .73), [
            [0, '#fffbe3'], [.2, '#ffd581c9'], [.5, '#ff702657'], [1, '#ff6f0000'],
          ]);
          context.save();
          context.translate(x, y);
          context.scale(1, .14);
          context.globalAlpha = flash * .64;
          radialGlow(context, 0, 0, reach * 1.22, [[0, '#fffdf1'], [.24, tint], [1, '#ff9d4900']]);
          context.restore();
        }

        for (let wave = 0; wave < (amount >= 6 ? 3 : 2); wave++) {
          const age = progress * 2 - wave * .14;
          if (age <= 0 || age >= 1) continue;
          const radius = reach * (.15 + (1 - (1 - age) ** 2) * .87);
          context.globalAlpha = (1 - age) * (wave === 0 ? .94 : .59);
          context.strokeStyle = wave === 0 ? '#ffe4a1' : tint;
          context.lineWidth = (wave === 0 ? 2.8 : 1.4) * (1 - age * .7);
          context.beginPath();
          context.ellipse(x, y, radius, radius * .53, -.08, 0, FULL_CIRCLE);
          context.stroke();
        }

        context.lineCap = 'round';
        for (const spark of sparks) {
          if (progress >= spark.life) continue;
          const distance = 1 - (1 - progress) ** 2.1;
          const tail = Math.max(0, distance - .075 - spark.width * .019);
          const fall = progress * progress * 54;
          context.globalAlpha = (1 - progress / spark.life) ** .7;
          context.lineWidth = spark.width * (1 - progress * .7);
          context.strokeStyle = spark.color;
          context.beginPath();
          context.moveTo(x + spark.vx * tail, y + spark.vy * tail + fall * .78);
          context.lineTo(x + spark.vx * distance, y + spark.vy * distance + fall);
          context.stroke();
        }
        frame = requestAnimationFrame(render);
      }
      frame = requestAnimationFrame(render);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [amount, tint, delay]);

  return <canvas className="cinematic-burst" ref={canvasRef} aria-hidden="true" />;
}
