import { useLayoutEffect, useRef, useState } from 'react';
import type { CardFace, PlayerView } from '../game/types.ts';
import { CardArt, COLORS } from './Card.tsx';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';
import { sound } from './sound.ts';

type Combo = { base:number; added:number; total:number } | { discarded:number };
type Impact = {
  logId:number;
  cardId:string;
  side:PlayerView['side'];
  fromHand:boolean;
  previousFace:CardFace;
  power:number;
  tint:string;
  combo?:Combo;
};

export function DiscardPile({view,game,round,soundEnabled,reducedMotion}:{
  view:PlayerView;
  game:object|string|null;
  round:number;
  soundEnabled:boolean;
  reducedMotion:boolean;
}) {
  const prior=useRef<{view:PlayerView;game:typeof game;round:number}|null>(null);
  const [impact,setImpact]=useState<Impact|null>(null);

  useLayoutEffect(()=>{
    const before=prior.current;
    prior.current={view,game,round};
    if(!before||before.game!==game||before.round!==round){
      setImpact(null);
      return;
    }
    const lastSeen=before.view.logs.at(-1)?.id??0;
    const newLogs=view.logs.filter(entry=>entry.id>lastSeen);
    const played=newLogs.reverse().find(entry=>entry.kind==='play');
    if(!played)return;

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
    setImpact({
      logId:played.id,
      cardId:view.topCard.id,
      side:view.side,
      fromHand:played.player===view.me,
      previousFace:before.view.topCard.face,
      power,
      tint:power>=6?'#ff943e':COLORS[view.activeColor].hex,
      combo
    });
    sound(stacked||power>=6?'combo':'card',soundEnabled,reducedMotion?0:.145);
  },[view,game,round,soundEnabled,reducedMotion]);

  const landing=impact?.cardId===view.topCard.id&&impact.side===view.side?impact:null;
  const combo=landing?.combo;
  return (
    <div className="discard-pile">
      <span className="discard-shadow"/>
      {landing&&<div className="discard-underlay" key={landing.logId} aria-hidden="true"><CardArt face={landing.previousFace}/></div>}
      <div
        key={`${view.topCard.id}-${view.side}-${landing?.logId??'idle'}`}
        className={`top-card-motion${landing?' card-landing':''}${landing?.fromHand?' from-hand':''}${landing&&landing.power>=6?' heavy-impact':''}`}
      >
        <CardArt face={view.topCard.face}/>
      </div>
      {landing&&!reducedMotion&&<CinematicBurst key={`burst-${landing.logId}`} amount={landing.power} tint={landing.tint} delay={145}/>}
      {landing&&<div className={`card-impact${combo?' has-combo':''}`} key={`impact-${landing.logId}`} aria-hidden="true">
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
      <span className="pile-caption">LÁ TRÊN BÀN</span>
    </div>
  );
}
