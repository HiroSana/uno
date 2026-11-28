import { useState } from 'react';
import { CardArt } from './Card.tsx';
import { CinematicBurst } from './CinematicBurst.tsx';
import { Icon } from './Icon.tsx';
import { CARD_SPEEDS, THEMES, getCardTiming } from './preferences.ts';
import type { Preferences } from './preferences.ts';

export function TableCustomization({ preferences, onChange }: {
  preferences:Preferences;
  onChange:(patch:Partial<Preferences>)=>void;
}) {
  const [demo,setDemo]=useState(0);
  const moving=!preferences.reducedMotion;
  const {impact}=getCardTiming(preferences.cardSpeed);

  return (
    <div className="table-customization">
      <fieldset className="appearance-options">
        <legend>Giao diện</legend>
        <div className="theme-options">
          {THEMES.map(({id,label})=>(
            <label className="customization-choice" key={id}>
              <input type="radio" name="table-theme" checked={preferences.theme===id} onChange={()=>onChange({theme:id})}/>
              <span><span className="theme-swatch" data-palette={id} aria-hidden="true"><i/><i/></span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="appearance-options" disabled={!moving}>
        <legend>Nhịp lá bài</legend>
        <div className="motion-options">
          {CARD_SPEEDS.map(({id,label})=>(
            <label className="customization-choice" key={id}>
              <input type="radio" name="card-speed" checked={preferences.cardSpeed===id} onChange={()=>onChange({cardSpeed:id})}/>
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="appearance-options" disabled={!moving}>
        <legend>Hiệu ứng</legend>
        <div className="motion-options">
          <label className="customization-choice">
            <input type="radio" name="table-effects" checked={preferences.effects==='fire'} onChange={()=>onChange({effects:'fire'})}/>
            <span><Icon name="bolt" size={16}/> Rực lửa</span>
          </label>
          <label className="customization-choice">
            <input type="radio" name="table-effects" checked={preferences.effects==='glow'} onChange={()=>onChange({effects:'glow'})}/>
            <span><Icon name="spark" size={16}/> Ánh sáng</span>
          </label>
        </div>
      </fieldset>
      <div className="customization-demo">
        <div className="customization-demo-table" key={demo} aria-hidden="true">
          <div className={demo&&moving?'sample-card sample-launch':'sample-card'}><CardArt face={{color:'red',kind:'draw2'}} small/></div>
          {demo>0&&moving&&preferences.effects==='fire'&&<CinematicBurst amount={6} tint="#ff9b50" delay={impact}/>}
        </div>
        <button type="button" className="button outline" disabled={!moving} onClick={()=>setDemo(count=>count+1)}>
          <Icon name="play" size={16}/> Thử hoạt ảnh
        </button>
      </div>
    </div>
  );
}
