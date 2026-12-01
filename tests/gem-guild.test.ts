import assert from 'node:assert/strict';
import test from 'node:test';
import { BAG_LIMIT, CARD_BY_ID, ENERGY_SUPPLY, GEM_IDS, GEM_SUPPLY, GUILD_CARDS, GUILD_TARGET, sumGems } from '../src/data/gem-guild.ts';
import type { StoneId } from '../src/data/gem-guild.ts';
import { applyGuildAction, bagSize, createGuild, quoteGuildCard } from '../src/game/gem-guild.ts';
import type { GuildAction, GuildState } from '../src/game/gem-guild.ts';

function act(state:GuildState,action:GuildAction) {
  const result=applyGuildAction(state,action,state.turn);
  assert.equal(result.error,undefined);
  for(const gem of GEM_IDS)assert.equal(result.state.stock[gem]+result.state.players.reduce((total,player)=>total+player.gems[gem]+Number(player.held?.deposit===gem),0),GEM_SUPPLY);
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

test('All five ordinary stacks start with seven stones in every supported seat count',()=>{
  for(const seats of [2,3,4]){
    const state=createGuild(Array.from({length:seats},(_,i)=>String(i)),String(seats));
    assert.equal(GEM_IDS.length,5);
    for(const color of GEM_IDS)assert.equal(state.stock[color],7);
    assert.equal(state.stock.energy,3);
  }
});

test('Collect exactly three different ordinary stones, a matching pair, or a single energy stone',()=>{
  const initial=createGuild(['Một','Hai'],'mine');
  const action={type:'mine',gems:['ruby','sapphire','quartz']} satisfies GuildAction;
  const state=act(initial,action);
  assert.equal(state.players[0].gems.ruby,1);
  assert.equal(state.players[0].gems.sapphire,1);
  assert.equal(state.players[0].gems.quartz,1);
  assert.equal(applyGuildAction(state,action,0).state,state);
  const pair=act(state,{type:'mine',gems:['quartz','quartz']});
  assert.equal(pair.players[1].gems.quartz,2);
  assert.equal(pair.last!.inflow.quartz,2);
  const energy=act(pair,{type:'mine',gems:['energy']});
  assert.equal(energy.players[0].gems.energy,1);
  assert.equal(energy.stock.energy,ENERGY_SUPPLY-1);
  assert.equal(energy.players[0].gems.quartz,1);
  for(const gems of [['amber'],['jade','amber'],['jade','amber','jade'],['jade','energy'],['jade','amber','energy']] as const){
    assert.equal(applyGuildAction(energy,{type:'mine',gems:[...gems]},energy.turn).state,energy);
  }
});

test('The stock and bag must fit all stones before a collection can be confirmed',()=>{
  const state=createGuild(['Một','Hai','Ba'],'short-stock');
  fund(state,1,'jade',6);
  fund(state,2,'quartz',7);
  fund(state,1,'energy',2);
  fund(state,2,'energy',1);
  for(const gems of [['jade','jade'],['jade','ruby','quartz'],['energy']] as const){
    assert.match(applyGuildAction(state,{type:'mine',gems:[...gems]},0).error!,/Kho không đủ/);
  }
  fund(state,0,'amber',7);
  assert.equal(bagSize(state.players[0]),BAG_LIMIT-1);
  assert.match(applyGuildAction(state,{type:'mine',gems:['ruby','ruby']},0).error!,/Túi/);
});

test('Energy pays only shortages after the discount, deposit and available matching stones',()=>{
  const initial=createGuild(['Một','Hai'],'wild-energy');
  const card=market(initial,'ruby-5');
  fund(initial,0,'jade',2);
  fund(initial,0,'sapphire',1);
  fund(initial,0,'energy',1);
  initial.players[0].discount.sapphire=1;
  let state=act(initial,{type:'reserve',id:card.id,deposit:'jade'});
  state=act(state,{type:'mine',gems:['ruby','ruby']});
  const quote=quoteGuildCard(state.players[0],card);
  assert.equal(quote.credit,'jade');
  assert.equal(quote.energyCost,3);
  assert.equal(quote.affordable,false);
  assert.equal(applyGuildAction(state,{type:'craft',id:card.id},state.turn).state,state);
  fund(state,0,'energy',2);
  state=act(state,{type:'craft',id:card.id});
  assert.equal(state.players[0].gems.energy,0);
  assert.equal(state.stock.energy,ENERGY_SUPPLY);
  assert.equal(state.players[0].gems.jade,0);
  assert.equal(state.players[0].gems.sapphire,0);
  assert.equal(state.last!.outflow.energy,3);
  assert.equal(state.last!.outflow.jade,2);
});

test('All three tiers open together, with distinct starter colors and more points in masterpieces',()=>{
  const initial=createGuild(['Một','Hai'],'tiers');
  assert.deepEqual(initial.market.map(row=>row.length),[4,3,2]);
  assert.equal(new Set(initial.market[0].map(id=>CARD_BY_ID.get(id)!.gem)).size,4);
  assert.deepEqual(initial.decks.map((deck,tier)=>deck.length+initial.market[tier].length),[35,20,20]);
  for(const [tier,[minimum,maximum]] of [[2,4],[5,7],[8,10]].entries()){
    const cards=GUILD_CARDS.filter(card=>card.tier===tier);
    assert.ok(cards.some(card=>card.cost.quartz>0));
    assert.ok(cards.every(card=>sumGems(card.cost)>=minimum&&sumGems(card.cost)<=maximum));
  }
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

test('Affordability and payment use discounts without changing the card’s printed price',()=>{
  const state=createGuild(['Một','Hai'],'printed-price');
  const card=market(state,'ruby-0');
  const originalPrice=structuredClone(card.cost);
  fund(state,0,'jade',1);
  fund(state,0,'amber',1);
  state.players[0].discount.sapphire=1;
  assert.equal(quoteGuildCard(state.players[0],card).affordable,true);
  assert.equal(quoteGuildCard(state.players[1],card).affordable,false);
  const purchased=act(state,{type:'craft',id:card.id});
  assert.deepEqual(card.cost,originalPrice);
  assert.equal(card.cost.sapphire,1);
  assert.equal(purchased.last!.outflow.sapphire,0);
  assert.equal(sumGems(purchased.last!.outflow),2);
});

test('Reservation refills the slot, locks a deposit and applies it plus prior discounts at purchase',()=>{
  const initial=createGuild(['Một','Hai'],'hold');
  const card=market(initial,'ruby-0');
  fund(initial,0,'jade',1);
  fund(initial,0,'amber',1);
  initial.players[0].discount.sapphire=1;
  const before=initial.market[0].length;
  let state=act(initial,{type:'reserve',id:card.id,deposit:'jade'});
  assert.equal(state.market[0].length,before);
  assert.equal(state.market[0].includes(card.id),false);
  assert.equal(bagSize(state.players[0]),2);
  assert.ok(applyGuildAction(state,{type:'craft',id:card.id},state.turn).error);
  state=act(state,{type:'mine',gems:['jade','sapphire','quartz']});
  const quote=quoteGuildCard(state.players[0],card);
  assert.equal(quote.payment.jade,0);
  assert.equal(quote.payment.sapphire,0);
  assert.equal(quote.credit,'jade');
  state=act(state,{type:'craft',id:card.id});
  assert.equal(state.players[0].held,null);
  assert.equal(state.players[0].points,card.points);
  assert.equal(state.players[0].discount.ruby,1);
  assert.equal(state.last!.outflow.jade,1);
  assert.ok(state.players[0].cards.includes(card.id));
});

test('An unmatched deposit comes back and the player may trade even with a full bag',()=>{
  const initial=createGuild(['Một','Hai'],'refund');
  const card=market(initial,'ruby-0');
  for(const [gem,count] of [['ruby',1],['jade',3],['sapphire',4]] as const)fund(initial,0,gem,count);
  assert.equal(bagSize(initial.players[0]),BAG_LIMIT);
  let state=act(initial,{type:'trade',give:'sapphire',take:'amber'});
  state=act(state,{type:'mine',gems:['jade','sapphire','quartz']});
  state=act(state,{type:'reserve',id:card.id,deposit:'ruby'});
  state=act(state,{type:'mine',gems:['sapphire','amber','quartz']});
  state=act(state,{type:'craft',id:card.id});
  assert.equal(state.players[0].gems.ruby,1);
  assert.equal(state.players[0].held,null);
});

test('Thirteen points do not start the final round',()=>{
  const state=createGuild(['Một','Hai'],'old-target');
  const card=market(state,'ruby-2');
  state.players[0].points=12;
  for(const gem of GEM_IDS)fund(state,0,gem,card.cost[gem]);
  const result=act(state,{type:'craft',id:card.id});
  assert.equal(result.players[0].points,13);
  assert.equal(result.finishAt,null);
  assert.deepEqual(result.winners,[]);
});

test('Sixteen points trigger the final round and rank after equal turns',()=>{
  assert.equal(GUILD_TARGET,16);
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
