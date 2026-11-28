import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Card, CardFace, PlayerView } from '../game/types.ts';
import { CardArt, COLORS } from './Card.tsx';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';
import { sound } from './sound.ts';

type Combo = { base:number; added:number; total:number } | { discarded:number };
export type CardPreview = {
  card: Card;
  previousFace: CardFace;
  revision: number;
  stack: number;
  impactDelay: number;
  x: number;
  y: number;
};
type Impact = {
  logId:number;
  cardId:string;
  side:PlayerView['side'];
  fromHand:boolean;
  previousFace:CardFace;
  power:number;
  tint:string;
  impactDelay:number;
  preview?:CardPreview;
  combo?:Combo;
};

function previewPower({card,stack}:CardPreview):number {
  if(card.face.kind==='number')return 2;
  const penalty=Number(card.face.kind.match(/(\d+)$/)?.[1])||0;
  return Math.max(5,stack+penalty);
}

export function DiscardPile({view,game,round,soundEnabled,reducedMotion,preview,impactDelay,caption='LÁ TRÊN BÀN'}:{
  view:PlayerView;
  game:object|string|null;
  round:number;
  soundEnabled:boolean;
  reducedMotion:boolean;
  preview?:CardPreview;
  impactDelay:number;
  caption?:string;
}) {
  const prior=useRef<{view:PlayerView;game:typeof game;round:number;preview?:CardPreview}|null>(null);
  const [impact,setImpact]=useState<Impact|null>(null);

  useLayoutEffect(()=>{
    const before=prior.current;
    prior.current={view,game,round,preview};
    if(!before||before.game!==game||before.round!==round){
      setImpact(null);
      return;
    }
    if(preview&&preview!==before.preview){
      sound(previewPower(preview)>=6?'combo':'card',soundEnabled,reducedMotion?0:preview.impactDelay/1000);
    }
    const lastSeen=before.view.logs.at(-1)?.id??0;
    const newLogs=view.logs.filter(entry=>entry.id>lastSeen);
    const played=newLogs.reverse().find(entry=>entry.kind==='play');
    if(!played){
      if(before.preview&&!preview&&view.topCard.id!==before.preview.card.id)setImpact(null);
      return;
    }

    let combo:Combo|undefined;
    const pending=view.pending;
    if(pending?.kind==='stack'&&pending.offender===played.player&&pending.lastAmount&&pending.amount){
      combo={base:pending.amount-pending.lastAmount,added:pending.lastAmount,total:pending.amount};
    }else if(played.card?.kind==='discard-all'){
      const discarded=newLogs.find(entry=>entry.id===played.id-1&&entry.kind==='discard-all')?.count;
      if(discarded)combo={discarded};
    }
    const power=combo?('total' in combo?combo.total:Math.max(6,combo.discarded)):played.card?.kind==='number'?2:5;
    const stacked=combo&&'total' in combo&&combo.base>0;
    const confirmedPreview=played.player===view.me&&before.preview?.card.id===view.topCard.id?before.preview:undefined;
    setImpact({
      logId:played.id,
      cardId:view.topCard.id,
      side:view.side,
      fromHand:played.player===view.me,
      previousFace:before.view.topCard.face,
      power,
      tint:power>=6?'#ff943e':COLORS[view.activeColor].hex,
      impactDelay,
      preview:confirmedPreview,
      combo
    });
    if(!confirmedPreview)sound(stacked||power>=6?'combo':'card',soundEnabled,reducedMotion?0:impactDelay/1000);
  },[view,game,round,soundEnabled,reducedMotion,preview,impactDelay]);

  const landing=impact?.cardId===view.topCard.id&&impact.side===view.side?impact:null;
  const previous=prior.current;
  const settling=previous?.game===game&&previous.round===round&&previous.preview?.card.id===view.topCard.id
    ?previous.preview:undefined;
  const flight=preview??landing?.preview??settling;
  const face=preview?.card.face??view.topCard.face;
  const previousFace=flight?.previousFace??landing?.previousFace;
  const power=flight?previewPower(flight):landing?.power??0;
  const tint=flight?(power>=6?'#ff943e':COLORS[flight.card.face.color].hex):landing?.tint??'#ffbb66';
  const flightKey=flight?`flight-${flight.revision}-${flight.card.id}`:landing?`play-${landing.logId}`:`idle-${view.topCard.id}-${view.side}`;
  const combo=preview?undefined:landing?.combo;
  return (
    <div className="discard-pile">
      <span className="discard-shadow"/>
      {previousFace&&<div className="discard-underlay" key={flightKey} aria-hidden="true"><CardArt face={previousFace}/></div>}
      <div
        key={`card-${flightKey}`}
        className={`top-card-motion${flight||landing?' card-landing':''}${flight||landing?.fromHand?' from-hand':''}${power>=6?' heavy-impact':''}${flight?' launched-card':''}`}
        style={flight?{'--flight-x':`${flight.x}px`,'--flight-y':`${flight.y}px`} as CSSProperties:undefined}
      >
        <CardArt face={face}/>
      </div>
      {power>0&&!reducedMotion&&<CinematicBurst key={`burst-${flightKey}`} amount={power} tint={tint} delay={flight?.impactDelay??landing?.impactDelay??impactDelay}/>}
      {power>0&&<div className={`card-impact${combo?' has-combo':''}${landing?.preview&&!preview?' confirmed-flight':''}`} key={`impact-${flightKey}`} aria-hidden="true">
        <span className="card-impact-ring"/>
        {combo&&<span className="card-combo">
          <Icon name="bolt" size={15}/>
          {'total' in combo
            ? combo.base>0
              ? <><span>+{combo.base} + {combo.added}</span><strong>= +{combo.total}</strong></>
              : <strong>+{combo.total} lá phạt</strong>
            : <strong>Bỏ thêm {combo.discarded} lá</strong>}
        </span>}
      </div>}
      <span className={`pile-caption${preview?' pending-caption':''}`}>{preview?'ĐANG XÁC NHẬN':caption}</span>
    </div>
  );
}
