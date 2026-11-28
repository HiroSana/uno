import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseBotAction } from '../src/game/bot.ts';
import { deserializeGame, serializeGame } from '../src/game/core.ts';
import { FORGE_DECK_SIZE, FORGE_VARIANTS, forgeTool, isForgeMode } from '../src/game/forge-rules.ts';
import { applyAction, createGame, getPlayerView } from '../src/game/index.ts';

test('Forge burst burns only the acting seat’s unbanked crystals', () => {
  const game=createGame({mode:'forge-overheat',seed:'hot-ladle',players:3});
  const actor=game.current;
  game.forge!.heat=6;
  game.forge!.shards.fill(3);
  const hand=game.players[actor].hand;
  const hotCard=game.deck.findIndex(card=>(forgeTool(card.face.kind)?.heat??0)>0);
  assert.ok(hotCard>=0);
  [game.deck[hotCard],hand[0]]=[hand[0],game.deck[hotCard]];
  const card=hand[0];
  const next=applyAction(game,{type:'play',player:actor,cardId:card.id});
  assert.equal(next.error,undefined);
  assert.equal(next.state.forge!.heat,2);
  assert.deepEqual(next.state.forge!.shards,game.forge!.shards.map((value,index)=>index===actor?0:value));
  assert.equal(next.state.logs.at(-1)?.kind,'forge-burst');
  assert.equal(game.forge!.heat,6);
});

test('Night shift banks a batch bonus, cools the furnace and ends at its score target', () => {
  const game=createGame({mode:'forge-night',seed:'batch-kiln',players:2});
  const actor=game.current;
  game.forge!.heat=5;
  game.forge!.shards[actor]=4;
  game.scores[actor]=8;
  const action=applyAction(game,{type:'bank',player:actor});
  assert.equal(action.error,undefined);
  assert.equal(action.state.scores[actor],14);
  assert.equal(action.state.forge!.heat,3);
  assert.equal(action.state.forge!.shards[actor],0);
  assert.equal(action.state.winner,actor);
  assert.equal(action.state.phase,'round-over');
});

test('Forge variants finish in their turn limits, conserve tools and round-trip saves', () => {
  for(const mode of Object.keys(FORGE_VARIANTS).filter(isForgeMode)){
    for(let seed=0;seed<9;seed++){
      const seats=2+seed%3;
      let game=createGame({mode,seed,players:seats});
      const turnLimit=FORGE_VARIANTS[mode].turnsPerSeat*seats;
      while(game.phase==='turn'){
        assert.ok(game.stats.turns<turnLimit,mode);
        const view=getPlayerView(game,game.current);
        assert.equal(view.canCallUno,false);
        assert.ok(view.players.every(player=>!('hand' in player)));
        const action=chooseBotAction(view, 'normal')!;
        assert.ok(action);
        const next=applyAction(game,action);
        assert.equal(next.error,undefined);
        game=next.state;
      }
      assert.deepEqual(deserializeGame(serializeGame(game)),game);
      const cards=[...game.deck,...game.discard,...game.removed,...game.players.flatMap(player=>player.hand)];
      assert.equal(new Set(cards.map(card=>card.id)).size,FORGE_DECK_SIZE);
    }
  }
});
