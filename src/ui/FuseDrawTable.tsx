import { preload } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { DRAW_CARDS, DRAW_RULES, FUSE_LIVES, FUSE_TITLE, HEAT_LIMIT } from '../data/fuse-cats.ts';
import type { GameAction, GameLog, PlayerView } from '../game/types.ts';
import type { RoomSnapshot } from '../server/types.ts';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';
import { TurnClock } from './TableFeedback.tsx';

type CardKind = typeof DRAW_CARDS[number]['kind'];
const cardInfo = (kind: string | undefined) => DRAW_CARDS.find(card => card.kind === kind);
const cardArt = (kind?: CardKind) => `/fuse-cards/${kind??'back'}.jpg`;

export function IllustratedCard({kind}:{kind?:CardKind}) {
  const info=cardInfo(kind);
  return <span className={`kitchen-card-face kitchen-card-${kind??'back'}`} aria-hidden="true">
    <img src={cardArt(kind)} alt="" width={480} height={480} draggable={false}/>
    {info&&<span className="kitchen-card-title"><b>{info.name}</b><small>{info.badge}</small></span>}
  </span>;
}

export function IllustratedRules() {
  return <details className="fuse-rules kitchen-rules">
    <summary>Cách chơi</summary>
    <ol>{DRAW_RULES.map(rule=><li key={rule}>{rule}</li>)}</ol>
    <ul className="kitchen-card-legend" aria-label="Hiệu ứng từng lá">
      {DRAW_CARDS.map(card=><li key={card.kind}><img src={cardArt(card.kind)} width={480} height={480} alt="" loading="lazy"/><div><strong>{card.name}</strong><p>{card.text}</p></div></li>)}
    </ul>
  </details>;
}

export function IllustratedGuide() {
  return <section className="kitchen-guide" aria-labelledby="fuse-tools-title">
    <div className="kitchen-guide-title"><h2 id="fuse-tools-title">Nhìn lá, đoán thế trận</h2><span>7 loại lá</span></div>
    <div className="kitchen-gallery">
      {DRAW_CARDS.map(card=><div key={card.kind} title={card.text}><IllustratedCard kind={card.kind}/><span className="kitchen-sr">{card.name}. {card.text}</span></div>)}
    </div>
    <IllustratedRules/>
  </section>;
}

function HeatPips({amount}:{amount:number}) {
  return <span className="kitchen-heat" data-hot={amount===HEAT_LIMIT-1} role="img" aria-label={`${amount} trên ${HEAT_LIMIT} nhiệt`}>
    {Array.from({length:HEAT_LIMIT},(_,i)=><i key={i} className={i<amount?'kitchen-hot':''}/>)}
  </span>;
}

function CatMoment({view,animated}:{view:PlayerView;animated:boolean}) {
  const seen=useRef(view.logs.at(-1)?.id??0);
  const [moment,setMoment]=useState<GameLog|null>(null);
  useEffect(()=>{
    const incoming=view.logs.filter(log=>log.id>seen.current);
    seen.current=view.logs.at(-1)?.id??0;
    const latest=incoming.slice().reverse();
    const event=latest.find(log=>log.kind==='eliminated'||log.kind==='fuse-blast')??latest.find(log=>log.kind==='fuse-block');
    if(event)setMoment(event);
  },[view.logs]);
  useEffect(()=>{
    if(!moment)return;
    const timer=setTimeout(()=>setMoment(null),1700);
    return()=>clearTimeout(timer);
  },[moment]);
  if(!moment)return null;
  const caught=moment.kind==='fuse-block';
  const out=moment.kind==='eliminated';
  return <div key={moment.id} className="kitchen-moment" data-effect={caught?'guard':out?'out':'blast'} role="status">
    {animated&&<CinematicBurst amount={caught?18:30} tint={caught?'#69e5ce':out?'#df86ed':'#ff804e'} delay={510}/>}
    <strong>{caught?'ĐỠ LỬA!':out?'HẾT MẠNG!':'BÙM!'}</strong><span>{moment.text}</span>
  </div>;
}

function Reveal({view}:{view:PlayerView}) {
  const event=view.logs.slice().reverse().find(log=>['kitchen-take','kitchen-spark','kitchen-tool'].includes(log.kind));
  const info=cardInfo(event?.card?.kind);
  const explosion=event?.kind==='kitchen-spark'&&view.logs.some(log=>log.id>event.id&&log.kind==='fuse-blast');
  const blocked=event?.kind==='kitchen-spark'&&!explosion&&view.logs.some(log=>log.id>event.id&&log.kind==='fuse-block');
  const actor=event?.player!==undefined?view.players[event.player]?.name:'';
  const label=explosion?`${actor} mất 1 mạng`:blocked?`${actor} đã đỡ nhiệt`:event?.kind==='kitchen-take'?(info?`Bạn bốc được ${info.name}`:`${actor} bốc dụng cụ`):event?.kind==='kitchen-tool'?`${actor} dùng ${info?.name}`:info?`${actor} lật ${info.name}`:'Chưa có lá nào lật';
  return <div className="kitchen-reveal" aria-live="polite">
    <span>{event?.kind==='kitchen-tool'?'Lá vừa dùng':'Lá vừa lật'}</span>
    <div key={`card-${event?.id??0}`} className={`kitchen-reveal-card${event?' kitchen-flip':''}${explosion?' kitchen-explodes':''}`} data-reveal={event?.kind}>
      <IllustratedCard kind={info?.kind}/>
    </div>
    <small key={`label-${event?.id??0}`} className={event?.kind==='kitchen-spark'?'kitchen-spark-label':undefined}>{label}</small>
  </div>;
}

export function FuseDrawTable({view,room,connected,busy,animated,onAction,onHome,onSettings,onAgain}:{
  view:PlayerView;room:RoomSnapshot|null;connected:boolean;busy:boolean;animated:boolean;
  onAction:(action:GameAction)=>void;onHome:()=>void;onSettings:()=>void;onAgain:()=>void;
}) {
  for (const card of DRAW_CARDS) preload(cardArt(card.kind),{as:'image'});
  const kitchen=view.kitchen!;
  const live=view.phase==='turn';
  const mine=live&&view.current===view.me;
  const enabled=view.canDraw&&!busy&&(!room||connected);
  const choices=kitchen.choices;
  const winner=view.winner!==null?view.players[view.winner]:null;
  return <main className="fuse-shell kitchen-table">
    <header className="fuse-bar">
      <button className="button outline fuse-back" onClick={onHome}><Icon name="home" size={17}/> Sân chơi</button>
      <div className="fuse-table-title"><strong>{FUSE_TITLE}</strong><small>{room?`Phòng ${room.code} · ${connected?'Đã kết nối':'Đang nối lại…'}`:'Chơi với bot'}</small></div>
      <button className="icon-button" onClick={onSettings} aria-label="Cài đặt"><Icon name="settings" size={20}/></button>
    </header>

    <ul className="kitchen-seats" aria-label="Người chơi, mạng và nhiệt">{view.players.map((player,seat)=><li key={player.id} className={`${live&&view.current===seat?'kitchen-active':''}${player.eliminated?' kitchen-out':''}`}>
      <div className="kitchen-seat-name"><span aria-hidden="true">{['✦','◆','●','◒'][seat]}</span><strong>{seat===view.me?'Bạn':player.name}</strong><small>{player.count} lá</small></div>
      <div className="kitchen-seat-pips"><span className="fuse-hearts" role="img" aria-label={`${kitchen.lives[seat]} mạng`}>{Array.from({length:FUSE_LIVES},(_,i)=><span key={i} aria-hidden="true">{i<kitchen.lives[seat]?'♥':'♡'}</span>)}</span><HeatPips amount={kitchen.heat[seat]}/></div>
    </li>)}</ul>

    <div className="kitchen-board">
      <section className="kitchen-stage" aria-label="Bàn bốc bài" data-danger={mine&&kitchen.heat[view.me]===HEAT_LIMIT-1}>
        <div className="kitchen-turn" role="status"><strong key={`${view.current}:${live}`} className="kitchen-turn-shift" data-mine={mine}>{live?(mine?'Đến lượt bạn':`${view.players[view.current].name} đang đi`):'Ván đã kết thúc'}</strong>{live&&room?.turnDeadline!==undefined&&<TurnClock deadline={room.turnDeadline} serverTime={room.serverTime}/>}</div>
        {choices?<div className="kitchen-radar">
          <h1>Radar · Chọn một lá</h1>
          <div>{choices.map((face,index)=>{
            const info=cardInfo(face.kind);
            return <button key={index} className="kitchen-tap-card" disabled={!enabled} aria-label={`Bốc ${info?.name??'lá'} ${index===0?'trên cùng':'thứ hai'}`} onClick={()=>onAction({type:index===0?'draw':'second-draw',player:view.me})}><IllustratedCard kind={info?.kind}/><span>{index===0?'Trên cùng':'Thứ hai'}</span></button>;
          })}</div>
          <small>Chỉ bạn thấy hai lá này.</small>
        </div>:<div className="kitchen-piles">
          <div className="kitchen-pile">
            <span>Chồng úp · {view.deckCount}</span>
            <button className="kitchen-tap-card kitchen-deck" data-busy={busy} disabled={!enabled} aria-label={view.deckCount?'Bốc một lá':'Bốc khi chồng hết bài, nhận 2 nhiệt'} onClick={()=>onAction({type:'draw',player:view.me})}><IllustratedCard/></button>
            <small>{busy?'Đang lật…':!view.deckCount?'+2 nhiệt khi bốc':mine?'Chạm để bốc':'Chờ đến lượt'}</small>
          </div>
          <Reveal view={view}/>
        </div>}
        {live&&kitchen.guard&&<span className="kitchen-shield"><Icon name="shield" size={16}/> Găng bếp đã bật</span>}
        <CatMoment view={view} animated={animated}/>
      </section>

      <section className="kitchen-hand" aria-labelledby="kitchen-hand-title">
        <header><h2 id="kitchen-hand-title">Tay bài <small>{view.hand.length}</small></h2><span>{mine?(kitchen.usedTool?'Đã dùng dụng cụ':'Dùng tối đa 1 dụng cụ'):view.players[view.me].eliminated?'Đang theo dõi':''}</span></header>
        <div className="kitchen-hand-cards">{view.hand.map((card,index)=>{
          const info=cardInfo(card.face.kind)!;
          return <button key={card.id} className="kitchen-tap-card kitchen-hand-deal" style={{'--deal':`${Math.min(index,5)*37}ms`} as CSSProperties} disabled={!enabled||!view.playableIds.includes(card.id)} title={info.text} aria-label={`${info.name}. ${info.text}`} onClick={()=>onAction({type:'play',player:view.me,cardId:card.id})}><IllustratedCard kind={info.kind}/></button>;
        })}{!view.hand.length&&<p>Tay bài trống.</p>}</div>
      </section>
    </div>
    {!live&&winner&&<section className="fuse-result"><h2>{view.winner===view.me?'Bạn trụ lại cuối cùng!':`${winner.name} thắng ván!`}</h2><button className="button primary" disabled={busy||!!room&&!connected} onClick={onAgain}><Icon name="refresh" size={18}/> {room&&!room.me.isHost?'Về phòng chờ':'Chơi lại'}</button></section>}
    <div className="fuse-table-foot"><IllustratedRules/><details className="fuse-rules"><summary>Nhật ký ván</summary><ol>{view.logs.slice(-10).reverse().map(log=><li key={log.id}>{log.text}</li>)}</ol></details></div>
  </main>;
}
