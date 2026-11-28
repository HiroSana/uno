import { useEffect, useState } from 'react';
import { CinematicBurst } from './CinematicBurst.tsx';

export function ActionSparks() {
  const [spark, setSpark] = useState<{ x:number; y:number; amount:number; id:number } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let id = 0;
    function launch(event:MouseEvent) {
      if (!(event.target instanceof Element) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const button = event.target.closest<HTMLButtonElement | HTMLInputElement>('.app button, .app input[type="checkbox"]');
      if (!button || button.disabled || button.getAttribute('aria-disabled')==='true') return;
      const box = button.getBoundingClientRect();
      const x = event.detail ? event.clientX : box.left + box.width / 2;
      const y = event.detail ? event.clientY : box.top + box.height / 2;
      setSpark({ x, y, amount:button.matches('.primary,.draw-pile,.stack-accept,.uno-button')?7:2, id:++id });
      clearTimeout(timer);
      timer = setTimeout(() => setSpark(null), 600);
    }
    document.addEventListener('click', launch, true);
    return () => {
      document.removeEventListener('click', launch, true);
      clearTimeout(timer);
    };
  }, []);

  return spark && (
    <div className="action-sparks" style={{left:spark.x,top:spark.y}} key={spark.id} aria-hidden="true">
      <CinematicBurst amount={spark.amount} tint="#ffb156" />
    </div>
  );
}
