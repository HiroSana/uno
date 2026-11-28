export const THEMES = [
  { id:'classic', label:'Ngọc lục bảo' },
  { id:'ember', label:'Than hồng' },
  { id:'violet', label:'Tím đêm' },
  { id:'glacier', label:'Băng lam' },
] as const;
export const CARD_SPEEDS = [
  { id:'compact', label:'Gọn', duration:440 },
  { id:'cinematic', label:'Điện ảnh', duration:640 },
  { id:'slow', label:'Chậm', duration:900 },
] as const;

export interface Preferences {
  sound:boolean;
  reducedMotion:boolean;
  colorSymbols:boolean;
  highContrast:boolean;
  theme:typeof THEMES[number]['id'];
  cardSpeed:typeof CARD_SPEEDS[number]['id'];
  effects:'fire'|'glow';
}
export interface History { played:number; won:number; best:number; lastIds:string[]; }
export function getCardTiming(speed:Preferences['cardSpeed']){
  const duration=CARD_SPEEDS.find(option=>option.id===speed)?.duration??640;
  return {duration, impact:Math.round(duration*.6)};
}
export function readPreferences():Preferences {
  const defaults:Preferences={sound:false,reducedMotion:typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches,colorSymbols:true,highContrast:false,theme:'classic',cardSpeed:'cinematic',effects:'fire'};
  try{
    const saved:Partial<Preferences>|null=JSON.parse(localStorage.getItem('boardgems.preferences.v1')||'null');
    return {
      sound:typeof saved?.sound==='boolean'?saved.sound:defaults.sound,
      reducedMotion:typeof saved?.reducedMotion==='boolean'?saved.reducedMotion:defaults.reducedMotion,
      colorSymbols:typeof saved?.colorSymbols==='boolean'?saved.colorSymbols:defaults.colorSymbols,
      highContrast:typeof saved?.highContrast==='boolean'?saved.highContrast:defaults.highContrast,
      theme:THEMES.find(option=>option.id===saved?.theme)?.id??defaults.theme,
      cardSpeed:CARD_SPEEDS.find(option=>option.id===saved?.cardSpeed)?.id??defaults.cardSpeed,
      effects:saved?.effects==='glow'?'glow':defaults.effects,
    };
  }catch{return defaults;}
}
export function readHistory():History {
  try{return {played:0,won:0,best:0,lastIds:[],...JSON.parse(localStorage.getItem('boardgems.history.v1')||'{}')};}catch{return {played:0,won:0,best:0,lastIds:[]};}
}
