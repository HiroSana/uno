import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { BAG_LIMIT, CARD_BY_ID, ENERGY, GEMS, GUILD_RULES, GUILD_TARGET, GUILD_TIERS, GUILD_TITLE, STONES, sumGems } from '../data/gem-guild.ts';
import type { Gem, Gems, GuildCard, StoneId } from '../data/gem-guild.ts';
import { applyGuildAction, bagSize, createGuild, gemName, guildSeat, miningIssue, quoteGuildCard } from '../game/gem-guild.ts';
import type { GuildAction, GuildPlayer, GuildState } from '../game/gem-guild.ts';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';
import { TurnClock } from './TableFeedback.tsx';
import type { RoomSnapshot } from '../server/types.ts';

type GuildBoard=Omit<GuildState,'decks'>;
const MINING_OPTIONS=[
  {id:'trio',label:'3 khác màu'},
  {id:'pair',label:'2 cùng màu'},
  {id:'energy',label:'1 Năng Lượng'},
] as const;
type MiningMode=typeof MINING_OPTIONS[number]['id'];

const stoneArt=(gem:StoneId)=>`/guild/stones/${gem}.png`;
const cardArt=(card:GuildCard)=>`/guild/${card.tier===2?'masterpieces/':''}${card.gem}.jpg`;

function Stone({gem,amount,impact}:{gem:StoneId;amount?:number;impact?:'gain'|'spend'}) {
  const meta=STONES.find(entry=>entry.id===gem)!;
  return <span className="guild-stone" data-stone={gem} data-impact={impact} style={{'--gem':meta.color} as CSSProperties} title={meta.name} role="img" aria-label={`${meta.name}${amount===undefined?'':` ${amount}`}`}><img aria-hidden="true" src={stoneArt(gem)} alt="" width={144} height={144} draggable={false}/>{amount!==undefined&&<b>{amount}</b>}</span>;
}

function StockStone({game,gem,seat}:{game:GuildBoard;gem:StoneId;seat?:number}) {
  const event=game.last;
  const bank=seat===undefined;
  const relevant=event&&(bank||event.actor===seat);
  const gain=relevant&&event[bank?'outflow':'inflow'][gem]>0;
  const spend=relevant&&event[bank?'inflow':'outflow'][gem]>0;
  return <Stone key={gain||spend?game.turn:gem} gem={gem} amount={bank?game.stock[gem]:game.players[seat].gems[gem]} impact={gain?'gain':spend?'spend':undefined}/>;
}

function Price({gems,energy=0}:{gems:Gems;energy?:number}) {
  return <span className="guild-price">{sumGems(gems)+energy>0?<>
    {GEMS.filter(({id})=>gems[id]>0).map(({id})=><Stone key={id} gem={id} amount={gems[id]}/>)}
    {energy>0&&<Stone gem="energy" amount={energy}/>}
  </>:<small>Miễn phí</small>}</span>;
}

function Rules() {
  return <details className="guild-rules"><summary>Cách chơi</summary><ol>{GUILD_RULES.map(rule=><li key={rule}>{rule}</li>)}</ol></details>;
}

function Score({points,motion}:{points:number;motion:boolean}) {
  const shown=useRef(points);
  const [display,setDisplay]=useState(points);
  useEffect(()=>{
    const from=shown.current;
    if(!motion||from===points){shown.current=points;setDisplay(points);return;}
    let frame=0;
    const start=performance.now();
    const tick=(time:number)=>{
      const progress=Math.min(1,(time-start)/360);
      shown.current=Math.round(from+(points-from)*progress);
      setDisplay(shown.current);
      if(progress<1)frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[points,motion]);
  return <span className="guild-score" aria-label={`${points} điểm`}><span key={points}>{motion?display:points}</span><small> điểm</small></span>;
}

interface Point {x:number;y:number;}
interface Travel extends Point {dx:number;dy:number;}
interface Flight extends Travel {key:string;gem:StoneId;delay:number;}
interface CardTransfer extends Travel {key:number;card:GuildCard;kind:'reserve'|'craft';}

function screenPoint(node:HTMLElement):Point {
  const box=node.getBoundingClientRect();
  return {x:Math.max(20,Math.min(innerWidth-20,box.left+box.width/2)),y:Math.max(20,Math.min(innerHeight-20,box.top+box.height/2))};
}

function isOnScreen(node:HTMLElement|null):node is HTMLElement {
  if(!node)return false;
  const box=node.getBoundingClientRect();
  return box.bottom>0&&box.top<innerHeight&&box.right>0&&box.left<innerWidth;
}

const travel=(from:Point,to:Point):Travel=>({...from,dx:to.x-from.x,dy:to.y-from.y});
const travelStyle=({x,y,dx,dy}:Travel)=>({left:x,top:y,'--dx':`${dx}px`,'--dy':`${dy}px`} as CSSProperties);

function GemFlights({game,motion}:{game:GuildBoard;motion:boolean}) {
  const [flights,setFlights]=useState<Flight[]>([]);
  const event=game.last;
  useLayoutEffect(()=>{
    if(!event||!motion){setFlights([]);return;}
    const result:Flight[]=[];
    for(const {id} of STONES){
      const bank=document.querySelector<HTMLElement>(`[data-guild-stock="${id}"]`);
      const player=document.querySelector<HTMLElement>(`[data-guild-player="${event.actor}:${id}"]`);
      if(!bank||!player)continue;
      for(const direction of ['inflow','outflow'] as const){
        const [from,to]=direction==='inflow'?[screenPoint(bank),screenPoint(player)]:[screenPoint(player),screenPoint(bank)];
        for(let i=0;i<event[direction][id];i++)result.push({...travel(from,to),key:`${game.turn}-${direction}-${id}-${i}`,gem:id,delay:result.length*27});
      }
    }
    if(!result.length)return;
    setFlights(previous=>[...previous,...result]);
    const timer=setTimeout(()=>setFlights(previous=>previous.filter(flight=>!flight.key.startsWith(`${game.turn}-`))),720);
    return()=>{clearTimeout(timer);setFlights(previous=>previous.filter(flight=>!flight.key.startsWith(`${game.turn}-`)));};
  },[event,game.turn,motion]);
  return <div className="guild-flights" aria-hidden="true">{flights.map(flight=><span key={flight.key} className="guild-flight" style={{...travelStyle(flight),'--delay':`${flight.delay}ms`} as CSSProperties}><Stone gem={flight.gem}/></span>)}</div>;
}

function CardMotion({transfer}:{transfer:CardTransfer}) {
  const {card,kind}=transfer;
  return <div className="guild-flights guild-card-motion" aria-hidden="true" data-transfer={kind}>
    <span className="guild-card-flight" style={travelStyle(transfer)}><img src={cardArt(card)} alt="" width={480} height={480}/></span>
    <span className="guild-card-impact" style={{left:transfer.x+transfer.dx,top:transfer.y+transfer.dy}}>{kind==='reserve'?<Icon name="shield" size={18}/>:card.points?`+${card.points} ✦`:<Stone gem={card.gem}/>}</span>
  </div>;
}

function CabinetCard({card}:{card:GuildCard}) {
  return <span className="guild-cabinet-card" title={card.name}>
    <img src={cardArt(card)} alt="" width={480} height={480} loading="lazy"/>
    <span className="guild-cabinet-tags"><span aria-label={`${card.points} điểm`}>✦ {card.points}</span><span><Stone gem={card.gem}/> −{card.rebate}</span></span>
    <span className="guild-cabinet-name">{card.name}</span>
  </span>;
}

function CardTile({card,player,selected,onSelect}:{card:GuildCard;player:GuildPlayer;selected:boolean;onSelect:()=>void}) {
  const {affordable}=quoteGuildCard(player,card);
  return <button type="button" className="guild-card" data-guild-card={card.id} data-affordable={affordable} aria-pressed={selected} onClick={onSelect}>
    <span className="guild-art"><img src={cardArt(card)} width={480} height={480} alt=""/><strong>✦ {card.points}</strong><span className="guild-card-bonus"><Stone gem={card.gem}/> −{card.rebate}</span><b>{card.name}</b></span>
    <Price gems={card.cost}/>
    {affordable&&<small className="guild-buyable" aria-label="Đủ đá">✓</small>}
  </button>;
}

export function GemGuild({brand,onSettings,motion,onOnline,room,connected,busy,onLeave,onRemoteMove,onRematch}:{
  brand:ReactNode;onSettings:()=>void;motion:boolean;onOnline:()=>void;room?:RoomSnapshot;
  connected:boolean;busy:boolean;onLeave:()=>void;onRemoteMove:(action:GuildAction)=>void;onRematch:()=>void;
}) {
  const [names,setNames]=useState(['Hội Hổ Phách','Hội Lam Ngọc']);
  const [localGame,setGame]=useState<GuildState|null>(null);
  const game=room?.guild??localGame;
  const deckCounts=room?.guild?.deckCounts??localGame?.decks.map(deck=>deck.length)??[];
  const current=useRef<GuildState|null>(null);
  const actionTime=useRef(-Infinity);
  const [selected,setSelected]=useState<{id:string;turn:number}|null>(null);
  const [stones,setStones]=useState<{turn:number;mode:MiningMode;gems:Gem[]}|null>(null);
  const [collectionSeat,setCollectionSeat]=useState<number|null>(null);
  const [transfer,setTransfer]=useState<CardTransfer|null>(null);
  const [tradeFrom,setTradeFrom]=useState<Gem>('ruby');
  const [tradeTo,setTradeTo]=useState<Gem>('jade');
  const [error,setError]=useState('');
  const orderRef=useRef<HTMLDivElement>(null);
  const collectionRef=useRef<HTMLElement>(null);
  const seenRevision=useRef(room?.guild?.revision);
  const actor=game?guildSeat(game):0;
  const seat=room?.me.seat??actor;
  const player=game?.players[seat];
  const displayedSeat=collectionSeat??seat;
  const collection=game?.players[displayedSeat];
  const mining=stones?.turn===game?.turn&&stones?stones:{mode:'trio' as const,gems:[]};
  const pickedStones:StoneId[]=mining.mode==='energy'?['energy']:mining.gems;
  const space=player?BAG_LIMIT-bagSize(player):0;
  const quantity=mining.mode==='trio'?3:mining.mode==='pair'?2:1;
  const canMine=!!game&&!!player&&!miningIssue(game.stock,player,pickedStones);
  const finished=!!game?.winners.length;
  const canMove=!finished&&(!room||connected&&!busy&&actor===seat);
  const card=selected&&selected.turn===game?.turn?CARD_BY_ID.get(selected.id):undefined;
  const quote=card&&player?quoteGuildCard(player,card):null;

  useEffect(()=>{
    if(!transfer)return;
    const timer=setTimeout(()=>setTransfer(null),970);
    return()=>clearTimeout(timer);
  },[transfer]);

  useLayoutEffect(()=>{
    const snapshot=room?.guild;
    if(!room||!snapshot||seenRevision.current===snapshot.revision)return;
    seenRevision.current=snapshot.revision;
    const event=snapshot.last;
    if(!event?.cardId||(event.type!=='reserve'&&event.type!=='craft'))return;
    const moved=CARD_BY_ID.get(event.cardId);
    if(!moved)return;
    if(event.type==='craft'&&event.actor===room.me.seat)setCollectionSeat(event.actor);
    if(!motion)return;
    const destination=document.querySelector<HTMLElement>(`[data-guild-rewards="${event.actor}"]`);
    const boardRow=document.querySelector<HTMLElement>(`[data-guild-tier="${moved.tier}"]`);
    const origin=isOnScreen(boardRow)?boardRow:orderRef.current;
    if(origin&&destination)setTransfer({...travel(screenPoint(origin),screenPoint(destination)),key:snapshot.revision,card:moved,kind:event.type});
  },[room,motion]);

  function start() {
    const state=createGuild(names,crypto.randomUUID());
    current.current=state;actionTime.current=-Infinity;setGame(state);setSelected(null);setStones(null);setCollectionSeat(null);setTransfer(null);setError('');window.scrollTo(0,0);
  }
  function move(action:GuildAction) {
    if(!canMove)return;
    if(room){onRemoteMove(action);return;}
    const authority=current.current;
    if(!game||!authority||authority.turn!==game.turn||performance.now()-actionTime.current<220)return;
    const result=applyGuildAction(authority,action,game.turn);
    if(result.error){setError(result.error);return;}
    if(action.type==='reserve'||action.type==='craft'){
      const moved=CARD_BY_ID.get(action.id)!;
      const destination=document.querySelector<HTMLElement>(`[data-guild-rewards="${actor}"]`);
      const source=document.querySelector<HTMLElement>(`[data-guild-card="${action.id}"],[data-held-card="${action.id}"]`);
      const origin=isOnScreen(source)?source:orderRef.current;
      if(motion&&origin&&destination)setTransfer({...travel(screenPoint(origin),screenPoint(destination)),key:result.state.turn,card:moved,kind:action.type});
      if(action.type==='craft')setCollectionSeat(actor);
    }
    current.current=result.state;actionTime.current=performance.now();setGame(result.state);setError('');
  }
  function showCollection(seat:number) {
    setCollectionSeat(seat);
    requestAnimationFrame(()=>collectionRef.current?.scrollIntoView({block:'nearest'}));
  }
  function pick(id:string) {
    if(!game||finished)return;
    setSelected({id,turn:game.turn});setError('');
    if(matchMedia('(max-width: 720px)').matches)requestAnimationFrame(()=>orderRef.current?.scrollIntoView({block:'nearest'}));
  }
  function chooseMining(mode:MiningMode) {
    if(!game||!canMove||mining.mode===mode)return;
    setStones({turn:game.turn,mode,gems:[]});
  }
  function toggleGem(gem:Gem) {
    if(!game||!canMove)return;
    setStones(previous=>{
      const active=previous?.turn===game.turn?previous:{mode:'trio' as const,gems:[]};
      if(active.mode==='energy')return previous;
      const picked:Gem[]=active.gems;
      const gems=picked.includes(gem)?picked.filter(color=>color!==gem):active.mode==='pair'?[gem,gem]:[...picked,gem];
      return active.mode==='pair'||gems.length<=3?{turn:game.turn,mode:active.mode,gems}:previous;
    });
  }

  return <div className="guild-shell" data-motion={motion}>
    <header className="guild-bar">{brand}<div><a href="?view=library">Thư viện</a><button className="icon-button" onClick={onSettings} aria-label="Cài đặt"><Icon name="settings" size={20}/></button></div></header>
    {!game||!player?<main>
      <section className="guild-hero" aria-labelledby="guild-title"><img src="/guild/cover.jpg" alt="" width={1200} height={800} fetchPriority="high"/><div>
        <p className="guild-eyebrow">2–4 người · Cùng thiết bị</p><h1 id="guild-title">Thương Hội<br/><span>Đá Quý</span></h1>
      </div></section>
      <div className="guild-lobby">
        <form className="guild-setup" onSubmit={event=>{event.preventDefault();start();}}><h2>Mở bàn</h2>
          <label>Số hội<select value={names.length} onChange={event=>setNames(Array.from({length:Number(event.target.value)},(_,i)=>names[i]??`Hội ${i+1}`))}>{[2,3,4].map(count=><option key={count}>{count}</option>)}</select></label>
          <div className="guild-names">{names.map((name,i)=><label key={i}>Hội {i+1}<input autoComplete="off" maxLength={24} value={name} onChange={event=>setNames(names.map((value,seat)=>seat===i?event.target.value:value))}/></label>)}</div>
          <button className="button primary" type="submit"><Icon name="play" size={18}/> Bắt đầu ván</button>
          <button className="button outline guild-online" type="button" onClick={onOnline}><Icon name="people" size={18}/> Chơi online</button>
        </form>
        <div className="guild-guide"><h2>Kho đá</h2><div>{STONES.map(gem=><figure key={gem.id}><span className="guild-pedestal"><Stone gem={gem.id}/></span><figcaption>{gem.id==='energy'?'Năng lượng':gem.name}</figcaption></figure>)}</div><Rules/></div>
      </div>
    </main>:<main className="guild-table" aria-label={GUILD_TITLE}>
      <div className="guild-heading"><div><h1>{GUILD_TITLE}</h1><div className="guild-turnline"><p role="status" key={game.turn} className="guild-turn">{finished?'Ván kết thúc':`Lượt ${game.turn+1} · ${game.players[actor].name}`}{!finished&&game.finishAt!==null?' · Vòng cuối':''}</p>{room&&!finished&&room.turnDeadline!==undefined&&<TurnClock deadline={room.turnDeadline} serverTime={room.serverTime}/>}</div></div><span>Đích {GUILD_TARGET} điểm</span></div>
      {room&&<div className="guild-presence"><span>Phòng {room.code} · {connected?(busy?'Đang gửi…':actor===seat&&!finished?'Đến lượt bạn':'Đã kết nối'):'Đang nối lại…'}</span><button className="text-button" onClick={onLeave}>Về sân chơi</button></div>}
      {finished&&<section className="guild-result" aria-live="polite">
        {motion&&<CinematicBurst amount={30} tint="#f4cd76"/>}
        <div><Icon name="cup" size={36}/><h2>{game.winners.map(seat=>game.players[seat].name).join(' và ')} {game.winners.length>1?'đồng hạng nhất':'thắng ván'}</h2><p>{game.players[game.winners[0]].points} điểm</p></div>
        <button className="button primary" disabled={!!room&&(!connected||busy)} onClick={room?onRematch:start}><Icon name="refresh" size={18}/> {room&&!room.me.isHost?'Về phòng chờ':'Ván mới'}</button>{!room&&<button className="button outline" onClick={()=>{current.current=null;setGame(null);setError('');}}>Về sảnh</button>}
      </section>}
      <ul className="guild-players" aria-label="Thương hội">{game.players.map((seat,index)=><li key={index} className={`guild-player${index===actor&&!finished?' guild-active':''}`}>
        <div className="guild-player-heading"><strong>{seat.name}{room?.me.seat===index?' · Bạn':''}{seat.forfeited?' · Đã rời':room?.members.find(member=>member.seat===index)?.connected===false?' · Mất kết nối':''}</strong><Score points={seat.points} motion={motion}/></div>
        <div className="guild-wallet" aria-label="Túi đá">{STONES.map(({id})=><span key={id} data-guild-player={`${index}:${id}`}><StockStone game={game} gem={id} seat={index}/></span>)}</div>
        <div className="guild-discounts"><span className="guild-rebates" aria-label="Giảm giá">{GEMS.map(({id})=><Stone key={id} gem={id} amount={seat.discount[id]}/>)}</span><button type="button" className="guild-cabinet-link" data-guild-rewards={index} aria-label={`Bộ sưu tập ${seat.name} · ${seat.cards.length} thẻ`} aria-controls="guild-collection" aria-pressed={displayedSeat===index} onClick={()=>showCollection(index)}><Icon name="cards" size={16}/>{seat.cards.length}{seat.held&&<span className="guild-hold-dot" title="Đã giữ một thẻ"/>}</button></div>
      </li>)}</ul>

      <section className="guild-stock" aria-label="Kho đá"><div className="guild-stock-bin"><h2>Kho đá</h2><div className="guild-bank">{GEMS.map(({id,name})=>{
        const chosen=pickedStones.includes(id);
        return <button type="button" key={id} data-guild-stock={id} aria-pressed={chosen} aria-label={`${name} · kho còn ${game.stock[id]} viên`} disabled={!canMove||mining.mode==='energy'||space<quantity||game.stock[id]<(mining.mode==='pair'?2:1)||(!chosen&&mining.mode==='trio'&&pickedStones.length>=3)} onClick={()=>toggleGem(id)}><StockStone game={game} gem={id}/>{chosen&&mining.mode==='pair'&&<sup aria-hidden="true">×2</sup>}</button>;
      })}<button type="button" className="guild-bank-energy" data-guild-stock="energy" aria-pressed={mining.mode==='energy'} aria-label={`${ENERGY.name} · kho còn ${game.stock.energy} viên`} disabled={!canMove||!game.stock.energy||space<1} onClick={()=>chooseMining('energy')}><StockStone game={game} gem="energy"/></button></div></div>
        <div className="guild-bag" aria-label={`Túi ${bagSize(player)} trên ${BAG_LIMIT}${player.held?', có cọc':''}`}><Icon name="gem" size={17}/> {bagSize(player)}/{BAG_LIMIT}{player.held&&<span className="guild-hold-dot"/>}</div>
        <div className="guild-mining" role="group" aria-label="Cách lấy đá">{MINING_OPTIONS.map(({id,label})=><button key={id} className="button outline" type="button" data-mining-mode={id} aria-pressed={mining.mode===id} disabled={!canMove} onClick={()=>chooseMining(id)}>{label}</button>)}</div>
        <div className="guild-take"><small>{!canMove&&room?'Chờ lượt':space<quantity?'Túi chưa đủ chỗ':mining.mode==='energy'&&!game.stock.energy?'Hết Đá Năng Lượng':mining.mode==='trio'?`${pickedStones.length}/3 màu`:mining.mode==='pair'&&!pickedStones.length?'Chọn một màu':''}</small><button className="button primary" type="button" disabled={!canMove||!canMine} onClick={()=>move({type:'mine',gems:pickedStones})}>Lấy {quantity} đá</button></div>
      </section>
      <div className="guild-board">
        <section aria-labelledby="guild-market-title" className="guild-market"><h2 id="guild-market-title">Chợ trang sức</h2>
          {GUILD_TIERS.map(({id:tier,name,focus})=><div key={tier} className="guild-row" data-guild-tier={tier}><h3 title={focus}>{name}<small className="guild-deck-count" aria-label={`${deckCounts[tier]} thẻ úp`}><Icon name="cards" size={15}/>{deckCounts[tier]}</small></h3><div>{game.market[tier].map(id=><CardTile key={id} card={CARD_BY_ID.get(id)!} player={player} selected={card?.id===id} onSelect={()=>pick(id)}/>)}</div>{!game.market[tier].length&&<p>Hết thẻ</p>}</div>)}
        </section>
        <aside className="guild-side" aria-label="Hành động và chỗ giữ">
          <section className="guild-hold"><h2>Chỗ giữ</h2>{player.held?<button className="guild-held-card" data-held-card={player.held.id} aria-label={`Mở ${CARD_BY_ID.get(player.held.id)!.name} đã giữ`} onClick={()=>pick(player.held!.id)} disabled={finished}><CabinetCard card={CARD_BY_ID.get(player.held.id)!}/><span className="guild-held-deposit" title="Đá đặt cọc"><Stone gem={player.held.deposit}/></span></button>:<p className="guild-empty"><Icon name="shield" size={20}/> Trống</p>}</section>
          <div className="guild-order" ref={orderRef}>{card&&quote?<>
            <div className="guild-order-title"><img src={cardArt(card)} alt="" width={480} height={480}/><h2>{card.name}</h2></div><div className="guild-order-price"><span>Giá gốc <Price gems={card.cost}/></span><span>Cần trả <Price gems={quote.affordable?quote.charged:quote.payment} energy={quote.affordable?quote.energyCost:0}/></span></div>
            {quote.credit&&<p>Cọc <Stone gem={quote.credit}/></p>}
            <button className="button primary" disabled={!canMove||!quote.affordable} onClick={()=>move({type:'craft',id:card.id})}>Mua thẻ · ✦ {card.points}</button>
            {!player.held&&<div className="guild-deposits"><small>Đặt cọc</small><div>{GEMS.map(({id})=><button className="button outline" key={id} disabled={!canMove||!player.gems[id]} aria-label={`Đặt cọc ${gemName(id)}`} onClick={()=>move({type:'reserve',id:card.id,deposit:id})}><Stone gem={id}/></button>)}</div></div>}
          </>:<p className="guild-empty"><Icon name="cards" size={17}/> Chọn thẻ</p>}</div>
          {!finished&&<details className="guild-rules guild-trade"><summary>Đổi đá hoặc qua lượt</summary><div><label>Trả<select value={tradeFrom} onChange={event=>setTradeFrom(event.target.value as Gem)}>{GEMS.map(gem=><option key={gem.id} value={gem.id}>{gem.name}</option>)}</select></label><label>Lấy<select value={tradeTo} onChange={event=>setTradeTo(event.target.value as Gem)}>{GEMS.map(gem=><option key={gem.id} value={gem.id}>{gem.name}</option>)}</select></label></div><button className="button outline" disabled={!canMove||tradeFrom===tradeTo||!player.gems[tradeFrom]||!game.stock[tradeTo]} onClick={()=>move({type:'trade',give:tradeFrom,take:tradeTo})}>Đổi một viên</button><button className="text-button" disabled={!canMove} onClick={()=>move({type:'pass'})}>Qua lượt</button></details>}
          {error&&<p role="alert" className="guild-error">{error}</p>}
          {game.last&&<p role="status" className="guild-sr">{game.last.text}</p>}
          {collection&&<section className="guild-cabinet" id="guild-collection" ref={collectionRef} aria-labelledby="guild-collection-title">
            <h2 id="guild-collection-title">Bộ sưu tập <small>{collection.name}</small></h2>
            {collection.cards.length?<div className="guild-collection">{collection.cards.slice().reverse().map((id,index)=><div key={id} data-collection-card={id} data-new={index===0&&game.last?.type==='craft'&&game.last.actor===displayedSeat}><CabinetCard card={CARD_BY_ID.get(id)!}/></div>)}</div>:<p className="guild-empty"><Icon name="cards" size={23}/> Chưa có thẻ</p>}
          </section>}
          <Rules/>
        </aside>
      </div>
      <GemFlights game={game} motion={motion}/>
      {motion&&transfer&&<CardMotion key={transfer.key} transfer={transfer}/>}
    </main>}
  </div>;
}
