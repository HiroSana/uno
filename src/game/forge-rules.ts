import type { CardFace, ForgeMode } from './types.ts';

export const FORGE_VARIANTS:Record<ForgeMode,{
  name:string; color:string; limit:number; target:number; turnsPerSeat:number;
  residualHeat:number; bankCooling:number; bonusThreshold:number|null;
}> = {
  'forge-workshop': { name:'Lò Xưởng', color:'#ecad71', limit:10, target:12, turnsPerSeat:10, residualHeat:0, bankCooling:1, bonusThreshold:null },
  'forge-overheat': { name:'Quá Nhiệt', color:'#f17b59', limit:7, target:10, turnsPerSeat:8, residualHeat:2, bankCooling:1, bonusThreshold:null },
  'forge-night': { name:'Ca Đêm', color:'#b4a2ec', limit:10, target:14, turnsPerSeat:11, residualHeat:0, bankCooling:2, bonusThreshold:4 },
};

export const FORGE_TOOLS = [
  { kind:'forge-hammer', name:'Búa sứ', symbol:'◆', color:'yellow', heat:1, gain:2, count:12 },
  { kind:'forge-coal', name:'Than hồng', symbol:'▲', color:'red', heat:2, gain:3, count:8 },
  { kind:'forge-mold', name:'Khuôn đôi', symbol:'✦', color:'purple', heat:3, gain:5, count:6 },
  { kind:'forge-fan', name:'Van gió', symbol:'≋', color:'teal', heat:-2, gain:1, count:6 },
  { kind:'forge-clay', name:'Đệm gốm', symbol:'◈', color:'orange', heat:-1, gain:2, count:4 },
] as const satisfies readonly {kind:string;name:string;symbol:string;color:CardFace['color'];heat:number;gain:number;count:number}[];

export const FORGE_HAND_LIMIT=6;
export const FORGE_DECK_SIZE=FORGE_TOOLS.reduce((count,tool)=>count+tool.count,0);
export const isForgeMode=(mode:string):mode is ForgeMode=>Object.hasOwn(FORGE_VARIANTS,mode);
export const forgeTool=(kind:string)=>FORGE_TOOLS.find(tool=>tool.kind===kind);

export function forgeRules(mode:ForgeMode):string[] {
  const variant=FORGE_VARIANTS[mode];
  return [
    `Mỗi người có 4 lá công cụ và dùng chung một lò. Lật sẵn một lá ở chồng đã dùng, không tính hiệu ứng. Mỗi lượt chọn đúng một việc: dùng công cụ, tiếp tế hoặc cất pha lê.`,
    `Công cụ cho pha lê chưa cất và đổi nhiệt lò. Chạm ${variant.limit} nhiệt thì lò nổ: chỉ người vừa dùng công cụ mất toàn bộ pha lê chưa cất của mình. Lò trở về ${variant.residualHeat} nhiệt.`,
    `Tiếp tế rút tối đa 2 lá, tối đa ${FORGE_HAND_LIMIT} lá trên tay, rồi hạ 1 nhiệt. Khi hết bài, xáo lại các lá đã dùng trừ lá trên cùng.`,
    `Cất chuyển toàn bộ pha lê đang giữ thành điểm an toàn rồi hạ ${variant.bankCooling} nhiệt.${variant.bonusThreshold===null?'':` Cất từ ${variant.bonusThreshold} pha lê cùng lúc được thưởng thêm 2 điểm.`}`,
    `Chạm ${variant.target} điểm đã cất thì thắng. Bàn có tổng cộng ${variant.turnsPerSeat} lượt nhân với số ghế ban đầu. Hết lượt, người cất nhiều nhất thắng; bằng điểm cao nhất thì hòa.`,
    ...FORGE_TOOLS.map(tool=>`${tool.name} · ${tool.heat>0?'+':''}${tool.heat} nhiệt, +${tool.gain} pha lê.`),
  ];
}
