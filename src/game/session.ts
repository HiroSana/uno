import { createGame, applyAction, getPlayerView } from './index.ts';
import { serializeGame, deserializeGame } from './core.ts';
import { chooseBotAction } from './bot.ts';
import { isForgeMode } from './forge-rules.ts';
import type { Difficulty, GameAction, GameMode, GameState, PlayerView } from './types.ts';

export interface SessionConfig { mode:GameMode; seats:number; difficulty:Difficulty; goal:number; seed:string; }
export interface SavedSession { schema:1; engine:string; config:SessionConfig; round:number; savedAt:number; }
export const SAVE_KEY='boardgems.game.v1';
const FORGE_SAVE_KEY='boardgems.forge.v1';
const saveKey=(mode:GameMode)=>isForgeMode(mode)?FORGE_SAVE_KEY:SAVE_KEY;
/** Browser-local authority. The React UI and each bot receive their own projection only. */
export class LocalSession {
  private state:GameState;
  config:SessionConfig;
  round:number;
  constructor(config:SessionConfig,saved?:SavedSession) {
    this.config=config;this.round=saved?.round||1;
    this.state=saved?deserializeGame(saved.engine):createGame({mode:config.mode,seed:config.seed,players:config.seats,custom:{sevenZero:config.mode==='custom'}});
    this.save();
  }
  view():PlayerView{return getPlayerView(this.state,0);}
  act(action:GameAction):string|undefined {
    const result=applyAction(this.state,action);
    if(result.error)return result.error;
    this.state=result.state;this.save();return undefined;
  }
  bot():{acted:boolean;error?:string} {
    // UNO declarations/catches are reactions, including when Skip keeps the human's turn.
    for(let player=1;player<this.state.players.length;player++){
      const ownView=getPlayerView(this.state,player);
      if(!ownView.canCallUno&&!ownView.catchable.length)continue;
      const reaction=chooseBotAction(ownView,this.config.difficulty);
      if(reaction&&(reaction.type==='uno'||reaction.type==='catch'))return {acted:true,error:this.act(reaction)};
    }
    if(this.state.current===0)return {acted:false};
    const view=getPlayerView(this.state,this.state.current);
    const action=chooseBotAction(view,this.config.difficulty);
    if(!action)return {acted:false};
    return {acted:true,error:this.act(action)};
  }
  nextRound():void {
    const scores=[...this.state.scores];const dealer=(this.state.dealer+1)%this.config.seats;
    this.round++;
    this.state=createGame({mode:this.config.mode,seed:`${this.config.seed}:round:${this.round}`,players:this.config.seats,dealer,custom:{sevenZero:this.config.mode==='custom'}});
    this.state.scores=scores;this.save();
  }
  save():boolean {
    try {localStorage.setItem(saveKey(this.config.mode),JSON.stringify({schema:1,engine:serializeGame(this.state),config:this.config,round:this.round,savedAt:Date.now()} satisfies SavedSession));return true;}catch{return false;}
  }
}
export function readSave(mode:GameMode='classic'):SavedSession|null {
  try {
    const s=JSON.parse(localStorage.getItem(saveKey(mode))||'null') as SavedSession|null;
    if(!s||s.schema!==1||!s.config||!['easy','normal','hard'].includes(s.config.difficulty)||!Number.isInteger(s.round)||s.round<1)return null;
    const game=deserializeGame(s.engine);
    if(game.mode!==s.config.mode||game.players.length!==s.config.seats||isForgeMode(game.mode)!==isForgeMode(mode))return null;
    return s;
  }catch{return null;}
}
