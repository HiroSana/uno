import { BAG_LIMIT, CARD_BY_ID, GEM_IDS, GEMS, GUILD_CARDS, GUILD_TARGET, GUILD_TIERS, MINE_LIMIT, REBATE_LIMIT, emptyGems, sumGems } from '../data/gem-guild.ts';
import type { Gem, Gems, GuildCard } from '../data/gem-guild.ts';
import { hashSeed, shuffle } from './core.ts';

export interface GuildPlayer {name:string;gems:Gems;discount:Gems;cards:string[];held:{id:string;deposit:Gem}|null;points:number;}
export type GuildAction={type:'mine';gems:Gem[]}|{type:'reserve';id:string;deposit:Gem}|{type:'craft';id:string}|{type:'trade';give:Gem;take:Gem}|{type:'pass'};
export interface GuildState {
  turn:number;players:GuildPlayer[];stock:Gems;market:string[][];decks:string[][];
  finishAt:number|null;passes:number;winners:number[];
  last:{actor:number;type:GuildAction['type'];inflow:Gems;outflow:Gems;text:string}|null;
}

export function createGuild(names:string[],seed:string):GuildState {
  if(names.length<2||names.length>4)throw new Error('Cần từ 2 đến 4 hội.');
  const rng={rng:hashSeed(seed)};
  const decks=GUILD_TIERS.map(({id})=>shuffle(rng,GUILD_CARDS.filter(card=>card.tier===id).map(card=>card.id)));
  const market=GUILD_TIERS.map(({id,slots})=>id===0
    ?GEM_IDS.map(gem=>decks[0].splice(decks[0].findIndex(card=>CARD_BY_ID.get(card)!.gem===gem),1)[0])
    :decks[id].splice(-slots));
  const supply=names.length+3;
  return {
    turn:0,stock:{ruby:supply,jade:supply,sapphire:supply,amber:supply},market,decks,finishAt:null,passes:0,winners:[],last:null,
    players:names.map((name,i)=>({name:name.trim().slice(0,24)||`Hội ${i+1}`,gems:emptyGems(),discount:emptyGems(),cards:[],held:null,points:0})),
  };
}

export const guildSeat=(state:GuildState)=>state.turn%state.players.length;
export const bagSize=(player:GuildPlayer)=>sumGems(player.gems)+Number(!!player.held);
export const miningCapacity=(player:GuildPlayer)=>Math.max(0,Math.min(MINE_LIMIT,BAG_LIMIT-bagSize(player)));

export function quoteGuildCard(player:GuildPlayer,card:GuildCard) {
  const payment=emptyGems();
  const deposit=player.held?.id===card.id?player.held.deposit:null;
  for(const gem of GEM_IDS)payment[gem]=Math.max(0,card.cost[gem]-player.discount[gem]);
  const credit=deposit!==null&&payment[deposit]>0?deposit:null;
  if(credit)payment[credit]--;
  return {payment,credit,affordable:GEM_IDS.every(gem=>player.gems[gem]>=payment[gem])};
}

function removeMarket(state:GuildState,card:GuildCard) {
  const row=state.market[card.tier];
  const index=row.indexOf(card.id);
  const next=state.decks[card.tier].pop();
  if(next)row[index]=next;
  else row.splice(index,1);
}

function rankGuild(state:GuildState):number[] {
  const best=Math.max(...state.players.map(player=>player.points));
  const contenders=state.players.flatMap((player,index)=>player.points===best?[index]:[]);
  const colors=(seat:number)=>GEM_IDS.filter(gem=>state.players[seat].discount[gem]>0).length;
  const diversity=Math.max(...contenders.map(colors));
  return contenders.filter(seat=>colors(seat)===diversity);
}

export function applyGuildAction(original:GuildState,action:GuildAction,expectedTurn:number):{state:GuildState;error?:string} {
  const reject=(error:string)=>({state:original,error});
  if(original.winners.length||expectedTurn!==original.turn)return reject('Lượt này đã kết thúc.');
  const state=structuredClone(original);
  const actor=guildSeat(state), player=state.players[actor];
  const inflow=emptyGems(),outflow=emptyGems();
  let depositedPayment:Gem|null=null;
  let text:string;
  if(action.type==='mine') {
    const colors=action.gems;
    if(!Array.isArray(colors)||!colors.length||colors.length>miningCapacity(player))return reject('Chọn số viên phù hợp với chỗ còn lại trong túi.');
    if(new Set(colors).size!==colors.length||colors.some(gem=>!GEM_IDS.includes(gem)||state.stock[gem]<1))return reject('Chọn các màu khác nhau còn trong kho.');
    for(const gem of colors)inflow[gem]=1;
    text=`${player.name} lấy ${colors.length} viên.`;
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
      Object.assign(outflow,quote.payment);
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

  for(const gem of GEM_IDS){player.gems[gem]+=inflow[gem]-outflow[gem];state.stock[gem]+=outflow[gem]-inflow[gem];}
  if(depositedPayment)outflow[depositedPayment]++;
  state.last={actor,type:action.type,inflow,outflow,text};
  state.turn++;
  state.passes=action.type==='pass'?state.passes+1:0;
  if((state.finishAt!==null&&state.turn>=state.finishAt)||state.passes===state.players.length||(!state.market.some(row=>row.length)&&!state.players.some(seat=>seat.held)))state.winners=rankGuild(state);
  return {state};
}

export const gemName=(gem:Gem)=>GEMS.find(entry=>entry.id===gem)!.name;
