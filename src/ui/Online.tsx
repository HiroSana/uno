import {useEffect,useState} from 'react';
import {Icon} from './Icon.tsx';
import {CinematicBurst} from './CinematicBurst.tsx';
import {PRESETS,getPreset} from '../data/presets.ts';
import { FUSE_CATS, FUSE_TITLE } from '../data/fuse-cats.ts';
import { GUILD_ID, GUILD_TITLE } from '../data/gem-guild.ts';
import {RoomClient,readRoomCredentials,roomEnded} from './room-client.ts';
import type {RoomError} from './room-client.ts';
import type {RoomMode, RoomSnapshot} from '../server/types.ts';
import type {GameMode} from '../game/types.ts';

export function OnlineSetup({onConnect,onEnded,defaultMode}:{onConnect:(client:RoomClient)=>void;onEnded:(error:RoomError)=>void;defaultMode:RoomMode}){
  const invited=(new URLSearchParams(location.search).get('room')||'').trim().toUpperCase();
  const [tab,setTab]=useState<'create'|'join'>(invited?'join':'create');
  const [name,setName]=useState(readRoomCredentials()?.name||'');
  const [code,setCode]=useState(invited);
  const [mode,setMode]=useState<RoomMode>(defaultMode);
  const fixedTitle=defaultMode===GUILD_ID?GUILD_TITLE:defaultMode===FUSE_CATS?FUSE_TITLE:null;
  const [busy,setBusy]=useState(()=>Boolean(invited&&readRoomCredentials(invited)));
  const [error,setError]=useState('');
  useEffect(()=>{
    const credentials=invited?readRoomCredentials(invited):null;
    if(!credentials)return;
    let active=true;
    const client=new RoomClient(credentials);
    void client.sync().then(()=>{
      if(active)onConnect(client);
    }).catch(error=>{
      if(!active)return;
      if(roomEnded(error))onEnded(error);
      else setError(error instanceof Error?error.message:'Chưa kết nối được.');
    }).finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;};
  },[invited]);
  async function enter(){
    if(!name.trim()){setError('Đặt một tên trên bàn trước nhé.');return;}
    setBusy(true);setError('');
    try{onConnect(tab==='create'?await RoomClient.create(name.trim(),mode):await RoomClient.join(code,name.trim()));}
    catch(e){if(roomEnded(e))onEnded(e);else setError(e instanceof Error?e.message:'Chưa kết nối được. Bạn có thể thử lại.');}
    finally{setBusy(false);}
  }
  async function reconnect(){
    const c=readRoomCredentials(invited||undefined);if(!c)return;setBusy(true);setError('');
    try{const client=new RoomClient(c);await client.sync();onConnect(client);}catch(e){if(roomEnded(e))onEnded(e);else setError(e instanceof Error?e.message:'Chưa kết nối được.');}finally{setBusy(false);}
  }
  return <div className="online-setup"><div className="segmented"><button className={tab==='create'?'active':''} onClick={()=>setTab('create')}>Tạo phòng riêng</button><button className={tab==='join'?'active':''} onClick={()=>setTab('join')}>Nhập mã phòng</button></div><form onSubmit={e=>{e.preventDefault();void enter();}}><label className="online-field"><span>Tên của bạn trên bàn</span><input autoComplete="nickname" value={name} maxLength={24} placeholder="Ví dụ: Mèo Nhỏ" onChange={e=>setName(e.target.value)} required/></label>{tab==='create'?(fixedTitle?<p className="room-adaptation">{fixedTitle} · 2–4 người</p>:<label className="online-field"><span>Chế độ của phòng</span><select value={mode} onChange={e=>setMode(e.target.value as GameMode)}>{PRESETS.map(p=><option value={p.id} key={p.id}>{p.name}{p.adapted?' · chuyển thể web':''}</option>)}</select></label>):<label className="online-field"><span>Mã phòng · 6 ký tự</span><input className="room-code-input" value={code} maxLength={6} placeholder="ABC123" onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))} required/></label>}{tab==='create'&&getPreset(mode).adaptation&&<p className="room-adaptation">{getPreset(mode).adaptation}</p>}{error&&<p className="online-error" role="alert">{error}</p>}<button type="submit" className="button primary full-width" disabled={busy||tab==='join'&&code.length!==6}><Icon name="people" size={19}/>{busy?'Đang kết nối…':tab==='create'?'Tạo phòng':'Vào phòng'}</button></form>{readRoomCredentials(invited||undefined)&&<button className="text-button room-reconnect" disabled={busy} onClick={()=>void reconnect()}><Icon name="refresh" size={17}/> Quay lại phòng {readRoomCredentials(invited||undefined)!.code}</button>}<div className="room-access-note"><Icon name="info" size={17}/><p>Mở lại link phòng trên cùng trình duyệt để quay lại ghế. Ghế được giữ tối đa 30 giây vắng mặt.</p></div></div>;
}
export function RoomLobby({room,connected,busy,reducedMotion,onMutate,onHome,onToast}:{room:RoomSnapshot;reducedMotion:boolean;connected:boolean;busy:boolean;onMutate:(action:string,body?:Record<string,unknown>)=>void;onHome:()=>void;onToast:(message:string)=>void}){
  const me=room.members.find(m=>m.id===room.me.id)!;
  const allReady=room.members.length>=2&&room.members.every(m=>m.ready);
  async function copy(link=false){
    const value=link?`${location.origin}${location.pathname}?${room.mode===FUSE_CATS||room.mode===GUILD_ID?`game=${room.mode}&`:''}room=${room.code}`:room.code;
    try{await navigator.clipboard.writeText(value);onToast(link?'Đã sao chép liên kết vào phòng.':'Đã sao chép mã phòng.');}catch{onToast(`Mã phòng của bạn: ${room.code}`);}
  }
  return <main className={`room-lobby ${allReady?'lobby-ready':''}`}><div className="room-intro">{allReady&&!reducedMotion&&<CinematicBurst amount={6} tint="#ffce78"/>}<span className="eyebrow">CÙNG MỘT BÀN. CÙNG MỘT NIỀM VUI.</span><h1>Chờ bạn, <span>vào ván.</span></h1><p>{room.mode===GUILD_ID?GUILD_TITLE:getPreset(room.mode).name} · {room.minPlayers}–{room.maxPlayers} người · Phòng riêng</p></div><div className="room-lobby-grid"><section className="room-people"><div className="room-section-heading"><h2>Người trên bàn <span>{room.members.length}/{room.maxPlayers}</span></h2><span className={`connection-state ${connected?'':'offline'}`}>{connected?'Đã kết nối':'Đang nối lại…'}</span></div><div className="room-seats">{room.members.map((m,i)=><div className={`room-seat ${m.id===room.me.id?'own':''}`} key={m.id}><span className={`room-avatar avatar-${i%4}`}>{['◇','✦','✿','♞'][i%4]}</span><div><strong>{m.name}{m.id===room.me.id&&<small>Bạn</small>}</strong><span>{m.id===room.hostId?'Chủ phòng':'Thành viên'}</span></div><span className={m.connected===false?'waiting-label disconnected-seat':m.ready?'ready-label':'waiting-label'}>{m.connected===false?'Mất kết nối':m.ready?<><Icon name="check" size={15}/>Sẵn sàng</>:'Đang chuẩn bị'}</span></div>)}{room.members.length<room.maxPlayers&&<div className="empty-seat"><Icon name="people" size={24}/><span>Còn chỗ cho một người bạn nữa.</span></div>}</div>{room.status==='finished'?<div className="room-start"><p>Ván {room.round} đã kết thúc. Chủ phòng có thể tạo ván tiếp theo.</p>{room.me.isHost&&<button className="button primary" disabled={busy} onClick={()=>onMutate('rematch')}><Icon name="refresh" size={18}/> Chuẩn bị ván mới</button>}</div>:<div className="room-start"><p>{allReady?'Mọi người đã sẵn sàng. Chủ phòng có thể bắt đầu!':room.members.length<2?'Cần ít nhất 2 người để bắt đầu.':'Tất cả người chơi cần bấm Sẵn sàng.'}</p><div><button className={`button ${me.ready?'outline':'primary'}`} disabled={busy||!connected} onClick={()=>onMutate('ready',{ready:!me.ready})}><Icon name={me.ready?'close':'check'} size={18}/>{me.ready?'Hủy sẵn sàng':'Sẵn sàng'}</button>{room.me.isHost&&<button className="button primary" disabled={!allReady||busy||!connected} onClick={()=>onMutate('start')}><Icon name="play" size={18}/> Bắt đầu ván</button>}</div></div>}</section><aside className="room-invite"><span className="invite-icon"><Icon name="link" size={24}/></span><h2>Rủ hội bạn vào bàn.</h2><p>Gửi mã phòng hoặc liên kết cho người bạn muốn chơi cùng.</p><div className="room-code"><code>{room.code}</code><button aria-label="Sao chép mã phòng" onClick={()=>void copy()}><Icon name="copy" size={19}/></button></div><button className="button outline full-width" onClick={()=>void copy(true)}><Icon name="link" size={18}/> Sao chép liên kết</button><div className="room-access-note"><Icon name="shield" size={18}/><p>{room.mode===GUILD_ID?'Kho và chợ được đồng bộ cho cả bàn. ':'Bài trên tay chỉ hiển thị cho đúng người. '}Nếu mất kết nối, hãy mở lại link phòng trong 30 giây.</p></div><button className="text-button" onClick={onHome}>Về sân chơi · Giữ ghế</button></aside></div></main>;
}
