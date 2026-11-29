import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { BAG_LIMIT, CARD_BY_ID, GEMS, GUILD_RULES, GUILD_TARGET, GUILD_TITLE, ROUTES, sumGems } from '../data/gem-guild.ts';
import type { Gem, Gems, GuildCard } from '../data/gem-guild.ts';
import { applyGuildAction, bagSize, createGuild, gemName, guildSeat, miningYield, quoteGuildCard } from '../game/gem-guild.ts';
import type { GuildAction, GuildPlayer, GuildState } from '../game/gem-guild.ts';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';

function Stone({gem,amount}:{gem:Gem;amount?:number}) {
  const meta=GEMS.find(entry=>entry.id===gem)!;
  return <span className="guild-stone" style={{'--gem':meta.color} as CSSProperties} title={meta.name} role="img" aria-label={`${meta.name}${amount===undefined?'':` ${amount}`}`}><i aria-hidden="true">{meta.symbol}</i>{amount!==undefined&&<b>{amount}</b>}</span>;
}

function Price({gems}:{gems:Gems}) {
  return <span className="guild-price">{sumGems(gems)?GEMS.filter(({id})=>gems[id]>0).map(({id})=><Stone key={id} gem={id} amount={gems[id]}/>):<small>Miễn phí</small>}</span>;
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

interface Flight {key:string;gem:Gem;x:number;y:number;dx:number;dy:number;delay:number;}
function GemFlights({game,motion}:{game:GuildState;motion:boolean}) {
  const [flights,setFlights]=useState<Flight[]>([]);
  const event=game.last;
  useLayoutEffect(()=>{
    if(!event||!motion){setFlights([]);return;}
    const result:Flight[]=[];
    const point=(node:HTMLElement)=>{
      const box=node.getBoundingClientRect();
      return {x:Math.max(8,Math.min(innerWidth-8,box.left+box.width/2)),y:Math.max(8,Math.min(innerHeight-8,box.top+box.height/2))};
    };
    for(const {id} of GEMS){
      const bank=document.querySelector<HTMLElement>(`[data-guild-stock="${id}"]`);
      const player=document.querySelector<HTMLElement>(`[data-guild-player="${event.actor}:${id}"]`);
      if(!bank||!player)continue;
      for(const direction of ['inflow','outflow'] as const){
        const [from,to]=direction==='inflow'?[point(bank),point(player)]:[point(player),point(bank)];
        for(let i=0;i<event[direction][id];i++)result.push({key:`${game.turn}-${direction}-${id}-${i}`,gem:id,x:from.x,y:from.y,dx:to.x-from.x,dy:to.y-from.y,delay:result.length*24});
      }
    }
    if(!result.length)return;
    setFlights(previous=>[...previous,...result]);
    const timer=setTimeout(()=>setFlights(previous=>previous.filter(flight=>!flight.key.startsWith(`${game.turn}-`))),720);
    return()=>{clearTimeout(timer);setFlights(previous=>previous.filter(flight=>!flight.key.startsWith(`${game.turn}-`)));};
  },[event,game.turn,motion]);
  return <div className="guild-flights" aria-hidden="true">{flights.map(flight=><span key={flight.key} className="guild-flight" style={{left:flight.x,top:flight.y,'--dx':`${flight.dx}px`,'--dy':`${flight.dy}px`,'--delay':`${flight.delay}ms`} as CSSProperties}><Stone gem={flight.gem}/></span>)}</div>;
}

function CardTile({card,player,selected,onSelect}:{card:GuildCard;player:GuildPlayer;selected:boolean;onSelect:()=>void}) {
  const {payment,affordable}=quoteGuildCard(player,card);
  return <button type="button" className={`guild-card guild-color-${card.gem}`} data-guild-card={card.id} data-affordable={affordable} aria-pressed={selected} onClick={onSelect}>
    <span className="guild-art"><img src={`/guild/${card.gem}.jpg`} width={480} height={480} alt=""/><strong>✦ {card.points}</strong>{affordable&&<small className="guild-buyable">✓ Đủ đá</small>}</span>
    <span className="guild-card-text"><b>{card.name}</b><span className="guild-card-bonus"><Stone gem={card.gem}/> −{card.rebate}</span></span>
    <Price gems={payment}/>
  </button>;
}

export function GemGuild({brand,onSettings,motion}:{brand:ReactNode;onSettings:()=>void;motion:boolean}) {
  const [names,setNames]=useState(['Hội Hổ Phách','Hội Lam Ngọc']);
  const [game,setGame]=useState<GuildState|null>(null);
  const current=useRef<GuildState|null>(null);
  const actionTime=useRef(-Infinity);
  const [selected,setSelected]=useState<{id:string;turn:number}|null>(null);
  const [tradeFrom,setTradeFrom]=useState<Gem>('ruby');
  const [tradeTo,setTradeTo]=useState<Gem>('jade');
  const [error,setError]=useState('');
  const orderRef=useRef<HTMLDivElement>(null);
  const actor=game?guildSeat(game):0;
  const player=game?.players[actor];
  const finished=!!game?.winners.length;
  const card=selected&&selected.turn===game?.turn?CARD_BY_ID.get(selected.id):undefined;
  const quote=card&&player?quoteGuildCard(player,card):null;

  function start() {
    const state=createGuild(names,crypto.randomUUID());
    current.current=state;actionTime.current=-Infinity;setGame(state);setSelected(null);setError('');window.scrollTo(0,0);
  }
  function move(action:GuildAction) {
    const authority=current.current;
    if(!game||!authority||authority.turn!==game.turn||performance.now()-actionTime.current<220)return;
    const result=applyGuildAction(authority,action,game.turn);
    if(result.error){setError(result.error);return;}
    current.current=result.state;actionTime.current=performance.now();setGame(result.state);setError('');
  }
  function pick(id:string) {
    if(!game||finished)return;
    setSelected({id,turn:game.turn});setError('');
    if(matchMedia('(max-width: 720px)').matches)requestAnimationFrame(()=>orderRef.current?.scrollIntoView({block:'nearest'}));
  }

  return <div className="guild-shell" data-motion={motion}>
    <header className="guild-bar">{brand}<div><a href="?view=library">Thư viện</a><button className="icon-button" onClick={onSettings} aria-label="Cài đặt"><Icon name="settings" size={20}/></button></div></header>
    {!game||!player?<main>
      <section className="guild-hero" aria-labelledby="guild-title"><img src="/guild/cover.jpg" alt="" width={1200} height={800} fetchPriority="high"/><div>
        <p className="guild-eyebrow">2–4 người · Cùng thiết bị</p><h1 id="guild-title">Thương Hội<br/><span>Đá Quý</span></h1><p>Khai thác đá theo tuyến, giữ chỗ ở chợ và chế tác trang sức để phát triển thương hội.</p>
      </div></section>
      <div className="guild-lobby">
        <form className="guild-setup" onSubmit={event=>{event.preventDefault();start();}}><h2>Mở bàn</h2>
          <label>Số hội<select value={names.length} onChange={event=>setNames(Array.from({length:Number(event.target.value)},(_,i)=>names[i]??`Hội ${i+1}`))}>{[2,3,4].map(count=><option key={count}>{count}</option>)}</select></label>
          <div className="guild-names">{names.map((name,i)=><label key={i}>Hội {i+1}<input autoComplete="off" maxLength={24} value={name} onChange={event=>setNames(names.map((value,seat)=>seat===i?event.target.value:value))}/></label>)}</div>
          <button className="button primary" type="submit"><Icon name="play" size={18}/> Bắt đầu ván</button>
        </form>
        <div className="guild-guide"><h2>Từ mỏ đá đến chợ</h2><div>{GEMS.map(gem=><figure key={gem.id}><img src={`/guild/${gem.id}.jpg`} alt="" width={480} height={480}/><figcaption><Stone gem={gem.id}/> {gem.name}</figcaption></figure>)}</div><Rules/></div>
      </div>
    </main>:<main className="guild-table" aria-label={GUILD_TITLE}>
      <div className="guild-heading"><div><h1>{GUILD_TITLE}</h1><p role="status" key={game.turn} className="guild-turn">{finished?'Ván kết thúc':`Lượt ${game.turn+1} · ${player.name}`}{!finished&&game.finishAt!==null?' · Vòng cuối':''}</p></div><span>Đích {GUILD_TARGET} điểm</span></div>
      {finished&&<section className="guild-result" aria-live="polite">
        {motion&&<CinematicBurst amount={30} tint="#f4cd76"/>}
        <div><Icon name="cup" size={36}/><h2>{game.winners.map(seat=>game.players[seat].name).join(' và ')} {game.winners.length>1?'đồng hạng nhất':'thắng ván'}</h2><p>{game.players[game.winners[0]].points} điểm</p></div>
        <button className="button primary" onClick={start}><Icon name="refresh" size={18}/> Ván mới</button><button className="button outline" onClick={()=>{current.current=null;setGame(null);setError('');}}>Về sảnh</button>
      </section>}
      <ul className="guild-players" aria-label="Thương hội">{game.players.map((seat,index)=><li key={index} className={`guild-player${index===actor&&!finished?' guild-active':''}`}>
        <div><strong>{seat.name}</strong><Score points={seat.points} motion={motion}/></div>
        <div className="guild-wallet" aria-label="Túi đá">{GEMS.map(({id})=><span key={id} data-guild-player={`${index}:${id}`}><Stone gem={id} amount={seat.gems[id]}/></span>)}</div>
        <div className="guild-discounts">Giảm {GEMS.map(({id})=><Stone key={id} gem={id} amount={seat.discount[id]}/>)}<small>{seat.cards.length} thẻ</small></div>
      </li>)}</ul>

      <section className="guild-stock" aria-label="Kho đá"><div><h2>Kho đá</h2><div className="guild-bank">{GEMS.map(({id})=><span key={id} data-guild-stock={id}><Stone gem={id} amount={game.stock[id]}/></span>)}</div></div>
        <div className="guild-routes">{ROUTES.map((route,index)=>{const yieldGems=miningYield(game,index);return <button className="button outline" key={index} disabled={finished||!sumGems(yieldGems)} onClick={()=>move({type:'mine',route:index})} aria-label={`Khai thác ${route.map(gemName).join(' và ')}`}><span>Khai thác</span>{route.map(gem=><Stone key={gem} gem={gem} amount={yieldGems[gem]}/>)}</button>;})}</div>
        <div className="guild-bag">Túi {bagSize(player)}/{BAG_LIMIT}{player.held&&' · Có cọc'}</div>
      </section>
      <div className="guild-board">
        <section aria-labelledby="guild-market-title" className="guild-market"><h2 id="guild-market-title">Chợ trang sức</h2>
          {game.market.map((row,tier)=><div key={tier} className="guild-row"><h3>{tier===0?'Gian thủ công':'Gian kiệt tác'} <small>{game.decks[tier].length} thẻ úp</small></h3><div>{row.map(id=><CardTile key={id} card={CARD_BY_ID.get(id)!} player={player} selected={card?.id===id} onSelect={()=>pick(id)}/>)}</div>{!row.length&&<p>Đã hết thẻ.</p>}</div>)}
        </section>
        <aside className="guild-side" aria-label="Hành động và chỗ giữ">
          <section className="guild-hold"><h2>Chỗ giữ · {player.name}</h2>{player.held?<button className="button outline" onClick={()=>pick(player.held!.id)} disabled={finished}><Stone gem={player.held.deposit}/> {CARD_BY_ID.get(player.held.id)!.name}</button>:<p>Trống</p>}</section>
          <div className="guild-order" ref={orderRef}>{card&&quote?<>
            <h2>{card.name}</h2><div className="guild-order-price"><span>Giá gốc <Price gems={card.cost}/></span><span>Cần trả <Price gems={quote.payment}/></span></div>
            {quote.credit&&<p>Cọc dùng để trả <Stone gem={quote.credit}/></p>}
            <button className="button primary" disabled={finished||!quote.affordable} onClick={()=>move({type:'craft',id:card.id})}>Mua thẻ · ✦ {card.points}</button>
            {!player.held&&<div className="guild-deposits"><small>Giữ thẻ bằng một viên</small><div>{GEMS.map(({id})=><button className="button outline" key={id} disabled={finished||!player.gems[id]} aria-label={`Đặt cọc ${gemName(id)}`} onClick={()=>move({type:'reserve',id:card.id,deposit:id})}><Stone gem={id}/></button>)}</div></div>}
          </>:<p>Chọn thẻ ở chợ để mua hoặc giữ chỗ.</p>}</div>
          {!finished&&<details className="guild-rules guild-trade"><summary>Đổi đá hoặc qua lượt</summary><div><label>Trả<select value={tradeFrom} onChange={event=>setTradeFrom(event.target.value as Gem)}>{GEMS.map(gem=><option key={gem.id} value={gem.id}>{gem.name}</option>)}</select></label><label>Lấy<select value={tradeTo} onChange={event=>setTradeTo(event.target.value as Gem)}>{GEMS.map(gem=><option key={gem.id} value={gem.id}>{gem.name}</option>)}</select></label></div><button className="button outline" disabled={tradeFrom===tradeTo||!player.gems[tradeFrom]||!game.stock[tradeTo]} onClick={()=>move({type:'trade',give:tradeFrom,take:tradeTo})}>Đổi một viên</button><button className="text-button" onClick={()=>move({type:'pass'})}>Qua lượt</button></details>}
          {error&&<p role="alert" className="guild-error">{error}</p>}
          {game.last&&<p role="status" className="guild-last" key={game.turn}>{game.last.text}</p>}
          {player.cards.length>0&&<details className="guild-rules"><summary>Bộ sưu tập · {player.cards.length} thẻ</summary><ul className="guild-collection">{player.cards.map(id=>{const owned=CARD_BY_ID.get(id)!;return <li key={id}><Stone gem={owned.gem}/> {owned.name} <small>✦ {owned.points}</small></li>;})}</ul></details>}
          <Rules/>
        </aside>
      </div>
      <GemFlights game={game} motion={motion}/>
    </main>}
  </div>;
}
