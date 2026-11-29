import { BAG_LIMIT, CARD_BY_ID, ENERGY_SUPPLY, GEM_IDS, GEMS, GUILD_CARDS, GUILD_TARGET, GUILD_TIERS, MINE_LIMIT, REBATE_LIMIT, STONES, emptyGems, emptyWallet, sumGems } from '../data/gem-guild.ts';
import type { Gem, Gems, GuildCard, Wallet } from '../data/gem-guild.ts';
import { hashSeed, shuffle } from './core.ts';

export interface GuildPlayer {name:string;gems:Wallet;discount:Gems;cards:string[];held:{id:string;deposit:Gem}|null;points:number;forfeited?:true;}
export type GuildAction={type:'mine';gems:Gem[]}|{type:'charge';give:readonly [Gem,Gem]}|{type:'reserve';id:string;deposit:Gem}|{type:'craft';id:string}|{type:'trade';give:Gem;take:Gem}|{type:'pass'};
export interface GuildState {
  turn:number;players:GuildPlayer[];stock:Wallet;market:string[][];decks:string[][];
  finishAt:number|null;passes:number;winners:number[];
  last:{actor:number;type:GuildAction['type'];inflow:Wallet;outflow:Wallet;text:string;cardId?:string}|null;
}
export type GuildRoomView=Omit<GuildState,'decks'>&{deckCounts:number[];revision:number};

export function createGuild(names:string[],seed:string):GuildState {
  if(names.length<2||names.length>4)throw new Error('Cần từ 2 đến 4 hội.');
  const rng={rng:hashSeed(seed)};
  const decks=GUILD_TIERS.map(({id})=>shuffle(rng,GUILD_CARDS.filter(card=>card.tier===id).map(card=>card.id)));
  const market=GUILD_TIERS.map(({id,slots})=>id===0
    ?GEM_IDS.map(gem=>decks[0].splice(decks[0].findIndex(card=>CARD_BY_ID.get(card)!.gem===gem),1)[0])
    :decks[id].splice(-slots));
  const supply=names.length+3;
  return {
    turn:0,stock:{ruby:supply,jade:supply,sapphire:supply,amber:supply,energy:ENERGY_SUPPLY},market,decks,finishAt:null,passes:0,winners:[],last:null,
    players:names.map((name,i)=>({name:name.trim().slice(0,24)||`Hội ${i+1}`,gems:emptyWallet(),discount:emptyGems(),cards:[],held:null,points:0})),
  };
}

export const guildSeat=(state:Pick<GuildState,'turn'|'players'>)=>state.turn%state.players.length;
export const bagSize=(player:GuildPlayer)=>sumGems(player.gems)+player.gems.energy+Number(!!player.held);
export const miningCapacity=(player:GuildPlayer)=>Math.max(0,Math.min(MINE_LIMIT,BAG_LIMIT-bagSize(player)));

export function quoteGuildCard(player:GuildPlayer,card:GuildCard) {
  const payment=emptyGems();
  const deposit=player.held?.id===card.id?player.held.deposit:null;
  for(const gem of GEM_IDS)payment[gem]=Math.max(0,card.cost[gem]-player.discount[gem]);
  const credit=deposit!==null&&payment[deposit]>0?deposit:null;
  if(credit)payment[credit]--;
  const charged=emptyGems();
  for(const gem of GEM_IDS)charged[gem]=Math.min(payment[gem],player.gems[gem]);
  const energyCost=sumGems(payment)-sumGems(charged);
  return {payment,charged,credit,energyCost,affordable:energyCost<=player.gems.energy};
}

function removeMarket(state:GuildState,card:GuildCard) {
  const row=state.market[card.tier];
  const index=row.indexOf(card.id);
  const next=state.decks[card.tier].pop();
  if(next)row[index]=next;
  else row.splice(index,1);
}

function rankGuild(state:GuildState):number[] {
  const best=Math.max(...state.players.filter(player=>!player.forfeited).map(player=>player.points));
  const contenders=state.players.flatMap((player,index)=>!player.forfeited&&player.points===best?[index]:[]);
  const colors=(seat:number)=>GEM_IDS.filter(gem=>state.players[seat].discount[gem]>0).length;
  const diversity=Math.max(...contenders.map(colors));
  return contenders.filter(seat=>colors(seat)===diversity);
}

function nextGuildTurn(state:GuildState) {
  const active=state.players.filter(player=>!player.forfeited).length;
  if(!active)return;
  do{state.turn++;}while(state.players[guildSeat(state)].forfeited);
  if(active===1||(state.finishAt!==null&&state.turn>=state.finishAt)||state.passes>=active||(!state.market.some(row=>row.length)&&!state.players.some(seat=>seat.held)))state.winners=rankGuild(state);
}

export function skipGuildTurn(original:GuildState):GuildState {
  const state=structuredClone(original);
  const actor=guildSeat(state);
  state.last={actor,type:'pass',inflow:emptyWallet(),outflow:emptyWallet(),text:`${state.players[actor].name} hết giờ.`};
  state.passes=0;
  nextGuildTurn(state);
  return state;
}

export function forfeitGuildSeats(original:GuildState,seats:Set<number>):GuildState {
  const state=structuredClone(original);
  for(const seat of seats){
    const player=state.players[seat];
    player.forfeited=true;
    for(const {id} of STONES)state.stock[id]+=player.gems[id];
    player.gems=emptyWallet();
    if(player.held){
      const {id,deposit}=player.held;
      state.stock[deposit]++;
      const tier=CARD_BY_ID.get(id)!.tier;
      if(state.market[tier].length<GUILD_TIERS[tier].slots)state.market[tier].push(id);
      else state.decks[tier].unshift(id);
      player.held=null;
    }
  }
  state.passes=0;state.last=null;
  if(state.players.filter(player=>!player.forfeited).length===1)state.winners=rankGuild(state);
  else if(state.players[guildSeat(state)].forfeited)nextGuildTurn(state);
  return state;
}

export function guildRoomView(state:GuildState,revision:number):GuildRoomView {
  const {decks,...visible}=state;
  return {...visible,deckCounts:decks.map(deck=>deck.length),revision};
}

export function applyGuildAction(original:GuildState,action:GuildAction,expectedTurn:number):{state:GuildState;error?:string} {
  const reject=(error:string)=>({state:original,error});
  if(original.winners.length||expectedTurn!==original.turn)return reject('Lượt này đã kết thúc.');
  const state=structuredClone(original);
  const actor=guildSeat(state), player=state.players[actor];
  const inflow=emptyWallet(),outflow=emptyWallet();
  let depositedPayment:Gem|null=null;
  let text:string;
  if(action.type==='mine') {
    const colors=action.gems;
    if(!Array.isArray(colors)||!colors.length||colors.length>miningCapacity(player))return reject('Chọn số viên phù hợp với chỗ còn lại trong túi.');
    if(new Set(colors).size!==colors.length||colors.some(gem=>!GEM_IDS.includes(gem)||state.stock[gem]<1))return reject('Chọn các màu khác nhau còn trong kho.');
    for(const gem of colors)inflow[gem]=1;
    text=`${player.name} lấy ${colors.length} viên.`;
  }else if(action.type==='charge') {
    if(!Array.isArray(action.give)||action.give.length!==2)return reject('Chọn đúng hai viên đá thường.');
    const [first,second]=action.give;
    if(!state.stock.energy)return reject('Kho đã hết Đá Năng Lượng.');
    if(first===second||!GEM_IDS.includes(first)||!GEM_IDS.includes(second)||!player.gems[first]||!player.gems[second])return reject('Cần hai viên đá thường khác màu trong túi.');
    outflow[first]=1;outflow[second]=1;inflow.energy=1;text=`${player.name} đổi 2 viên thường lấy 1 Đá Năng Lượng.`;
  }else if(action.type==='trade') {
    if(action.give===action.take||!GEM_IDS.includes(action.give)||!GEM_IDS.includes(action.take)||!player.gems[action.give]||!state.stock[action.take])return reject('Cần một viên trong túi và một viên khác màu trong kho.');
    outflow[action.give]=1;inflow[action.take]=1;text=`${player.name} đổi một viên đá.`;
  }else if(action.type==='reserve'||action.type==='craft') {
    const card=CARD_BY_ID.get(action.id);
    const ownsHold=player.held?.id===action.id;
    const available=!!card&&state.market[card.tier].includes(card.id);
    if(!card||(!available&&!ownsHold))return reject('Thẻ này không còn ở chợ hoặc chỗ giữ của bạn.');
    if(action.type==='reserve') {
      if(!available||player.held||!GEM_IDS.includes(action.deposit)||!player.gems[action.deposit])return reject('Cần một chỗ giữ trống và một viên để đặt cọc.');
      player.gems[action.deposit]--;
      player.held={id:card.id,deposit:action.deposit};
      removeMarket(state,card);
      text=`${player.name} giữ ${card.name}.`;
    }else {
      const quote=quoteGuildCard(player,card);
      if(!quote.affordable)return reject('Bạn chưa đủ đá để mua thẻ này.');
      Object.assign(outflow,quote.charged,{energy:quote.energyCost});
      if(ownsHold&&player.held){
        const deposit=player.held.deposit;
        if(quote.credit){state.stock[deposit]++;depositedPayment=deposit;}
        else player.gems[deposit]++;
        player.held=null;
      }else removeMarket(state,card);
      player.cards.push(card.id);
      player.points+=card.points;
      player.discount[card.gem]=Math.min(REBATE_LIMIT,player.discount[card.gem]+card.rebate);
      if(player.points>=GUILD_TARGET&&state.finishAt===null)state.finishAt=Math.ceil((state.turn+1)/state.players.length)*state.players.length;
      text=card.points?`${player.name} mua ${card.name} và ghi ${card.points} điểm.`:`${player.name} mua ${card.name} và tích giảm giá ${gemName(card.gem)}.`;
    }
  }else if(action.type==='pass')text=`${player.name} qua lượt.`;
  else return reject('Hành động không hợp lệ.');

  for(const {id} of STONES){player.gems[id]+=inflow[id]-outflow[id];state.stock[id]+=outflow[id]-inflow[id];}
  if(depositedPayment)outflow[depositedPayment]++;
  state.last={actor,type:action.type,inflow,outflow,text,...(action.type==='craft'||action.type==='reserve'?{cardId:action.id}:{})};
  state.passes=action.type==='pass'?state.passes+1:0;
  nextGuildTurn(state);
  return {state};
}

export const gemName=(gem:Gem)=>GEMS.find(entry=>entry.id===gem)!.name;
