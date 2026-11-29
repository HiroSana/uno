import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_BY_ID, GEM_IDS, GUILD_TARGET, sumGems } from '../src/data/gem-guild.ts';
import type { Gem } from '../src/data/gem-guild.ts';
import { applyGuildAction, bagSize, createGuild, miningYield, quoteGuildCard } from '../src/game/gem-guild.ts';
import type { GuildAction, GuildState } from '../src/game/gem-guild.ts';

function act(state:GuildState,action:GuildAction) {
  const result=applyGuildAction(state,action,state.turn);
  assert.equal(result.error,undefined);
  for(const gem of GEM_IDS)assert.equal(result.state.stock[gem]+result.state.players.reduce((total,player)=>total+player.gems[gem]+Number(player.held?.deposit===gem),0),state.players.length+3);
  return result.state;
}

function market(state:GuildState,id:string) {
  const card=CARD_BY_ID.get(id)!;
  if(!state.market[card.tier].includes(id)){
    const deck=state.decks[card.tier];
    const index=deck.indexOf(id);
    assert.ok(index>=0);
    [state.market[card.tier][0],deck[index]]=[deck[index],state.market[card.tier][0]];
  }
  return card;
}

function fund(state:GuildState,seat:number,color:Gem,count:number) {
  state.players[seat].gems[color]+=count;state.stock[color]-=count;
}

test('Mining follows a route and a repeated turn cannot spend again for the next seat',()=>{
  const initial=createGuild(['Một','Hai'],'mine');
  assert.equal(sumGems(miningYield(initial,0)),2);
  const state=act(initial,{type:'mine',route:0});
  assert.equal(state.players[0].gems.ruby,1);
  assert.equal(state.players[0].gems.jade,1);
  assert.equal(state.last!.inflow.ruby,1);
  assert.equal(applyGuildAction(state,{type:'mine',route:0},0).state,state);
  assert.equal(applyGuildAction(state,{type:'mine',route:4},state.turn).state,state);
});

test('Reservation refills the slot, locks a deposit and applies it plus prior discounts at purchase',()=>{
  const initial=createGuild(['Một','Hai'],'hold');
  const card=market(initial,'ruby-1');
  fund(initial,0,'jade',2);
  initial.players[0].discount.sapphire=1;
  const before=initial.market[0].length;
  let state=act(initial,{type:'reserve',id:card.id,deposit:'jade'});
  assert.equal(state.market[0].length,before);
  assert.equal(state.market[0].includes(card.id),false);
  assert.equal(bagSize(state.players[0]),2);
  assert.ok(applyGuildAction(state,{type:'craft',id:card.id},state.turn).error);
  state=act(state,{type:'mine',route:1});
  const quote=quoteGuildCard(state.players[0],card);
  assert.equal(quote.payment.jade,1);
  assert.equal(quote.payment.sapphire,0);
  assert.equal(quote.credit,'jade');
  state=act(state,{type:'craft',id:card.id});
  assert.equal(state.players[0].held,null);
  assert.equal(state.players[0].points,card.points);
  assert.equal(state.players[0].discount.ruby,1);
  assert.equal(state.last!.outflow.jade,2);
  assert.ok(state.players[0].cards.includes(card.id));
});

test('An unmatched deposit comes back and the player may trade even with a full bag',()=>{
  const initial=createGuild(['Một','Hai'],'refund');
  const card=market(initial,'ruby-0');
  for(const [gem,count] of [['ruby',1],['jade',3],['sapphire',4]] as const)fund(initial,0,gem,count);
  assert.equal(sumGems(miningYield(initial,0)),0);
  let state=act(initial,{type:'trade',give:'sapphire',take:'amber'});
  state=act(state,{type:'mine',route:1});
  state=act(state,{type:'reserve',id:card.id,deposit:'ruby'});
  state=act(state,{type:'mine',route:2});
  state=act(state,{type:'craft',id:card.id});
  assert.equal(state.players[0].gems.ruby,1);
  assert.equal(state.players[0].held,null);
});

test('The target closes after equal turns, then ranks by points and workshop diversity',()=>{
  let state=createGuild(['Một','Hai'],'rank');
  const first=market(state,'ruby-0');
  const second=market(state,'jade-0');
  if(!state.market[0].includes(first.id)){
    const index=state.decks[0].indexOf(first.id);
    [state.market[0][1],state.decks[0][index]]=[state.decks[0][index],state.market[0][1]];
  }
  for(const [seat,card] of [first,second].entries()){
    state.players[seat].points=GUILD_TARGET-1;
    for(const gem of GEM_IDS)fund(state,seat,gem,card.cost[gem]);
  }
  state.players[1].discount.amber=1;
  state=act(state,{type:'craft',id:first.id});
  assert.equal(state.finishAt,2);
  assert.deepEqual(state.winners,[]);
  state=act(state,{type:'craft',id:second.id});
  assert.equal(state.turn,2);
  assert.deepEqual(state.winners,[1]);
});
