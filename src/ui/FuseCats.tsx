import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { FUSE_LIVES, FUSE_MAX, FUSE_RULES, FUSE_TITLE, FUSE_TOOLS } from '../data/fuse-cats.ts';
import type { GameAction, GameLog, PlayerView } from '../game/types.ts';
import type { RoomSnapshot } from '../server/types.ts';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';
import { TurnClock } from './TableFeedback.tsx';

function Rules() {
  return <details className="fuse-rules"><summary>Cách chơi</summary><ol>{FUSE_RULES.map(rule=><li key={rule}>{rule}</li>)}</ol></details>;
}

export function FuseHome({brand,onSettings,onSolo,onOnline,onResume}:{
  brand:ReactNode;onSettings:()=>void;onSolo:(seats:number)=>void;onOnline:()=>void;onResume?:()=>void;
}) {
  const [seats,setSeats]=useState(4);
  return <div className="fuse-shell fuse-home">
    <header className="fuse-bar">{brand}<div><a href="?view=library">Thư viện</a><button className="icon-button" onClick={onSettings} aria-label="Cài đặt"><Icon name="settings" size={20}/></button></div></header>
    <main>
      <section className="fuse-splash" aria-labelledby="fuse-title">
        <img src="/fuse-cats.jpg" alt="" width={1200} height={800} fetchPriority="high"/>
        <div className="fuse-intro">
          <p className="fuse-eyebrow">Game thẻ bài · 2–4 người</p>
          <h1 id="fuse-title">Mèo<br/>{' '}Châm Ngòi<span>.</span></h1>
          <p>Bốc bài, chuyền ngòi và giữ mạng khi cả bàn dùng chung một sợi dây cháy.</p>
          <div className="fuse-home-actions">
            <button className="button primary" onClick={onOnline}><Icon name="people" size={19}/> Chơi cùng bạn</button>
            <div className="fuse-solo"><button className="button outline" onClick={()=>onSolo(seats)}><Icon name="play" size={17}/> Chơi với bot</button><select aria-label="Số ghế khi chơi với bot" value={seats} onChange={event=>setSeats(Number(event.target.value))}>{[2,3,4].map(count=><option key={count} value={count}>{count} ghế</option>)}</select></div>
          </div>
          {onResume&&<button className="text-button fuse-resume" onClick={onResume}><Icon name="refresh" size={16}/> Tiếp tục ván đã lưu</button>}
        </div>
      </section>
      <section className="fuse-field-guide" aria-labelledby="fuse-tools-title">
        <h2 id="fuse-tools-title">Dụng cụ trên bàn</h2>
        <div className="fuse-tool-guide">{FUSE_TOOLS.map(tool=><article key={tool.kind} className={`fuse-tool fuse-tool-${tool.kind}`}>
          <span aria-hidden="true">{tool.symbol}</span><div><h3>{tool.name}</h3><p>{tool.text}</p></div>
        </article>)}</div>
        <Rules/>
      </section>
    </main>
  </div>;
}

function FuseEvent({view,animated}:{view:PlayerView;animated:boolean}) {
  const lastSeen=useRef(view.logs.at(-1)?.id??0);
  const [blast,setBlast]=useState<GameLog|null>(null);
  useEffect(()=>{
    const next=view.logs.filter(log=>log.id>lastSeen.current&&(log.kind==='fuse-blast'||log.kind==='fuse-block')).at(-1);
    lastSeen.current=view.logs.at(-1)?.id??0;
    if(next)setBlast(next);
  },[view.logs]);
  useEffect(()=>{
    if(!blast)return;
    const timer=setTimeout(()=>setBlast(null),1350);
    return()=>clearTimeout(timer);
  },[blast]);
  if(!blast)return null;
  const blocked=blast.kind==='fuse-block';
  return <div key={blast.id} className={`fuse-impact${blocked?' fuse-impact-blocked':''}`} role="status">
    {animated&&<CinematicBurst amount={blocked?12:23} tint={blocked?'#79e3c9':'#ff8649'}/>}
    <strong>{blocked?'ĐÃ ĐỠ NỔ!':'BÙM!'}</strong><span>{view.players[blast.player!]?.name} {blocked?'vẫn an toàn':'mất 1 mạng'}</span>
  </div>;
}

export function FuseTable({view,room,connected,busy,animated,onAction,onHome,onSettings,onAgain}:{
  view:PlayerView;room:RoomSnapshot|null;connected:boolean;busy:boolean;animated:boolean;
  onAction:(action:GameAction)=>void;onHome:()=>void;onSettings:()=>void;onAgain:()=>void;
}) {
  const fuse=view.fuse!;
  const live=view.phase==='turn';
  const mine=live&&view.current===view.me;
  const winner=view.winner!==null?view.players[view.winner]:null;
  const blocked=busy||!!room&&!connected;
  const newest=view.logs.at(-1);
  const danger=fuse.length<=2;
  return <main className="fuse-shell fuse-table">
    <header className="fuse-bar">
      <button className="button outline fuse-back" onClick={onHome}><Icon name="home" size={17}/> Về sân chơi</button>
      <div className="fuse-table-title"><strong>{FUSE_TITLE}</strong><small>{room?`Phòng ${room.code} · ${connected?'Đã kết nối':'Đang nối lại…'}`:'Chơi với bot'}</small></div>
      <button className="icon-button" onClick={onSettings} aria-label="Cài đặt"><Icon name="settings" size={20}/></button>
    </header>
    <ul className="fuse-seats" aria-label="Người chơi và số mạng">{view.players.map((player,seat)=><li key={player.id} className={`${live&&view.current===seat?'fuse-seat-active':''}${player.eliminated?' fuse-seat-out':''}`}>
      <span className="fuse-seat-icon" aria-hidden="true">{['✦','◆','●','◒'][seat]}</span>
      <div><strong>{player.name}{seat===view.me?' · Bạn':''}</strong><small>{player.eliminated?'Hết mạng':`${player.count} lá`}</small></div>
      <span className="fuse-hearts" aria-label={`${fuse.lives[seat]} mạng`}>{Array.from({length:FUSE_LIVES},(_,i)=><span key={i} aria-hidden="true">{i<fuse.lives[seat]?'♥':'♡'}</span>)}</span>
    </li>)}</ul>
    <section className={`fuse-stage${danger?' fuse-danger':''}`} aria-labelledby="fuse-stage-title">
      <div className="fuse-stage-content">
        <div className="fuse-turn" role="status"><strong>{live?(mine?'Đến lượt bạn':`Lượt của ${view.players[view.current].name}`):'Ván đã kết thúc'}</strong>{live&&room?.turnDeadline!==undefined&&<TurnClock deadline={room.turnDeadline} serverTime={room.serverTime}/>}</div>
        <h1 id="fuse-stage-title">Dây cháy chung</h1>
        <div className="fuse-meter" role="meter" aria-label="Dây cháy còn lại" aria-valuemin={0} aria-valuemax={FUSE_MAX} aria-valuenow={fuse.length}>
          {Array.from({length:FUSE_MAX},(_,i)=><span className={i<fuse.length?'fuse-lit':''} key={i}/>)}
        </div>
        <div className="fuse-meter-detail"><strong>{fuse.length}/{FUSE_MAX} nấc</strong>{live&&fuse.shield&&<span><Icon name="shield" size={17}/> Túi cát đã bật</span>}</div>
        <p className="fuse-event" role="status">{newest?.text}</p>
      </div>
      <FuseEvent key={room?`${room.code}:${room.round}`:'solo'} view={view} animated={animated}/>
    </section>
    {!live&&winner&&<section className="fuse-result"><div><h2>{view.winner===view.me?'Bạn là mèo trụ lại!':`${winner.name} thắng ván!`}</h2><p>Chỉ còn một mèo trên bàn.</p></div><button className="button primary" disabled={blocked} onClick={onAgain}><Icon name="refresh" size={18}/> {room&&!room.me.isHost?'Về phòng chờ':'Chơi lại'}</button></section>}
    {live&&<section className="fuse-moves" aria-label="Bốc bài">
      <div><strong>Chồng bài · {view.deckCount} lá</strong><small>{view.players[view.me].eliminated?'Bạn đang theo dõi bàn.':mine?(view.deckCount?'Dùng dụng cụ nếu cần, rồi chọn cách bốc.':'Chồng bài đã hết. Dây cháy vẫn tiếp tục.'):'Chờ đến lượt để dùng dụng cụ.'}</small></div>
      <button className="button outline fuse-draw" disabled={!view.canDraw||blocked} onClick={()=>onAction({type:'draw',player:view.me})}><Icon name={view.deckCount?'cards':'bolt'} size={20}/><span>{view.deckCount?'Bốc thường':'Châm dây'}<small>{view.deckCount?'+1 lá · ':''}cháy 1–3 nấc</small></span></button>
      <button className="button primary fuse-draw" disabled={!view.canDraw||blocked||view.deckCount<2} onClick={()=>onAction({type:'risk-draw',player:view.me})}><Icon name="bolt" size={20}/><span>Bốc liều<small>+2 lá · cháy 2–4 nấc</small></span></button>
    </section>}
    <section className="fuse-hand" aria-labelledby="fuse-hand-title"><h2 id="fuse-hand-title">Tay bài <small>{view.hand.length} lá</small></h2>
      <div className="fuse-hand-cards">{view.hand.map(card=>{
        const tool=FUSE_TOOLS.find(candidate=>candidate.kind===card.face.kind)!;
        return <button key={card.id} type="button" className={`fuse-card fuse-tool-${tool.kind}`} disabled={blocked||!view.playableIds.includes(card.id)} onClick={()=>onAction({type:'play',player:view.me,cardId:card.id})}>
          <span aria-hidden="true">{tool.symbol}</span><strong>{tool.name}</strong><small>{tool.text}</small>
        </button>;
      })}{!view.hand.length&&<p>Tay bài trống.</p>}</div>
    </section>
    <div className="fuse-table-foot"><Rules/><details className="fuse-rules"><summary>Nhật ký ván</summary><ol>{view.logs.slice(-10).reverse().map(log=><li key={log.id}>{log.text}</li>)}</ol></details></div>
  </main>;
}
