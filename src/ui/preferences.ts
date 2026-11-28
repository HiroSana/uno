export interface Preferences { sound:boolean; reducedMotion:boolean; colorSymbols:boolean; highContrast:boolean; }
export interface History { played:number; won:number; best:number; lastIds:string[]; }
export function readPreferences():Preferences {
  const defaults={sound:false,reducedMotion:typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches,colorSymbols:true,highContrast:false};
  try{return {...defaults,...JSON.parse(localStorage.getItem('boardgems.preferences.v1')||'{}')};}catch{return defaults;}
}
export function readHistory():History {
  try{return {played:0,won:0,best:0,lastIds:[],...JSON.parse(localStorage.getItem('boardgems.history.v1')||'{}')};}catch{return {played:0,won:0,best:0,lastIds:[]};}
}
