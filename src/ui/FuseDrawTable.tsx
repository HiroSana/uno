import { preload } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { BLANK_CARD, BLANK_COMBO_SIZE, CANCEL_CARD, DRAW_CARDS, DRAW_RULES, DRAW_TOOLS, FIRE_COAT, FUSE_LIVES, FUSE_TITLE, HEAT_LIMIT, REACTION_MS } from '../data/fuse-cats.ts';
import type { GameAction, GameLog, PlayerView } from '../game/types.ts';
import type { RoomSnapshot } from '../server/types.ts';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';
import { TurnClock } from './TableFeedback.tsx';

type CardKind = typeof DRAW_CARDS[number]['kind'];
const cardInfo = (kind: string | undefined) => DRAW_CARDS.find(card => card.kind === kind);
const cardArt = (kind?: CardKind) => `/fuse-cards/${kind===FIRE_COAT.kind?FIRE_COAT.art:kind??'back'}.jpg`;

function CardArtwork({kind,lazy=false}:{kind?:CardKind;lazy?:boolean}) {
  return <img src={cardArt(kind)} alt="" width={480} height={480} draggable={false} loading={lazy?'lazy':undefined}/>;
}

export function IllustratedCard({kind}:{kind?:CardKind}) {
  const info=cardInfo(kind);
  return <span className={`kitchen-card-face kitchen-card-${kind??'back'}`} aria-hidden="true">
    <CardArtwork kind={kind}/>
    {info&&<span className="kitchen-card-title"><b>{info.name}</b><small>{info.badge}</small></span>}
  </span>;
}

export function IllustratedRules() {
  return <details className="fuse-rules kitchen-rules">
    <summary>Cách chơi</summary>
    <ol>{DRAW_RULES.map(rule=><li key={rule}>{rule}</li>)}</ol>
    <ul className="kitchen-card-legend" aria-label="Hiệu ứng từng lá">
      {DRAW_CARDS.map(card=><li key={card.kind} className={`kitchen-card-${card.kind}`}><CardArtwork kind={card.kind} lazy/><div><strong>{card.name}</strong><p>{card.text}</p></div></li>)}
    </ul>
  </details>;
}

export function IllustratedGuide() {
  return <section className="kitchen-guide" aria-labelledby="fuse-tools-title">
    <div className="kitchen-guide-title"><h2 id="fuse-tools-title">Nhìn lá, đoán thế trận</h2><span>{DRAW_CARDS.length} loại lá</span></div>
    <div className="kitchen-gallery">
      {DRAW_CARDS.map(card=><div key={card.kind} title={card.text}><IllustratedCard kind={card.kind}/><span className="kitchen-sr">{card.name}. {card.text}</span></div>)}
    </div>
    <IllustratedRules/>
  </section>;
}

function HeatPips({amount}:{amount:number}) {
  return <span className="kitchen-heat" data-hot={amount===HEAT_LIMIT-1} role="img" aria-label={`${amount} trên ${HEAT_LIMIT} Nhiệt`}>
    <b>{amount}/{HEAT_LIMIT} Nhiệt</b>{Array.from({length:HEAT_LIMIT},(_,i)=><i key={i} className={i<amount?'kitchen-hot':''} aria-hidden="true"/>)}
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
  const event=view.logs.slice().reverse().find(log=>['kitchen-take','kitchen-spark','kitchen-tool','kitchen-cancel','kitchen-vent','kitchen-salvage'].includes(log.kind));
  const info=cardInfo(event?.card?.kind);
  const explosion=event?.kind==='kitchen-spark'&&view.logs.some(log=>log.id>event.id&&log.kind==='fuse-blast');
  const blocked=event?.kind==='kitchen-spark'&&!explosion&&view.logs.some(log=>log.id>event.id&&log.kind==='fuse-block');
  const actor=event?.player!==undefined?view.players[event.player]?.name:'';
  let label='Chưa có lá nào lật';
  if(event?.kind==='kitchen-cancel')label=event.text;
  else if(explosion)label=`${actor} mất 1 mạng`;
  else if(blocked)label=`${actor} đã đỡ Nhiệt`;
  else if(event?.kind==='kitchen-take')label=info?`Bạn bốc được ${info.name}`:`${actor} bốc một lá`;
  else if(event?.kind==='kitchen-tool')label=`${actor} đánh ${info?.name}`;
  else if(event?.kind==='kitchen-spark')label=info?`${actor} lật ${info.name}`:'Chồng úp đã hết · +2 Nhiệt';
  else if(event?.kind==='kitchen-vent'||event?.kind==='kitchen-salvage')label=event.text;
  return <div className="kitchen-reveal" aria-live="polite">
    <span>{event?.kind==='kitchen-tool'||event?.kind==='kitchen-cancel'?'Lá vừa đánh':event?.kind==='kitchen-vent'?'Lá vừa bỏ':event?.kind==='kitchen-salvage'?'Lá vừa lấy lại':'Lá vừa lật'}</span>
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
  const ready=!busy&&(!room||connected);
  const enabled=view.canDraw&&ready;
  const choices=kitchen.choices;
  const effect=kitchen.effect;
  const counter=kitchen.canRespond&&view.hand.find(card=>card.face.kind===CANCEL_CARD.kind&&view.playableIds.includes(card.id));
  const blanks=view.hand.filter(card=>card.face.kind===BLANK_CARD.kind).length;
  const [selection,setSelection]=useState<{revision:number;cardId?:string;target?:number}|null>(null);
  const picking=selection?.revision===view.revision&&view.canDraw?selection:null;
  const pickedKind=picking?.cardId?view.hand.find(card=>card.id===picking.cardId)?.face.kind:undefined;
  const pickedTool=pickedKind?DRAW_TOOLS.find(tool=>tool.kind===pickedKind):undefined;
  const validTargets=pickedTool?kitchen.toolTargets?.[pickedTool.kind]:kitchen.comboTargets;
  const notice=view.logs.at(-1);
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
      {kitchen.skipping?.[seat]&&<small className="kitchen-skip-seat"><Icon name="clock" size={13}/> Mất lượt kế tiếp</small>}
      {kitchen.coats?.[seat]&&<small className="kitchen-coat-seat"><Icon name="shield" size={13}/> Áo chống lửa</small>}
      {kitchen.pantryLocks?.[seat]&&<small className="kitchen-lock-seat"><Icon name="close" size={13}/> Tủ bếp bị khóa</small>}
      {kitchen.sealed?.[seat]&&<small className="kitchen-coat-seat"><Icon name="shield" size={13}/> Túi niêm phong</small>}
      {kitchen.handoff===seat&&<small className="kitchen-coat-seat"><Icon name="clock" size={13}/> Được gọi vào ca</small>}
    </li>)}</ul>

    <div className="kitchen-board">
      <section className="kitchen-stage" aria-label="Bàn bốc bài" data-danger={mine&&kitchen.heat[view.me]===HEAT_LIMIT-1}>
        <div className="kitchen-turn" role="status"><strong key={`${view.current}:${live}:${!!effect}`} className="kitchen-turn-shift" data-mine={mine&&!effect}>{effect?'Chờ phản ứng':live?(mine?'Đến lượt bạn':`${view.players[view.current].name} đang đi`):'Ván đã kết thúc'}</strong>{live&&room?.turnDeadline!==undefined&&<TurnClock deadline={room.turnDeadline} serverTime={room.serverTime}/>}</div>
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
            <button className="kitchen-tap-card kitchen-deck" data-busy={busy} disabled={!enabled} aria-label={kitchen.gaugeTopHeat!==undefined?'Bốc lá trên':kitchen.drawBottom?'Bốc từ đáy':view.deckCount?'Bốc một lá':'Bốc khi chồng hết bài, nhận 2 nhiệt'} onClick={()=>onAction({type:'draw',player:view.me})}><IllustratedCard/></button>
            <small>{busy?'Đang lật…':kitchen.gaugeTopHeat!==undefined?'Bốc lá trên':kitchen.drawBottom?'Bốc từ đáy':!view.deckCount?'+2 nhiệt khi bốc':mine?'Chạm để bốc':'Chờ đến lượt'}</small>
          </div>
          <Reveal view={view}/>
        </div>}
        {kitchen.gaugeTopHeat!==undefined&&<div className="kitchen-reaction kitchen-gauge">
          <p role="status">{kitchen.gaugeTopHeat?'Lá trên cùng có Nhiệt.':'Lá trên cùng an toàn.'}</p>
          <button className="button primary" disabled={!enabled} onClick={()=>onAction({type:'second-draw',player:view.me})}>Bốc lá đáy</button>
        </div>}
        {kitchen.inspection&&<div className="kitchen-inspection" aria-label={`Bài vừa soi của ${view.players[kitchen.inspection.target].name}`}>
          <h2>{view.players[kitchen.inspection.target].name} · Bài vừa soi</h2>
          <div>{kitchen.inspection.cards.map((face,index)=>{
            const info=cardInfo(face.kind);
            return <span key={index} role="img" aria-label={info?.name}><IllustratedCard kind={info?.kind}/></span>;
          })}</div>
        </div>}
        {effect&&<div className="kitchen-reaction">
          <p role="status"><b>{view.players[effect.actor].name} đánh {cardInfo(effect.kind)?.name}</b>{effect.target!==undefined&&<> vào {view.players[effect.target].name}</>}{!room&&<> · {REACTION_MS/1000} giây để phản ứng</>}</p>
          {kitchen.canRespond&&<div>
            {counter&&<button className="button primary" disabled={!ready} onClick={()=>onAction({type:'play',player:view.me,cardId:counter.id})}><Icon name="close" size={16}/> Hủy hiệu ứng</button>}
            <button className="button outline" disabled={!ready} onClick={()=>onAction({type:'allow-tool',player:view.me})}>Cho hiệu ứng chạy</button>
          </div>}
        </div>}
        {notice&&['kitchen-combo','kitchen-skipped','kitchen-shuffle','kitchen-skip-marked','kitchen-heal','kitchen-lock','kitchen-swap-supplies','kitchen-seal-block','kitchen-ember-return','kitchen-blank-mold'].includes(notice.kind)&&<p className="kitchen-action-note" role="status">{notice.text}</p>}
        {live&&kitchen.guard&&<span className="kitchen-shield"><Icon name="shield" size={16}/> Găng bếp đã bật</span>}
        <CatMoment view={view} animated={animated}/>
      </section>

      <section className="kitchen-hand" aria-labelledby="kitchen-hand-title">
        <header><h2 id="kitchen-hand-title">Tay bài <small>{view.hand.length}</small></h2><span>{mine?(kitchen.pantryLocks?.[view.me]?'Tủ bếp bị khóa':kitchen.usedTool?'Đã dùng dụng cụ':'Dùng tối đa 1 dụng cụ'):view.players[view.me].eliminated?'Đang theo dõi':''}</span></header>
        {blanks>0&&<button className="button outline kitchen-combo" disabled={!enabled||!kitchen.comboTargets?.length} onClick={()=>setSelection({revision:view.revision})}><Icon name="cards" size={17}/> Combo lá trống · {blanks}/{BLANK_COMBO_SIZE}</button>}
        {picking&&<fieldset className="kitchen-targets">
          <legend>{pickedTool?`${pickedTool.name} · Chọn đối thủ`:'Lấy ngẫu nhiên 1 lá của ai?'}</legend>
          <div>{validTargets?.map(seat=><button key={seat} type="button" className="button outline" aria-pressed={picking.target===seat} disabled={!ready} onClick={()=>setSelection({...picking,target:seat})}>{view.players[seat].name}</button>)}</div>
          <div><button className="button primary" disabled={!ready||picking.target===undefined||!validTargets?.includes(picking.target)} onClick={()=>{
            if(picking.target===undefined)return;
            setSelection(null);
            onAction(picking.cardId?{type:'play',player:view.me,cardId:picking.cardId,target:picking.target}:{type:'blank-combo',player:view.me,target:picking.target});
          }}>Xác nhận</button><button className="text-button" onClick={()=>setSelection(null)}>Quay lại</button></div>
        </fieldset>}
        <div className="kitchen-hand-cards">{view.hand.map((card,index)=>{
          const info=cardInfo(card.face.kind)!;
          return <button key={card.id} className="kitchen-tap-card kitchen-hand-deal" style={{'--deal':`${Math.min(index,5)*37}ms`} as CSSProperties} disabled={!ready||!view.playableIds.includes(card.id)} title={info.text} aria-label={`${info.name}. ${info.text}`} onClick={()=>{
            if(DRAW_TOOLS.some(tool=>tool.kind===info.kind&&kitchen.toolTargets?.[tool.kind]?.length))setSelection({revision:view.revision,cardId:card.id});
            else onAction({type:'play',player:view.me,cardId:card.id});
          }}><IllustratedCard kind={info.kind}/></button>;
        })}{!view.hand.length&&<p>Tay bài trống.</p>}</div>
      </section>
    </div>
    {!live&&winner&&<section className="fuse-result"><h2>{view.winner===view.me?'Bạn trụ lại cuối cùng!':`${winner.name} thắng ván!`}</h2><button className="button primary" disabled={busy||!!room&&!connected} onClick={onAgain}><Icon name="refresh" size={18}/> {room&&!room.me.isHost?'Về phòng chờ':'Chơi lại'}</button></section>}
    <div className="fuse-table-foot"><IllustratedRules/><details className="fuse-rules"><summary>Nhật ký ván</summary><ol>{view.logs.slice(-10).reverse().map(log=><li key={log.id}>{log.text}</li>)}</ol></details></div>
  </main>;
}
