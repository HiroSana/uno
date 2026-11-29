import assert from 'node:assert/strict';
import test from 'node:test';
import { BAG_LIMIT, CARD_BY_ID, ENERGY_SUPPLY, GEM_IDS, GUILD_CARDS, GUILD_TARGET } from '../src/data/gem-guild.ts';
import type { StoneId } from '../src/data/gem-guild.ts';
import { applyGuildAction, bagSize, createGuild, miningCapacity, quoteGuildCard } from '../src/game/gem-guild.ts';
import type { GuildAction, GuildState } from '../src/game/gem-guild.ts';

function act(state:GuildState,action:GuildAction) {
  const result=applyGuildAction(state,action,state.turn);
  assert.equal(result.error,undefined);
  for(const gem of GEM_IDS)assert.equal(result.state.stock[gem]+result.state.players.reduce((total,player)=>total+player.gems[gem]+Number(player.held?.deposit===gem),0),state.players.length+3);
  assert.equal(result.state.stock.energy+result.state.players.reduce((total,player)=>total+player.gems.energy,0),ENERGY_SUPPLY);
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

function fund(state:GuildState,seat:number,color:StoneId,count:number) {
  state.players[seat].gems[color]+=count;state.stock[color]-=count;
}

test('Any two stocked colors can be collected once, with no duplicate color or stale turn',()=>{
  const initial=createGuild(['Một','Hai'],'mine');
  assert.equal(miningCapacity(initial.players[0]),2);
  const action={type:'mine',gems:['ruby','sapphire']} satisfies GuildAction;
  const state=act(initial,action);
  assert.equal(state.players[0].gems.ruby,1);
  assert.equal(state.players[0].gems.sapphire,1);
  assert.equal(state.last!.inflow.ruby,1);
  assert.equal(applyGuildAction(state,action,0).state,state);
  assert.equal(applyGuildAction(state,{type:'mine',gems:['ruby','ruby']},state.turn).state,state);
  assert.equal(applyGuildAction(state,{type:'mine',gems:['ruby','jade','sapphire']},state.turn).state,state);
  fund(state,0,'amber',state.stock.amber);
  assert.equal(applyGuildAction(state,{type:'mine',gems:['amber']},state.turn).state,state);
});

test('Charging returns two different basic stones and takes one energy stone from the shared supply',()=>{
  const initial=createGuild(['Một','Hai'],'energy');
  fund(initial,0,'ruby',3);
  fund(initial,0,'jade',4);
  fund(initial,0,'energy',1);
  assert.equal(bagSize(initial.players[0]),BAG_LIMIT);
  assert.equal(miningCapacity(initial.players[0]),0);
  assert.equal(applyGuildAction(initial,{type:'charge',give:['ruby','ruby']},0).state,initial);
  assert.equal(applyGuildAction(initial,{type:'charge',give:['jade','amber']},0).state,initial);
  const charged=act(initial,{type:'charge',give:['ruby','jade']});
  assert.equal(charged.players[0].gems.energy,2);
  assert.equal(charged.stock.energy,ENERGY_SUPPLY-2);
  assert.equal(charged.stock.ruby,initial.stock.ruby+1);
  assert.equal(charged.stock.jade,initial.stock.jade+1);
  assert.equal(charged.last!.inflow.energy,1);
  assert.equal(bagSize(charged.players[0]),BAG_LIMIT-1);
  fund(charged,1,'energy',charged.stock.energy);
  fund(charged,1,'amber',1);
  fund(charged,1,'sapphire',1);
  assert.equal(applyGuildAction(charged,{type:'charge',give:['amber','sapphire']},charged.turn).state,charged);
});

test('Energy pays only shortages after the discount, deposit and available matching stones',()=>{
  const initial=createGuild(['Một','Hai'],'wild-energy');
  const card=market(initial,'ruby-5');
  fund(initial,0,'jade',2);
  fund(initial,0,'sapphire',1);
  fund(initial,0,'energy',1);
  initial.players[0].discount.sapphire=1;
  let state=act(initial,{type:'reserve',id:card.id,deposit:'jade'});
  state=act(state,{type:'mine',gems:['ruby']});
  const quote=quoteGuildCard(state.players[0],card);
  assert.equal(quote.credit,'jade');
  assert.equal(quote.energyCost,2);
  assert.equal(quote.affordable,false);
  assert.equal(applyGuildAction(state,{type:'craft',id:card.id},state.turn).state,state);
  fund(state,0,'energy',2);
  state=act(state,{type:'craft',id:card.id});
  assert.equal(state.players[0].gems.energy,1);
  assert.equal(state.stock.energy,ENERGY_SUPPLY-1);
  assert.equal(state.players[0].gems.jade,0);
  assert.equal(state.players[0].gems.sapphire,0);
  assert.equal(state.last!.outflow.energy,2);
  assert.equal(state.last!.outflow.jade,2);
});

test('All three tiers open together, with distinct starter colors and more points in masterpieces',()=>{
  const initial=createGuild(['Một','Hai'],'tiers');
  assert.deepEqual(initial.market.map(row=>row.length),[4,3,2]);
  assert.deepEqual(initial.market[0].map(id=>CARD_BY_ID.get(id)!.gem),GEM_IDS);
  assert.equal(new Set([...initial.market.flat(),...initial.decks.flat()]).size,GUILD_CARDS.length);
  assert.ok(GUILD_CARDS.filter(card=>card.tier===0).every(card=>card.points<=1));
  assert.ok(GUILD_CARDS.filter(card=>card.tier===2).every(card=>card.points>=3));
  const masterpiece=CARD_BY_ID.get(initial.market[2][0])!;
  fund(initial,0,'jade',1);
  const reserved=act(initial,{type:'reserve',id:masterpiece.id,deposit:'jade'});
  assert.deepEqual(reserved.market[0],initial.market[0]);
  assert.deepEqual(reserved.market[1],initial.market[1]);
  assert.equal(reserved.market[2][0],initial.decks[2].at(-1));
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
  state=act(state,{type:'mine',gems:['jade','sapphire']});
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
  assert.equal(miningCapacity(initial.players[0]),0);
  let state=act(initial,{type:'trade',give:'sapphire',take:'amber'});
  state=act(state,{type:'mine',gems:['jade','sapphire']});
  state=act(state,{type:'reserve',id:card.id,deposit:'ruby'});
  state=act(state,{type:'mine',gems:['sapphire','amber']});
  state=act(state,{type:'craft',id:card.id});
  assert.equal(state.players[0].gems.ruby,1);
  assert.equal(state.players[0].held,null);
});

test('The target closes after equal turns, then ranks by points and workshop diversity',()=>{
  let state=createGuild(['Một','Hai'],'rank');
  const first=market(state,'ruby-2');
  const second=market(state,'jade-2');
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
