export const GUILD_ID='gem-guild';
export const GUILD_TITLE='Thương Hội Đá Quý';
export const GUILD_TARGET=13;
export const BAG_LIMIT=8;
export const REBATE_LIMIT=3;
export const MINE_LIMIT=2;
export const ENERGY_SUPPLY=3;
export const GUILD_TIERS=[
  {id:0,name:'Thủ công',slots:4,focus:'Xây giảm giá'},
  {id:1,name:'Tinh xảo',slots:3,focus:'Giảm giá và điểm'},
  {id:2,name:'Kiệt tác',slots:2,focus:'Nhiều điểm nhất'},
] as const;
export const GEMS=[
  {id:'ruby',name:'Hồng ngọc',symbol:'◆',color:'#ff7188'},
  {id:'jade',name:'Ngọc lục',symbol:'⬢',color:'#80efb7'},
  {id:'sapphire',name:'Lam ngọc',symbol:'✦',color:'#83caff'},
  {id:'amber',name:'Hổ phách',symbol:'●',color:'#ffc573'},
] as const;
export type Gem=typeof GEMS[number]['id'];
export type Gems=Record<Gem,number>;
export const ENERGY={id:'energy',name:'Đá Năng Lượng',symbol:'ϟ',color:'#d7a6ff'} as const;
export const STONES=[...GEMS,ENERGY] as const;
export type StoneId=typeof STONES[number]['id'];
export type Wallet=Record<StoneId,number>;
export const GEM_IDS=GEMS.map(gem=>gem.id);
export const GEM_PAIRS=GEM_IDS.flatMap((first,index)=>GEM_IDS.slice(index+1).map(second=>[first,second] as const));
export const emptyGems=():Gems=>({ruby:0,jade:0,sapphire:0,amber:0});
export const emptyWallet=():Wallet=>({...emptyGems(),energy:0});
export const sumGems=(gems:Gems)=>GEMS.reduce((total,{id})=>total+gems[id],0);

const groups=[
  ['Khuyên Hồng Sương','Dấu Son','Trâm Hoa Lửa','Ấn Triều Đỏ','Cài Áo Phượng Hồng','Vòng Lựu Chín','Ngai Lửa Non','Vương Miện Rạng Đông','Bảo Ấn Hồng Nhật'],
  ['Vòng Lá Non','Mặt Ngọc Rêu','Trâm Thềm Xanh','Ấn Rừng Mưa','Trâm Mạch Ngọc','Thẻ Hiệu Trúc Xanh','Ngọc Đài Lục','Vương Miện Ngàn Lá','Ngọc Trượng Mùa Mưa'],
  ['Khuyên Sóng Nhỏ','Mặt Biển Đêm','Trâm Lam Vũ','Ấn Mạch Nguồn','Vòng Sóng Bạc','Mặt Lam Tinh','Đài Trăng Lam','Vương Miện Thủy Triều','Thiên Bàn Biển Sâu'],
  ['Khuyên Nắng Mật','Mặt Ong Vàng','Trâm Hổ Phách','Ấn Hoàng Hôn','Vòng Mật Rừng','Mặt Trời Hạ','Đài Nắng Rót','Vương Miện Mùa Vàng','Bảo Trượng Bình Minh'],
];
const costs=[[1,1,0],[2,1,0],[1,0,2],[2,2,0],[1,3,1],[3,2,1],[1,3,3],[3,4,1],[4,2,3]];
export interface GuildCard {id:string;name:string;gem:Gem;tier:0|1|2;points:number;rebate:number;cost:Gems;}
export const GUILD_CARDS:GuildCard[]=GEM_IDS.flatMap((gem,group)=>groups[group].map((name,index)=>{
  const cost=emptyGems();
  costs[index].forEach((amount,offset)=>{cost[GEM_IDS[(group+offset+1)%GEM_IDS.length]]=amount;});
  return {id:`${gem}-${index}`,name,gem,cost,tier:index<3?0:index<6?1:2,points:[0,0,1,1,2,2,3,4,5][index],rebate:index===5||index===8?2:1};
}));
export const CARD_BY_ID=new Map(GUILD_CARDS.map(card=>[card.id,card]));
export const GUILD_RULES=[
  `Mỗi lượt thực hiện một hành động. Khi lấy đá, chọn tối đa ${MINE_LIMIT} màu thường còn trong kho và lấy một viên mỗi màu. Túi chứa tối đa ${BAG_LIMIT} viên, tính cả viên đặt cọc và Đá Năng Lượng.`,
  'Đặt cọc một viên thường để giữ riêng một thẻ. Viên cọc sẽ thanh toán nếu còn thiếu đúng màu, hoặc về lại túi khi bạn mua thẻ đã giữ.',
  'Mua thẻ bằng số đá còn thiếu sau khi trừ giảm giá. Thẻ mua xong cộng điểm và giảm chi phí cùng màu cho các lần sau. Mỗi màu giảm tối đa 3 viên.',
  `Đổi hai viên thường khác màu trong túi để lấy một Đá Năng Lượng. Kho có ${ENERGY_SUPPLY} viên. Khi mua, hệ thống dùng đá đúng màu trước, rồi dùng mỗi viên năng lượng để bù một viên còn thiếu.`,
  'Chợ có ba tầng mở cùng lúc. Thẻ Thủ công giúp tích giảm giá. Tinh xảo có giá và điểm cao hơn. Kiệt tác cho nhiều điểm nhất.',
  'Có thể đổi một viên trong túi lấy một viên khác màu từ kho. Nếu không muốn đi, chọn qua lượt.',
  `Khi một người đạt ${GUILD_TARGET} điểm, chơi hết vòng để mọi người có cùng số lượt. Điểm cao nhất thắng. Nếu bằng điểm, hội có nhiều màu giảm giá hơn thắng. Hai hội vẫn bằng nhau sẽ đồng hạng.`,
  'Bàn cũng kết thúc khi hết thẻ hoặc khi tất cả lần lượt qua lượt.',
];
