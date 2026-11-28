import { baseView, createBase, drawCards, livingSeats, logEvent, nextPlayer } from './core.ts';
import { FORGE_HAND_LIMIT, FORGE_TOOLS, FORGE_VARIANTS, forgeRules, forgeTool, isForgeMode } from './forge-rules.ts';
import { prepareAction, validateTurn } from './variant-shared.ts';
import type { ActionResult, EngineAdapter, ForgeMode, GameAction, GameOptions, GameState, PlayerView } from './types.ts';

function createForge(options:GameOptions):GameState {
  const mode=options.mode??'forge-workshop';
  const players=Array.isArray(options.players)?options.players.length:options.players??2;
  if(!isForgeMode(mode)||players<2||players>4)throw new Error('Mèo Canh Lò hỗ trợ 2–4 người.');
  const deck=FORGE_TOOLS.flatMap(tool=>Array.from({length:tool.count},(_,copy)=>({
    id:`${tool.kind}-${copy}`,
    face:{kind:tool.kind,color:tool.color},
  })));
  const state=createBase({...options,mode,players:options.players??players},deck,mode,4);
  state.discard.push(state.deck.pop()!);
  state.forge={heat:0,shards:state.players.map(()=>0)};
  logEvent(state,'start',`${FORGE_VARIANTS[mode].name} đã mở. Đưa pha lê vào kho trước khi lò quá nóng!`);
  return state;
}

export function finishForge(state:GameState, mode:ForgeMode, player:number):void {
  const variant=FORGE_VARIANTS[mode];
  const reachedTarget=state.scores[player]>=variant.target;
  if(!reachedTarget&&state.stats.turns<variant.turnsPerSeat*state.players.length)return;
  const seats=livingSeats(state);
  const highest=Math.max(...seats.map(seat=>state.scores[seat]));
  const leaders=seats.filter(seat=>state.scores[seat]===highest);
  if(leaders.length!==1){
    state.phase='stalled';
    logEvent(state,'draw-round',`Hết lượt rèn. Hòa với ${highest} pha lê đã cất.`);
    return;
  }
  state.phase='round-over';
  state.winner=leaders[0];
  state.roundScore=highest;
  logEvent(state,'win',`${state.players[leaders[0]].name} thắng với ${highest} pha lê đã cất!`,leaders[0]);
}

function forgeAct(original:GameState, action:GameAction):ActionResult {
  const mode=original.mode;
  const reject=(error:string):ActionResult=>({state:original,error});
  if(!isForgeMode(mode)||!original.forge||!action||typeof action!=='object')return reject('Nước đi không hợp lệ.');
  const invalidTurn=validateTurn(original,action);
  if(invalidTurn)return reject(invalidTurn);
  const player=action.player, hand=original.players[player].hand;
  const card=action.type==='play'?hand.find(candidate=>candidate.id===action.cardId):undefined;
  const tool=card?forgeTool(card.face.kind):undefined;
  if(action.type==='play'&&!tool)return reject('Công cụ này không có trên tay bạn.');
  if(action.type==='bank'&&!original.forge.shards[player])return reject('Bạn chưa có pha lê để cất.');
  if(action.type==='draw'&&hand.length>=FORGE_HAND_LIMIT&&original.forge.heat===0)return reject('Tay đã đầy và lò đang nguội.');
  if(!['play','bank','draw'].includes(action.type))return reject('Hãy dùng công cụ, tiếp tế hoặc cất pha lê.');

  const state=structuredClone(original), forge=state.forge!, variant=FORGE_VARIANTS[mode];
  const actor=state.players[player];
  prepareAction(state,player,true);
  if(card&&tool){
    actor.hand=actor.hand.filter(candidate=>candidate.id!==card.id);
    state.discard.push(card);
    state.stats.played[player]++;
    forge.heat=Math.max(0,forge.heat+tool.heat);
    forge.shards[player]+=tool.gain;
    logEvent(state,'play',`${actor.name} dùng ${tool.name}, rèn +${tool.gain} pha lê.`,player,card.face,tool.gain);
    if(forge.heat>=variant.limit){
      const lost=forge.shards[player];
      forge.shards[player]=0;
      forge.heat=variant.residualHeat;
      logEvent(state,'forge-burst',`Lò nổ! ${actor.name} mất ${lost} pha lê chưa cất.`,player,undefined,lost);
    }
  }else if(action.type==='bank'){
    const held=forge.shards[player];
    const bonus=variant.bonusThreshold!==null&&held>=variant.bonusThreshold?2:0;
    state.scores[player]+=held+bonus;
    forge.shards[player]=0;
    forge.heat=Math.max(0,forge.heat-variant.bankCooling);
    logEvent(state,'forge-bank',`${actor.name} cất ${held} pha lê${bonus?' và nhận +2 thưởng':''}.`,player,undefined,held+bonus);
  }else{
    const drawn=drawCards(state,player,Math.min(2,FORGE_HAND_LIMIT-actor.hand.length));
    forge.heat=Math.max(0,forge.heat-1);
    logEvent(state,'draw',`${actor.name} tiếp tế ${drawn.length} lá và hạ nhiệt lò.`,player,undefined,drawn.length);
  }
  finishForge(state,mode,player);
  if(state.phase==='turn')state.current=nextPlayer(state);
  return {state};
}

function forgeView(state:GameState, player:number):PlayerView {
  const mode=state.mode as ForgeMode, variant=FORGE_VARIANTS[mode], forge=state.forge!;
  const view=baseView(state,player,{colors:[],notice:'Dùng công cụ, tiếp tế hoặc cất pha lê.',ruleSummary:forgeRules(mode)});
  const allowed=state.phase==='turn'&&state.current===player&&!state.players[player].eliminated;
  view.playableIds=allowed?view.hand.map(card=>card.id):[];
  view.canDraw=allowed&&(view.hand.length<FORGE_HAND_LIMIT||forge.heat>0);
  view.canCallUno=false;
  view.catchable=[];
  view.forge={
    heat:forge.heat, shards:[...forge.shards], limit:variant.limit, target:variant.target,
    turnsLeft:Math.max(0,variant.turnsPerSeat*state.players.length-state.stats.turns),
    canBank:allowed&&forge.shards[player]>0,
  };
  return view;
}

export const forgeAdapter:EngineAdapter={create:createForge,act:forgeAct,view:forgeView};
