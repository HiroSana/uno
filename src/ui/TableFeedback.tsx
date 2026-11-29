import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { PlayerView } from '../game/types.ts';
import { CardArt } from './Card.tsx';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';

export function TurnBanner({ view, online, busy, completed, deadline, serverTime }: {
  view: PlayerView;
  online: boolean;
  busy: boolean;
  completed: boolean;
  deadline?:number;
  serverTime?:number;
}) {
  const mine = !completed && view.current === view.me;
  const drawRequired = mine && view.canDraw && view.playableIds.length === 0;
  const stack = mine && view.pending?.kind === 'stack' ? view.pending.amount : undefined;
  const needed = drawRequired ? 'draw' : stack ? 'stack' : 'turn';
  let instruction = view.notice;
  if (completed) instruction = 'Thêm một ván nữa nhé?';
  else if (busy) instruction = 'Đang gửi nước đi…';
  else if (stack) instruction = view.playableIds.length ? 'Đánh tiếp lá phạt hoặc nhận bài.' : 'Bạn cần nhận bài phạt.';
  else if (drawRequired) instruction = 'Không có lá hợp lệ. Hãy rút bài.';
  else if (!mine) instruction = 'Chuẩn bị lá bài tiếp theo của bạn.';

  return (
    <div className={`turn-banner ${mine ? 'your-turn' : ''} ${busy ? 'sending-move' : ''} ${mine && stack ? 'turn-penalty' : ''}`} role="status">
      <span className="turn-indicator" aria-hidden="true" />
      <strong key={mine ? needed : view.current}>
        {completed ? 'Ván đã kết thúc' : mine ? 'Đến lượt bạn' : `${view.players[view.current].name} ${online ? 'đang đi lượt' : 'đang nghĩ'}`}
      </strong>
      <span className="turn-instruction">{instruction}</span>
      {!completed&&deadline!==undefined&&<TurnClock deadline={deadline} serverTime={serverTime}/>}
    </div>
  );
}

export function TurnClock({deadline,serverTime}:{deadline:number;serverTime?:number}){
  const [seconds,setSeconds]=useState(()=>Math.max(0,Math.ceil((deadline-(serverTime??Date.now()))/1000)));
  useEffect(()=>{
    const due=Date.now()+deadline-(serverTime??Date.now());
    const update=()=>setSeconds(Math.max(0,Math.ceil((due-Date.now())/1000)));
    update();
    const timer=setInterval(update,200);
    return()=>clearInterval(timer);
  },[deadline,serverTime]);
  return <time className={`turn-clock${seconds<=3?' turn-clock-urgent':''}`} role="timer" aria-label={`Còn ${seconds} giây`}>{seconds}<small>s</small></time>;
}

export function DrawPile({ view, busy, drawing, draw }: { view: PlayerView; busy: boolean; drawing: boolean; draw: () => void }) {
  const required = view.canDraw && view.playableIds.length === 0;
  return (
    <button
      className={`draw-pile ${view.canDraw ? 'available' : ''} ${required ? 'draw-required' : ''} ${drawing?'draw-windup':''}`}
      onClick={draw}
      disabled={!view.canDraw || busy}
      aria-label={`${required ? 'Rút bài để tiếp tục' : 'Rút bài'} · chồng còn ${view.deckCount} lá`}
    >
      <span className="pile-layer layer-two" />
      <span className="pile-layer layer-one" />
      <CardArt back={!view.drawBack} face={view.drawBack} />
      {drawing&&<span className="drawing-card" aria-hidden="true"><CardArt back/></span>}
      {required && <span className="draw-prompt" aria-hidden="true"><Icon name="chevron" size={16} /> Rút bài</span>}
      <span className="pile-caption">CHỒNG RÚT <b>{view.deckCount}</b></span>
    </button>
  );
}

export function StackAlert({ view }: { view: PlayerView }) {
  const pending = view.pending;
  if (pending?.kind !== 'stack' || !pending.amount) return null;
  const mine = pending.player === view.me;
  const instruction = mine
    ? (view.playableIds.length ? `Đánh lá phạt từ +${pending.lastAmount}, hoặc nhận bài.` : 'Bạn cần nhận số bài này.')
    : `${view.players[pending.player].name} cần phản hồi.`;
  return (
    <div className={`pending-stack-banner stack-alert ${mine ? 'stack-alert-mine' : ''}`} role="status">
      <span className="stack-total" key={pending.amount}><Icon name="bolt" size={19} /> +{pending.amount}</span>
      <span><strong>Bài phạt cộng dồn</strong><br />{instruction}</span>
    </div>
  );
}

export function DrawFeedback({ view, reducedMotion }: { view: PlayerView; reducedMotion: boolean }) {
  const drawn = view.stats.drawn[view.me];
  const lastDrawn = useRef(drawn);
  const [receipt, setReceipt] = useState<{ total: number; count: number } | null>(null);
  useLayoutEffect(() => {
    const count = drawn - lastDrawn.current;
    lastDrawn.current = drawn;
    if (count > 0) setReceipt({ total: drawn, count });
  }, [drawn]);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), 1650);
    return () => clearTimeout(timer);
  }, [receipt]);

  return (
    <>
      <span className="draw-announcement" role="status">
        {receipt && <span key={receipt.total}>Bạn nhận {receipt.count} lá.</span>}
      </span>
      {receipt && (
        <div className={`draw-receipt ${receipt.count > 1 ? 'draw-receipt-multiple' : ''}`} key={receipt.total} aria-hidden="true">
          {!reducedMotion && <CinematicBurst amount={receipt.count > 1 ? receipt.count + 3 : 1} tint={receipt.count > 1 ? '#ff923f' : '#ffdc85'} />}
          {Array.from({ length: Math.min(receipt.count, 5) }, (_, index) => (
            <span key={index} className="draw-flying-card" style={{ '--flight-index': index } as CSSProperties}><CardArt back /></span>
          ))}
          <span className="draw-receipt-count">
            <Icon name={receipt.count > 1 ? 'bolt' : 'cards'} size={20} />
            <strong>+{receipt.count}</strong> {receipt.count === 1 ? 'lá vừa rút' : 'lá vừa nhận'}
          </span>
        </div>
      )}
    </>
  );
}
