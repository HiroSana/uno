import type { CardFace } from '../game/types.ts';
import { forgeTool } from '../game/forge-rules.ts';

export const COLORS:Record<string,{name:string;symbol:string;hex:string}> = {
  red:{name:'Đỏ',symbol:'●',hex:'#f05b52'},yellow:{name:'Vàng',symbol:'◆',hex:'#f4c64e'},
  green:{name:'Xanh lá',symbol:'▲',hex:'#57be96'},blue:{name:'Xanh dương',symbol:'■',hex:'#559be9'},
  pink:{name:'Hồng',symbol:'✿',hex:'#ed70af'},teal:{name:'Xanh ngọc',symbol:'✚',hex:'#45c8bd'},
  orange:{name:'Cam',symbol:'⬟',hex:'#f2964c'},purple:{name:'Tím',symbol:'★',hex:'#a181e3'},
  wild:{name:'Đa màu',symbol:'✦',hex:'#162b39'},
};
export const KIND_NAMES:Record<string,string> = {
  number:'Số',skip:'Mất lượt',reverse:'Đổi chiều',draw2:'Rút 2',wild:'Đổi màu',wild4:'Đổi màu +4',
  'draw-2':'Rút 2','wild-draw-4':'Đổi màu +4','skip-two':'Bỏ qua 2 người',skip2:'Bỏ qua 2 người',
  'target-draw2':'Chọn người rút 2','targeted-draw2':'Chọn người rút 2','target-draw-2':'Chọn người rút 2',
  targeted2:'Chọn người rút 2',
  'swap':'Đổi tay bài','forced-swap':'Đổi tay bài','draw4':'Rút 4',
  draw1:'Rút 1',draw5:'Rút 5',flip:'Lật mặt',wild2:'Đổi màu +2','skip-all':'Bỏ qua tất cả',
  'skip-everyone':'Bỏ qua tất cả','wild-color':'Rút đến màu','wild-draw-color':'Rút đến màu',
  'draw-color':'Rút đến màu','discard-all':'Bỏ hết cùng màu','draw6':'Rút 6','draw10':'Rút 10',
  'wild-reverse4':'Đổi chiều +4','wild-reverse-draw4':'Đổi chiều +4','wild6':'Đổi màu +6','wild10':'Đổi màu +10',
  roulette:'Vòng quay màu','wild-roulette':'Vòng quay màu',
  'flex-draw2':'Rút 2 / Flex: tất cả rút 1','flex-skip':'Mất lượt / Flex: bỏ qua tất cả',
  'flex-reverse':'Đổi chiều / Flex: đổi chiều và bỏ lượt','flex-target2':'Đổi màu / Flex: chọn người rút 2',
  'flex-wild4':'Wild +4 / Flex: chọn người rút 4','flex-all2':'Đổi màu / Flex: tất cả rút 2','wild-flip':'Đổi màu và lật Power',
};
export function faceLabel(face:CardFace) {
  const tool=forgeTool(face.kind);
  if(tool)return `${tool.name} · ${tool.heat>0?'+':''}${tool.heat} nhiệt · +${tool.gain} pha lê`;
  const main = `${face.kind==='number'?face.value:KIND_NAMES[face.kind]||face.kind}${face.color!=='wild'?` · ${COLORS[face.color]?.name||face.color}`:''}`;
  const secondary = face.altColor ? ` · Màu phụ Flex: ${COLORS[face.altColor]?.name||face.altColor}; lượt sau theo màu chính` : '';
  const power = face.powerFlip ? ' · Bắt buộc đảo trạng thái Power khi đánh' : '';
  return main + secondary + power;
}
export function cardMark(face:CardFace) {
  const marks:Record<string,string>={skip:'⊘',reverse:'⇄',draw2:'+2',wild:'✦',wild4:'+4',skip2:'⊘²','skip-two':'⊘²',draw4:'+4','target-draw2':'⌖+2','targeted-draw2':'⌖+2','target-draw-2':'⌖+2',swap:'⇆','forced-swap':'⇆',draw1:'+1',draw5:'+5',flip:'⇅',wild2:'+2','skip-all':'⊘∞','skip-everyone':'⊘∞','wild-color':'✦+','wild-draw-color':'✦+','draw-color':'✦+','discard-all':'≋',draw6:'+6',draw10:'+10','wild-reverse4':'⇄+4','wild-reverse-draw4':'⇄+4',wild6:'+6',wild10:'+10',roulette:'◉','wild-roulette':'◉'};
  const flexMarks:Record<string,string>={'flex-draw2':'+2','flex-skip':'⊘','flex-reverse':'⇄','flex-target2':'⌖+2','flex-wild4':'+4','flex-all2':'∞+2','wild-flip':'✦⇅'};
  return face.kind==='number'?String(face.value):face.kind==='targeted2'?'⌖+2':flexMarks[face.kind]||marks[face.kind]||'✦';
}
export function CardArt({face,back=false,small=false,large=false,className=''}:{face?:CardFace;back?:boolean;small?:boolean;large?:boolean;className?:string}) {
  if(back||!face) return <div className={`playing-card card-back ${small?'small':''} ${large?'large':''} ${className}`} aria-label="Lá úp"><div className="card-back-frame"><span className="back-gem">◇</span><b>board<br/>gems</b><span className="back-spark">✦</span></div></div>;
  const col=COLORS[face.color]||COLORS.wild;
  const tool=forgeTool(face.kind);
  if(tool)return <div className={`playing-card forge-tool-face ${small?'small':''} ${large?'large':''} ${className}`} style={{'--tool-color':col.hex} as React.CSSProperties} role="img" aria-label={faceLabel(face)}>
    <span className="forge-card-heat">{tool.heat>0?'+':''}{tool.heat}°</span>
    <strong aria-hidden="true">{tool.symbol}</strong>
    <span className="forge-card-name">{tool.name}</span>
    <span className="forge-card-gain">+{tool.gain} ◆</span>
  </div>;
  const mark=cardMark(face);
  return <div className={`playing-card color-${face.color} kind-${face.kind} ${small?'small':''} ${large?'large':''} ${className}`} style={{'--card-color':col.hex} as React.CSSProperties} role="img" aria-label={faceLabel(face)}>
    <div className="card-corner top"><b>{mark}</b><span>{col.symbol}</span></div>
    <div className="card-ellipse">{face.color==='wild'&&<span className="wild-quadrants"><i/><i/><i/><i/></span>}<strong className={mark.length>2?'compact-mark':''}>{mark}</strong></div>
    <div className="card-corner bottom"><b>{mark}</b><span>{col.symbol}</span></div>
    {face.altColor&&<span className="alt-color" style={{background:COLORS[face.altColor].hex}}>{COLORS[face.altColor].symbol}</span>}
    {face.powerFlip&&<span className="power-flip-mark" title="Lật trạng thái Power khi đánh">⇅</span>}
    {face.kind.startsWith('flex-')&&<span className="flex-badge">FLEX</span>}
  </div>;
}
