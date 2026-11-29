import { classicAdapter } from './classic.ts';
import { allWildAdapter } from './allwild.ts';
import { flipAdapter } from './flip.ts';
import { expressAdapter } from './express.ts';
import { noMercyAdapter } from './nomercy.ts';
import { flexAdapter } from './flex.ts';
import { fuseCatsAdapter } from './fuse-cats.ts';
import { fuseDrawAdapter } from './fuse-draw.ts';
import type { EngineAdapter, GameMode, GameOptions, GameState, GameAction } from './types.ts';

const fuseAdapter:EngineAdapter={
  create:fuseDrawAdapter.create,
  act:(state,action)=>(state.kitchen?fuseDrawAdapter:fuseCatsAdapter).act(state,action),
  view:(state,player)=>(state.kitchen?fuseDrawAdapter:fuseCatsAdapter).view(state,player),
};
export const engines:Partial<Record<GameMode,EngineAdapter>>={classic:classicAdapter,custom:classicAdapter,express:expressAdapter,'all-wild':allWildAdapter,flip:flipAdapter,'no-mercy':noMercyAdapter,flex:flexAdapter,'fuse-cats':fuseAdapter};
export function getEngine(mode:GameMode):EngineAdapter {
  const engine=engines[mode];
  if(!engine)throw new Error('Biến thể này chưa được triển khai.');
  return engine;
}
export const createGame=(options:GameOptions)=>getEngine(options.mode||'classic').create(options);
export const applyAction=(state:GameState,action:GameAction)=>getEngine(state.mode).act(state,action);
export const getPlayerView=(state:GameState,player:number)=>getEngine(state.mode).view(state,player);
