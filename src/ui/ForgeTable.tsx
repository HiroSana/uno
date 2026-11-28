import type { CSSProperties } from 'react';
import { FORGE_VARIANTS, forgeTool, isForgeMode } from '../game/forge-rules.ts';
import type { GameAction, PlayerView } from '../game/types.ts';
import type { RoomSnapshot } from '../server/types.ts';
import { CardArt, faceLabel } from './Card.tsx';
import { CinematicBurst } from './CinematicBurst.tsx';
import { DiscardPile } from './DiscardPile.tsx';
import type { CardPreview } from './DiscardPile.tsx';
import { Icon } from './Icon.tsx';
import { DrawFeedback, TurnBanner } from './TableFeedback.tsx';

function FurnaceMark() {
  return <div className="forge-furnace" aria-hidden="true"><i/><span className="forge-cat"><b/><b/></span><span className="forge-furnace-base"/></div>;
}

export function ForgeIntro({ onSolo, onOnline, onRules, onResume }: {onSolo:()=>void;onOnline:()=>void;onRules:()=>void;onResume?:()=>void}) {
  return <section className="forge-intro" aria-labelledby="forge-heading">
    <div className="forge-intro-art"><FurnaceMark/></div>
    <div className="forge-intro-copy">
      <h2 id="forge-heading">Mèo Canh Lò</h2>
      <p>Rèn pha lê, canh nhiệt và cất điểm trước khi lò nổ.</p>
      <div className="forge-intro-actions">
        <button className="button primary" onClick={onSolo}><Icon name="play" size={18}/> Chơi với bot</button>
        <button className="button outline" onClick={onOnline}><Icon name="people" size={18}/> Chơi online</button>
        <button className="text-button" onClick={onRules}>Luật chơi</button>
        {onResume&&<button className="text-button" onClick={onResume}><Icon name="refresh" size={17}/> Tiếp tục ván rèn</button>}
      </div>
    </div>
  </section>;
}

export function ForgeTable({ view, room, round, busy, toast, reducedMotion, soundEnabled, preview, impactDelay, onAction, onRules }: {
  view:PlayerView;
  room:RoomSnapshot|null;
  round:number;
  busy:boolean;
  toast:boolean;
  reducedMotion:boolean;
  soundEnabled:boolean;
  preview?:CardPreview;
  impactDelay:number;
  onAction:(action:GameAction,source?:HTMLElement)=>void;
  onRules:()=>void;
}) {
  const forge=view.forge;
  if(!forge||!isForgeMode(view.mode))return null;
  const variant=FORGE_VARIANTS[view.mode];
  const completed=view.phase==='round-over'||view.phase==='stalled';
  const last=view.logs.at(-1);
  const hot=forge.heat>=forge.limit-2;
  return <main className="forge-layout" style={{'--forge-accent':variant.color} as CSSProperties}>
    <TurnBanner view={view} online={Boolean(room)} busy={busy} completed={completed} deadline={room?.turnDeadline} serverTime={room?.serverTime}/>
    <section className="forge-board" aria-label="Lò rèn dùng chung">
      <div className="forge-players" aria-label="Pha lê của từng người">
        {view.players.map((player,seat)=><div key={player.id} className={`forge-player ${seat===view.current&&!completed?'forge-player-current':''}`}>
          <strong>{seat===view.me?'Bạn':player.name}</strong>
          {player.eliminated?<span>Đã rời bàn</span>:room?.members.find(member=>member.seat===seat)?.connected===false?<span>Mất kết nối</span>:<span>{player.count} lá</span>}
          <span><b>{forge.shards[seat]}</b> đang giữ</span>
          <span><b>{view.scores[seat]}</b> đã cất</span>
        </div>)}
      </div>
      <div className="forge-bench">
        <div className={`forge-reactor ${hot?'forge-reactor-hot':''}`}>
          <FurnaceMark/>
          {last?.kind==='forge-burst'&&!reducedMotion&&<CinematicBurst key={last.id} amount={12} tint="#ffc06c"/>}
          <strong>Nhiệt lò <span>{forge.heat}/{forge.limit}</span></strong>
          <div className="forge-gauge" role="meter" aria-label="Nhiệt lò" aria-valuemin={0} aria-valuemax={forge.limit} aria-valuenow={forge.heat}>
            <span style={{width:`${100*forge.heat/forge.limit}%`}}/>
          </div>
        </div>
        <div className="forge-previous-tool">
          <DiscardPile view={view} game={room?.code??view.mode} round={round} soundEnabled={soundEnabled} reducedMotion={reducedMotion} preview={preview} impactDelay={impactDelay} caption="CÔNG CỤ VỪA LẬT"/>
        </div>
      </div>
      <div className="forge-board-meta"><span>Đích <b>{forge.target} ◆</b></span><span>Còn <b>{forge.turnsLeft}</b> lượt</span><button className="text-button" onClick={onRules}>Luật {variant.name}</button></div>
    </section>
    {last&&<div className={`table-event ${toast?'event-muted':''}`} key={last.id} aria-live="polite"><Icon name={last.kind==='forge-burst'?'bolt':last.kind==='timeout'?'clock':'spark'}/><span>{last.text}</span></div>}
    <section className="forge-hand" aria-label="Công cụ trong tay bạn">
      <div className="forge-hand-heading">
        <h2>Công cụ của bạn</h2>
        <div className="forge-hand-actions">
          <button className="button outline" disabled={busy||!view.canDraw} onClick={()=>onAction({type:'draw',player:view.me})}><Icon name="cards" size={17}/> Tiếp tế</button>
          <button className="button primary" disabled={busy||!forge.canBank} onClick={()=>onAction({type:'bank',player:view.me})}><Icon name="gem" size={17}/> Cất {forge.shards[view.me]} pha lê</button>
        </div>
      </div>
      <div className="forge-tools">
        {view.hand.map(card=>{
          const tool=forgeTool(card.face.kind);
          const atRisk=Boolean(tool&&forge.heat+tool.heat>=forge.limit);
          return <button key={card.id} className={`forge-tool-button ${preview?.card.id===card.id?'card-in-flight':''}`} disabled={busy||!view.playableIds.includes(card.id)}
            onClick={event=>onAction({type:'play',player:view.me,cardId:card.id},event.currentTarget)}
            aria-label={`Dùng ${faceLabel(card.face)}${atRisk?' · sẽ làm nổ lò':''}`}>
            <CardArt face={card.face}/>
            {atRisk&&<span className="forge-tool-risk"><Icon name="bolt" size={13}/> Gây nổ</span>}
          </button>;
        })}
        {view.hand.length===0&&<p>Hết công cụ. Tiếp tế để rút thêm lá.</p>}
      </div>
    </section>
    <details className="forge-journal"><summary>Nhật ký bàn chơi</summary><ol>{view.logs.slice(-8).reverse().map(entry=><li key={entry.id}>{entry.text}</li>)}</ol></details>
    <div className="forge-draw-effects"><DrawFeedback key={round} view={view} reducedMotion={reducedMotion}/></div>
  </main>;
}
