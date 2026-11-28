import { classicAdapter } from './classic.ts';
import { allWildAdapter } from './allwild.ts';
import { flipAdapter } from './flip.ts';
import { expressAdapter } from './express.ts';
import { noMercyAdapter } from './nomercy.ts';
import { flexAdapter } from './flex.ts';
import { forgeAdapter } from './forge.ts';
import type { EngineAdapter, GameMode, GameOptions, GameState, GameAction } from './types.ts';

export const engines:Partial<Record<GameMode,EngineAdapter>>={
  classic:classicAdapter,custom:classicAdapter,express:expressAdapter,'all-wild':allWildAdapter,flip:flipAdapter,'no-mercy':noMercyAdapter,flex:flexAdapter,
  'forge-workshop':forgeAdapter,'forge-overheat':forgeAdapter,'forge-night':forgeAdapter,
};
export function getEngine(mode:GameMode):EngineAdapter {
  const engine=engines[mode];
  if(!engine)throw new Error('Biến thể này chưa được triển khai.');
  return engine;
}
export const createGame=(options:GameOptions)=>getEngine(options.mode||'classic').create(options);
export const applyAction=(state:GameState,action:GameAction)=>getEngine(state.mode).act(state,action);
export const getPlayerView=(state:GameState,player:number)=>getEngine(state.mode).view(state,player);
