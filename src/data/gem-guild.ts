export const GUILD_ID='gem-guild';
export const GUILD_TITLE='Thương Hội Đá Quý';
export const GUILD_TARGET=10;
export const BAG_LIMIT=8;
export const REBATE_LIMIT=3;
export const GEMS=[
  {id:'ruby',name:'Hồng ngọc',symbol:'◆',color:'#ff7188'},
  {id:'jade',name:'Ngọc lục',symbol:'⬢',color:'#80efb7'},
  {id:'sapphire',name:'Lam ngọc',symbol:'✦',color:'#83caff'},
  {id:'amber',name:'Hổ phách',symbol:'●',color:'#ffc573'},
] as const;
export type Gem=typeof GEMS[number]['id'];
export type Gems=Record<Gem,number>;
export const GEM_IDS=GEMS.map(gem=>gem.id);
export const emptyGems=():Gems=>({ruby:0,jade:0,sapphire:0,amber:0});
export const sumGems=(gems:Gems)=>GEMS.reduce((total,{id})=>total+gems[id],0);
export const ROUTES=GEM_IDS.map((first,index)=>[first,GEM_IDS[(index+1)%GEM_IDS.length]] as const);

const groups=[
  ['Khuyên Hồng Sương','Dấu Son','Trâm Hoa Lửa','Ấn Triều Đỏ','Ngai Lửa Non','Vương Miện Rạng Đông'],
  ['Vòng Lá Non','Mặt Ngọc Rêu','Trâm Thềm Xanh','Ấn Rừng Mưa','Ngọc Đài Lục','Vương Miện Ngàn Lá'],
  ['Khuyên Sóng Nhỏ','Mặt Biển Đêm','Trâm Lam Vũ','Ấn Mạch Nguồn','Đài Trăng Lam','Vương Miện Thủy Triều'],
  ['Khuyên Nắng Mật','Mặt Ong Vàng','Trâm Hổ Phách','Ấn Hoàng Hôn','Đài Nắng Rót','Vương Miện Mùa Vàng'],
];
const costs=[[1,1,0],[2,1,0],[1,0,2],[2,2,1],[1,3,2],[3,2,2]];
export interface GuildCard {id:string;name:string;gem:Gem;tier:0|1;points:number;rebate:number;cost:Gems;}
export const GUILD_CARDS:GuildCard[]=GEM_IDS.flatMap((gem,group)=>groups[group].map((name,index)=>{
  const cost=emptyGems();
  costs[index].forEach((amount,offset)=>{cost[GEM_IDS[(group+offset+1)%GEM_IDS.length]]=amount;});
  return {id:`${gem}-${index}`,name,gem,cost,tier:index<3?0:1,points:[1,1,1,2,3,4][index],rebate:index===5?2:1};
}));
export const CARD_BY_ID=new Map(GUILD_CARDS.map(card=>[card.id,card]));
export const GUILD_RULES=[
  'Mỗi lượt thực hiện một hành động. Khai thác theo tuyến lấy tối đa một viên mỗi màu trên tuyến. Túi chứa tối đa 8 viên, tính cả viên đặt cọc.',
  'Đặt cọc một viên để giữ riêng một thẻ. Viên cọc sẽ thanh toán nếu còn thiếu đúng màu, hoặc về lại túi khi bạn mua thẻ đã giữ.',
  'Mua thẻ bằng số đá còn thiếu sau khi trừ giảm giá. Thẻ mua xong cộng điểm và giảm chi phí cùng màu cho các lần sau. Mỗi màu giảm tối đa 3 viên.',
  'Có thể đổi một viên trong túi lấy một viên khác màu từ kho. Nếu không muốn đi, chọn qua lượt.',
  'Khi một người đạt 10 điểm, chơi hết vòng để mọi người có cùng số lượt. Điểm cao nhất thắng. Nếu bằng điểm, hội có nhiều màu giảm giá hơn thắng. Hai hội vẫn bằng nhau sẽ đồng hạng.',
  'Bàn cũng kết thúc khi hết thẻ hoặc khi tất cả lần lượt qua lượt.',
];
