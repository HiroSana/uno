export const GUILD_ID='gem-guild';
export const GUILD_TITLE='Thương Hội Đá Quý';
export const GUILD_TARGET=16;
export const BAG_LIMIT=8;
export const REBATE_LIMIT=3;
export const GEM_SUPPLY=7;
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
  {id:'quartz',name:'Thạch anh trắng',symbol:'◇',color:'#e6f6ff'},
] as const;
export type Gem=typeof GEMS[number]['id'];
export type Gems=Record<Gem,number>;
export const ENERGY={id:'energy',name:'Đá Năng Lượng',symbol:'ϟ',color:'#d7a6ff'} as const;
export const STONES=[...GEMS,ENERGY] as const;
export type StoneId=typeof STONES[number]['id'];
export type Wallet=Record<StoneId,number>;
export const GEM_IDS=GEMS.map(gem=>gem.id);
export const emptyGems=():Gems=>({ruby:0,jade:0,sapphire:0,amber:0,quartz:0});
export const emptyWallet=():Wallet=>({...emptyGems(),energy:0});
export const sumGems=(gems:Gems)=>GEMS.reduce((total,{id})=>total+gems[id],0);

const groups=[
  ['Khuyên Hồng Sương','Dấu Son','Trâm Hoa Lửa','Ấn Triều Đỏ','Cài Áo Phượng Hồng','Vòng Lựu Chín','Ngai Lửa Non','Vương Miện Rạng Đông','Bảo Ấn Hồng Nhật','Nhẫn Gạch Son','Khuy Áo Đốm Lửa','Mặt San Hô Đỏ','Vòng Cánh Phượng','Dây Chuyền Lửa Hồng','Thiên Quan Xích Vũ'],
  ['Vòng Lá Non','Mặt Ngọc Rêu','Trâm Thềm Xanh','Ấn Rừng Mưa','Trâm Mạch Ngọc','Thẻ Hiệu Trúc Xanh','Ngọc Đài Lục','Vương Miện Ngàn Lá','Ngọc Trượng Mùa Mưa','Nhẫn Gân Lá','Khuyên Mầm Xanh','Khuy Vỏ Trúc','Vòng Diệp Vũ','Chuỗi Ngọc Tán Rừng','Bảo Bình Lục Vân'],
  ['Khuyên Sóng Nhỏ','Mặt Biển Đêm','Trâm Lam Vũ','Ấn Mạch Nguồn','Vòng Sóng Bạc','Mặt Lam Tinh','Đài Trăng Lam','Vương Miện Thủy Triều','Thiên Bàn Biển Sâu','Nhẫn Sương Lam','Khuy Áo Sông Xanh','Mặt Giọt Triều','Vòng Bọt Biển','Dây Chuyền Hải Lưu','Bảo Trượng Đáy Biển'],
  ['Khuyên Nắng Mật','Mặt Ong Vàng','Trâm Hổ Phách','Ấn Hoàng Hôn','Vòng Mật Rừng','Mặt Trời Hạ','Đài Nắng Rót','Vương Miện Mùa Vàng','Bảo Trượng Bình Minh','Nhẫn Tia Nắng','Khuy Giọt Mật','Mặt Chồi Vàng','Vòng Rơm Óng','Dây Chuyền Hạ Chí','Thiên Ấn Mùa Gặt'],
  ['Khuyên Sương Mai','Nhẫn Băng Sớm','Trâm Tuyết Rơi','Ấn Pha Lê','Cài Áo Sao Băng','Mặt Gương Trắng','Đài Tuyết Ngà','Vương Miện Bạch Quang','Bảo Ấn Nguyệt Tinh','Vòng Mây Mỏng','Khuy Bạc Sương','Mặt Hạt Tuyết','Chuỗi Ngọc Bạch','Dây Chuyền Trăng Tuyết','Bảo Trượng Tinh Sương'],
];
// Each price rotates across the other four colors, keeping comparable paths for all five workshops.
const recipes=[
  {tier:0,points:0,rebate:1,price:[1,1,1,0]}, {tier:0,points:0,rebate:1,price:[0,2,0,0]}, {tier:0,points:1,rebate:1,price:[0,1,0,2]},
  {tier:1,points:1,rebate:1,price:[2,0,2,1]}, {tier:1,points:2,rebate:1,price:[0,3,2,1]}, {tier:1,points:2,rebate:2,price:[2,2,0,3]},
  {tier:2,points:3,rebate:1,price:[0,3,3,2]}, {tier:2,points:4,rebate:1,price:[4,0,2,3]}, {tier:2,points:5,rebate:2,price:[4,3,0,3]},
  {tier:0,points:0,rebate:1,price:[2,0,0,0]}, {tier:0,points:0,rebate:1,price:[0,0,1,1]}, {tier:0,points:0,rebate:1,price:[0,1,1,1]}, {tier:0,points:1,rebate:1,price:[1,0,0,3]},
  {tier:1,points:2,rebate:1,price:[2,1,2,1]}, {tier:2,points:4,rebate:2,price:[2,2,2,3]},
] as const;
export interface GuildCard {id:string;name:string;gem:Gem;tier:0|1|2;points:number;rebate:number;cost:Gems;}
export const GUILD_CARDS:GuildCard[]=GEM_IDS.flatMap((gem,group)=>groups[group].map((name,index)=>{
  const cost=emptyGems();
  const {tier,points,rebate,price}=recipes[index];
  price.forEach((amount,offset)=>{cost[GEM_IDS[(group+offset+1)%GEM_IDS.length]]=amount;});
  return {id:`${gem}-${index}`,name,gem,cost,tier,points,rebate};
}));
export const CARD_BY_ID=new Map(GUILD_CARDS.map(card=>[card.id,card]));
export const GUILD_RULES=[
  `Mỗi lượt thực hiện một hành động. Khi lấy đá, chọn đúng một cách: 3 viên thường khác màu, 2 viên thường cùng màu hoặc 1 viên Đá Năng Lượng. Túi tối đa ${BAG_LIMIT} viên, tính cả đá đặt cọc.`,
  `Kho có ${GEM_SUPPLY} viên cho mỗi màu thường, gồm cả Thạch anh trắng, và ${ENERGY_SUPPLY} viên Đá Năng Lượng ở chồng riêng. Chỉ lấy khi kho đủ đá và túi đủ chỗ.`,
  'Đặt cọc một viên thường để giữ riêng một thẻ. Viên cọc sẽ thanh toán nếu còn thiếu đúng màu, hoặc về lại túi khi bạn mua thẻ đã giữ.',
  'Chợ hiện giá gốc. Khi mua, hệ thống trừ giảm giá và cọc, dùng đá đúng màu trước rồi dùng Đá Năng Lượng để bù phần còn thiếu. Mỗi màu giảm tối đa 3 viên.',
  'Chợ có 35 mẫu Thủ công, 20 mẫu Tinh xảo và 20 mẫu Kiệt tác. Thủ công giúp tích giảm giá. Tinh xảo cần nhiều đá hơn và Kiệt tác cho nhiều điểm nhất.',
  'Có thể đổi một viên trong túi lấy một viên khác màu từ kho. Nếu không muốn đi, chọn qua lượt.',
  `Khi một người đạt ${GUILD_TARGET} điểm, chơi hết vòng để mọi người có cùng số lượt. Điểm cao nhất thắng. Nếu bằng điểm, hội có nhiều màu giảm giá hơn thắng. Hai hội vẫn bằng nhau sẽ đồng hạng.`,
  'Bàn cũng kết thúc khi hết thẻ hoặc khi tất cả lần lượt qua lượt.',
];
