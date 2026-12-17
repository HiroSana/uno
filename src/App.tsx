import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { CardArt, COLORS, faceLabel, KIND_NAMES } from './ui/Card.tsx';
import { Icon } from './ui/Icon.tsx';
import { OnlineSetup, RoomLobby } from './ui/Online.tsx';
import { RoomClient, RoomError, roomEnded } from './ui/room-client.ts';
import type { RoomSnapshot } from './server/types.ts';
import { sound, unlockSound } from './ui/sound.ts';
import { DiscardPile } from './ui/DiscardPile.tsx';
import type { CardPreview } from './ui/DiscardPile.tsx';
import { ActionSparks } from './ui/ActionSparks.tsx';
import { CinematicBurst } from './ui/CinematicBurst.tsx';
import { DrawFeedback, DrawPile, StackAlert, TurnBanner } from './ui/TableFeedback.tsx';
import { getCardTiming, readHistory, readPreferences } from './ui/preferences.ts';
import type { Preferences } from './ui/preferences.ts';
import { TableCustomization } from './ui/TableCustomization.tsx';
import { GameHub } from './ui/GameHub.tsx';
import { FuseHome, FuseTable } from './ui/FuseCats.tsx';
import { FuseDrawTable } from './ui/FuseDrawTable.tsx';
import { GemGuild } from './ui/GemGuild.tsx';
import { GUILD_ID, GUILD_TITLE } from './data/gem-guild.ts';
import { guildSeat } from './game/gem-guild.ts';
import { FUSE_CATS, FUSE_TITLE, REACTION_MS } from './data/fuse-cats.ts';
import { PRESETS, PRESET_TIPS, getPreset } from './data/presets.ts';
import { catalog } from './data/catalog.ts';
import { LocalSession, readSave } from './game/session.ts';
import type { SessionConfig } from './game/session.ts';
import type { Card, CardFace, Color, Difficulty, GameAction, GameMode, PlayerView } from './game/types.ts';

type ModalName='backs'|'online'|'setup'|'settings'|'rules'|'help'|'pause'|null;
const BOT_GLYPHS=['◇','♞','✹','✿','◈','♣','✦','☾','♠','❋'];
const BOT_COLORS=['#f2c55e','#af9bea','#ef956b','#79cbb0','#6daee4','#e296bc'];
const DIFFICULTIES:{id:Difficulty;name:string;detail:string}[]=[{id:'easy',name:'Thư giãn',detail:'Chọn lá đơn giản, ít bắt lỗi.'},{id:'normal',name:'Cân sức',detail:'Giữ màu, dùng lá hành động.'},{id:'hard',name:'Thử thách',detail:'Đọc thế trận, bắt UNO, cân nhắc bluff.'}];
function newSeed(){return crypto.getRandomValues(new Uint32Array(2)).join('-');}

function Brand({small=false,onClick,href}:{small?:boolean;onClick?:()=>void;href?:string}) {
  const label="world of boardgems · Trang chủ";
  const className=`brand ${small?'compact':''}`;
  const mark=<><span className="brand-mark"><Icon name="gem" size={29}/></span><span>world of<br/><strong>boardgems</strong></span></>;
  return href?<a className={className} href={href} aria-label={label}>{mark}</a>:
    <button className={className} onClick={onClick} aria-label={label}>{mark}</button>;
}

function initialScreen(): 'platform'|'home'|'fuse-home'|'guild' {
  const params=new URLSearchParams(window.location.search);
  if(params.get('game')===GUILD_ID)return 'guild';
  if(params.get('game')===FUSE_CATS)return 'fuse-home';
  return params.get('game')==='uno'||params.has('room')?'home':'platform';
}
function Modal({title,kicker,children,onClose,wide=false,className=''}:{title:string;kicker?:string;children:ReactNode;onClose:()=>void;wide?:boolean;className?:string}) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const prior=document.activeElement as HTMLElement|null;
    const panel=ref.current;
    const first=panel?.querySelector<HTMLElement>('button, [href], input, select, [tabindex="0"]');first?.focus();
    function key(e:KeyboardEvent){
      if(e.key==='Escape'){e.preventDefault();onClose();}
      if(e.key==='Tab'&&panel){const all=Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')).filter(x=>x.offsetParent!==null);const a=all[0],b=all.at(-1);if(e.shiftKey&&document.activeElement===a){e.preventDefault();b?.focus();}else if(!e.shiftKey&&document.activeElement===b){e.preventDefault();a?.focus();}}
    }
    document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);prior?.focus();};
  },[]);
  return <div className="modal-scrim" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div ref={ref} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className={`modal-panel ${wide?'wide':''} ${className}`}><div className="modal-heading"><div>{kicker&&<span className="eyebrow">{kicker}</span>}<h2 id="dialog-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Đóng"><Icon name="close"/></button></div>{children}</div></div>;
}
function HeroCards(){
  return <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="art-star star-one">✦</div><div className="art-star star-two">✧</div><div className="art-star star-three">✦</div><span className="hero-chip chip-fun">Lượt vui tiếp theo của bạn</span><div className="hero-card hero-card-back"><CardArt face={{color:'blue',kind:'reverse'}} large/></div><div className="hero-card hero-card-red"><CardArt face={{color:'red',kind:'number',value:7}} large/></div><div className="hero-card hero-card-yellow"><CardArt face={{color:'yellow',kind:'number',value:0}} large/></div><div className="hero-card hero-card-wild"><CardArt face={{color:'wild',kind:'wild4'}} large/></div><div className="uno-sticker">ĐỪNG QUÊN<br/><b>UNO!</b><span>còn một lá thôi</span></div><div className="floating-token token-dice"><i/><i/><i/><i/></div><div className="floating-token token-gem"><Icon name="gem" size={30}/></div><span className="hero-chip chip-ready"><span className="tiny-cards">▰ ▰ ▰</span> Bàn đã sẵn sàng</span></div>;
}
function PresetArt({mode,mini=false}:{mode:GameMode;mini?:boolean}){
  const faces:Record<string,CardFace[]>={classic:[{color:'red',kind:'number',value:7},{color:'yellow',kind:'number',value:5},{color:'blue',kind:'reverse'}],'all-wild':[{color:'wild',kind:'wild'},{color:'wild',kind:'wild4'},{color:'wild',kind:'swap'}],flip:[{color:'pink',kind:'draw5'},{color:'teal',kind:'flip'},{color:'purple',kind:'skip-all'}],custom:[{color:'orange',kind:'number',value:7},{color:'yellow',kind:'number',value:0},{color:'green',kind:'reverse'}],flex:[{color:'red',kind:'number',value:8,altColor:'blue',powerFlip:true},{color:'wild',kind:'flex-wild4'},{color:'green',kind:'flex-reverse'}],'no-mercy':[{color:'red',kind:'draw4'},{color:'wild',kind:'wild10'},{color:'yellow',kind:'discard-all'}],express:[{color:'green',kind:'number',value:3},{color:'blue',kind:'draw1'},{color:'wild',kind:'wild2'}]};
  return <div className={`preset-art ${mini?'mini':''}`}>{(faces[mode]||faces.classic).map((face,i)=><div className={`preset-art-card card-${i}`} key={i}><CardArt face={face}/></div>)}</div>;
}
function Toggle({checked,onChange,title,description}:{checked:boolean;onChange:(v:boolean)=>void;title:string;description:string}){
  return <label className="setting-row"><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" role="switch" checked={checked} onChange={e=>onChange(e.target.checked)}/><span className="toggle-track" aria-hidden="true"/></label>;
}

export default function App(){
  const session=useRef<LocalSession|null>(null);
  const remote=useRef<RoomClient|null>(null);
  const latestRoom=useRef<RoomSnapshot|null>(null);
  const lastCatInput=useRef<{action:string;time:number}|null>(null);
  const [room,setRoom]=useState<RoomSnapshot|null>(null);
  const [onlineBusy,setOnlineBusy]=useState(false);
  const [pendingAction,setPendingAction]=useState<{type:GameAction['type'];play?:CardPreview}|null>(null);
  const [onlineConnected,setOnlineConnected]=useState(true);
  const [screen,setScreen]=useState<'platform'|'home'|'fuse-home'|'game'|'catalog'|'room'|'guild'>(initialScreen);
  const [modal,setModal]=useState<ModalName>(null);
  const [view,setView]=useState<PlayerView|null>(null);
  const [preferences,setPreferences]=useState<Preferences>(readPreferences);
  const [systemReduced,setSystemReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const motion=!preferences.reducedMotion&&!systemReduced;
  const cardTiming=getCardTiming(preferences.cardSpeed);
  const [history,setHistory]=useState(readHistory);
  const [saved,setSaved]=useState(readSave);
  const [savedFuse,setSavedFuse]=useState(()=>readSave(FUSE_CATS));
  const [config,setConfig]=useState<SessionConfig>({mode:'classic',seats:4,difficulty:'normal',goal:0,seed:''});
  const [ruleMode,setRuleMode]=useState<GameMode>('classic');
  const [toast,setToast]=useState('');
  const [endedRoom,setEndedRoom]=useState<RoomError|null>(null);
  const [unoArmed,setUnoArmed]=useState(false);
  const [selected,setSelected]=useState<Card|null>(null);
  const [selectedColor,setSelectedColor]=useState<Color|null>(null);
  const [selectedTarget,setSelectedTarget]=useState<number|null>(null);
  const [selectedFlex,setSelectedFlex]=useState(false);
  const [showLog,setShowLog]=useState(false);
  const [sortHand,setSortHand]=useState(false);
  const [revealDismissed,setRevealDismissed]=useState(false);
  const [catalogQuery,setCatalogQuery]=useState('');
  const [catalogFilter,setCatalogFilter]=useState('all');
  const [catalogDetail,setCatalogDetail]=useState<string|null>(null);
  const [savedOk,setSavedOk]=useState(true);
  const currentPreset=getPreset(view?.mode||config.mode);
  const legacyClassic=view&&(view.mode==='classic'||view.mode==='custom')&&!view.custom.stacking;
  const ruleItems=screen==='game'&&legacyClassic&&view.mode===ruleMode?view.ruleSummary:getPreset(ruleMode).rules;
  const isMyTurn=view?.current===view?.me;
  const isOnline=!!room&&!!remote.current;
  const round=room?.round||session.current?.round||1;
  const goal=isOnline?0:session.current?.config.goal||0;
  const completed=!!view&&(view.phase==='round-over'||view.phase==='stalled');
  const reveal=!!view?.challengeReveal&&!revealDismissed;
  const localReaction=view?.kitchen?.canRespond?view.kitchen.effect?.openedAt:undefined;

  useEffect(()=>{if(new URLSearchParams(location.search).get('room'))setModal('online');},[]);
  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce)');
    const change=(event:MediaQueryListEvent)=>setSystemReduced(event.matches);
    query.addEventListener('change',change);
    return()=>query.removeEventListener('change',change);
  },[]);
  useEffect(()=>{
    const client=remote.current;
    if(!client||!room||!['room','game','guild'].includes(screen))return;
    let active=true, inFlight=false, failures=0, timer:ReturnType<typeof setTimeout>|undefined;
    const isActive=()=>active&&remote.current===client;
    const poll=async()=>{
      if(!isActive()||document.hidden||inFlight)return;
      inFlight=true;
      const started=performance.now();
      try{
        const snapshot=await client.sync();
        if(isActive()){failures=0;setOnlineConnected(true);receiveRoom(snapshot);}
      }catch(error){
        if(isActive()){
          if(roomEnded(error))exitEndedRoom(error);
          else if(error instanceof RoomError&&error.room){failures=0;setOnlineConnected(true);receiveRoom(error.room);}
          else{failures++;setOnlineConnected(false);}
        }
      }finally{
        inFlight=false;
        if(isActive()&&!client.hasPendingMutation){
          setOnlineBusy(false);
          setPendingAction(null);
        }
        if(isActive()&&!document.hidden){
          const snapshot=client.snapshot;
          const turnSeat=snapshot?.guild?guildSeat(snapshot.guild):snapshot?.view?.current;
          const waiting=snapshot?.status==='playing'&&turnSeat!==snapshot.me.seat;
          const interval=waiting?400:950;
          const delay=failures?Math.min(4000,500*2**Math.min(failures,3)):Math.max(120,interval-(performance.now()-started));
          timer=setTimeout(()=>void poll(),delay);
        }
      }
    };
    function wake(){clearTimeout(timer);void poll();}
    function offline(){if(isActive())setOnlineConnected(false);}
    window.addEventListener('online',wake);
    window.addEventListener('offline',offline);
    window.addEventListener('focus',wake);
    document.addEventListener('visibilitychange',wake);
    wake();
    return()=>{
      active=false;
      clearTimeout(timer);
      window.removeEventListener('online',wake);
      window.removeEventListener('offline',offline);
      window.removeEventListener('focus',wake);
      document.removeEventListener('visibilitychange',wake);
    };
  },[room?.code,screen]);

  useEffect(()=>{try{localStorage.setItem('boardgems.preferences.v1',JSON.stringify(preferences));}catch{}},[preferences]);
  useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(''),4300);return()=>clearTimeout(id);},[toast]);
  useEffect(()=>{
    if(!view||view.mode===FUSE_CATS||view.phase!=='round-over'||(!session.current&&!room))return;
    const id=room?`room:${room.code}:${round}`:`${session.current!.config.seed}:${round}`;
    const past=readHistory();if(past.lastIds.includes(id))return;
    const next={played:past.played+1,won:past.won+(view.winner===view.me?1:0),best:Math.max(past.best,view.winner===view.me?view.roundScore:0),lastIds:[...past.lastIds.slice(-99),id]};
    try{localStorage.setItem('boardgems.history.v1',JSON.stringify(next));}catch{}
    setHistory(next);sound('win',preferences.sound);
  },[view?.mode,view?.phase,view?.winner,round]);
  useEffect(()=>{
    if(screen!=='game'||!view||isOnline||completed||modal||selected||reveal)return;
    const timer=setTimeout(()=>{
      const result=session.current?.bot();if(result?.error){setToast(`Bot: ${result.error}`);return;}
      if(result?.acted)refresh();
    },preferences.reducedMotion?650:1050);
    return()=>clearTimeout(timer);
  },[view?.revision,screen,modal,selected,reveal,preferences.reducedMotion,isOnline]);
  useEffect(()=>{
    const local=session.current;
    if(screen!=='game'||isOnline||localReaction===undefined||!local)return;
    const timer=setTimeout(()=>{
      if(session.current!==local)return;
      const current=local.view();
      if(current.kitchen?.effect?.openedAt===localReaction&&current.kitchen.canRespond){
        local.act({type:'allow-tool',player:current.me});
        refresh();
      }
    },REACTION_MS);
    return()=>clearTimeout(timer);
  },[screen,isOnline,localReaction]);
  useEffect(()=>{
    if(screen!=='game'||!view||modal||selected||completed||reveal)return;
    const key=(e:KeyboardEvent)=>{
      if(e.altKey||e.ctrlKey||e.metaKey||['INPUT','SELECT','TEXTAREA'].includes((e.target as HTMLElement).tagName))return;
      if(e.key.toLowerCase()==='d'&&view.canDraw&&!view.kitchen?.choices&&view.kitchen?.gaugeTopHeat===undefined){e.preventDefault();act({type:'draw',player:view.me});}
      if(e.key.toLowerCase()==='u'&&view.mode!==FUSE_CATS){e.preventDefault();callUno();}
    };
    document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
  },[view,screen,modal,selected,completed,reveal,unoArmed,onlineBusy,isOnline]);

  function receiveRoom(next:RoomSnapshot){
    const old=latestRoom.current;if(old&&old.code===next.code&&next.version<=old.version)return;
    const guild=old?.code===next.code&&old.guild?.revision===next.guild?.revision?old.guild:next.guild;
    const snapshot=guild?{...next,guild}:next;
    latestRoom.current=snapshot;setRoom(snapshot);
    if(next.mode===GUILD_ID)setView(null);
    if(next.view&&(!old?.view||next.view.revision!==old.view.revision||next.round!==old.round)){
      setView(next.view);
      if(old?.view?.current!==next.view.current||next.view.current!==next.view.me)setSelected(null);
    }
    if(old&&(next.status==='lobby'||next.mode===GUILD_ID)&&next.notice&&next.notice.version!==old.notice?.version)setToast(next.notice.text);
    if(old?.status!==next.status){if(next.status==='lobby')setScreen('room');else if(next.guild)setScreen('guild');else if(next.view)setScreen('game');}
  }
  function exitEndedRoom(error:RoomError){
    goHome();
    setToast('');
    setEndedRoom(error);
  }
  function connectRoom(client:RoomClient){
    remote.current=client;latestRoom.current=null;setOnlineBusy(false);setPendingAction(null);setModal(null);setSelected(null);setUnoArmed(false);setRevealDismissed(false);setOnlineConnected(true);
    if(client.snapshot){
      const next=client.snapshot;
      if(next.mode===GUILD_ID){
        const url=new URL(location.href);url.searchParams.set('game',GUILD_ID);url.searchParams.set('room',next.code);url.hash='';
        window.history.replaceState(null,'',url);
      }
      receiveRoom(next);setScreen(next.guild?'guild':next.view?'game':'room');
    }
    window.scrollTo(0,0);
  }
  async function mutateRoom(action:string,body:Record<string,unknown>={}){
    const client=remote.current;if(!client||onlineBusy||client.hasPendingMutation)return;setOnlineBusy(true);
    try{const next=await client.mutate(action,body);if(remote.current!==client)return;receiveRoom(next);setOnlineConnected(true);}
    catch(error){if(remote.current!==client)return;if(roomEnded(error)){exitEndedRoom(error);return;}if(error instanceof RoomError&&error.room)receiveRoom(error.room);setToast(error instanceof Error?error.message:'Chưa kết nối được.');if(!(error instanceof RoomError))setOnlineConnected(false);}
    finally{if(remote.current===client&&!client.hasPendingMutation)setOnlineBusy(false);}
  }
  async function remoteAction(action:GameAction,source?:HTMLElement){
    const client=remote.current;
    if(!client||onlineBusy||client.hasPendingMutation||!view)return;
    const card=action.type==='play'&&view.mode!==FUSE_CATS?view.hand.find(candidate=>candidate.id===action.cardId):undefined;
    const from=source?.getBoundingClientRect();
    const to=from?document.querySelector('.discard-pile')?.getBoundingClientRect():undefined;
    const play=card?{
      card, previousFace:view.topCard.face, revision:view.revision,
      stack:view.pending?.kind==='stack'?view.pending.amount??0:0,
      impactDelay:cardTiming.impact,
      x:from&&to?from.left+from.width/2-to.left-to.width/2:-24,
      y:from&&to?from.top+from.height/2-to.top-to.height/2:68,
    }:undefined;
    setPendingAction({type:action.type,play});
    setOnlineBusy(true);
    try{const next=await client.act(action);if(remote.current!==client)return;receiveRoom(next);setOnlineConnected(true);if(action.type==='play')setUnoArmed(false);if(action.type==='challenge')setRevealDismissed(false);if(action.type==='draw'||action.type==='risk-draw'||action.type==='second-draw')sound('draw',preferences.sound);else if(action.type==='uno'||action.type==='catch')sound('uno',preferences.sound);}
    catch(error){if(remote.current!==client)return;if(roomEnded(error)){exitEndedRoom(error);return;}if(error instanceof RoomError&&error.room)receiveRoom(error.room);setToast(error instanceof Error?error.message:'Mất kết nối. Thao tác sẽ được gửi lại khi mạng trở lại.');if(!(error instanceof RoomError))setOnlineConnected(false);}
    finally{if(remote.current===client&&!client.hasPendingMutation){setOnlineBusy(false);setPendingAction(null);}}
  }
  function cacheSave(mode?:GameMode){
    if(mode===FUSE_CATS)setSavedFuse(readSave(mode));
    else setSaved(readSave());
  }
  function refresh(){if(session.current){setView(session.current.view());setSavedOk(session.current.save());cacheSave(session.current.config.mode);}}
  function start(nextConfig=config){
    const c={...nextConfig,seed:nextConfig.seed.trim()||newSeed()};
    try{remote.current=null;latestRoom.current=null;setRoom(null);setOnlineBusy(false);setPendingAction(null);session.current=new LocalSession(c);setView(session.current.view());cacheSave(c.mode);setConfig(c);setScreen('game');setModal(null);setUnoArmed(false);setSelected(null);setRevealDismissed(false);setShowLog(false);window.scrollTo(0,0);}catch(e){setToast(e instanceof Error?e.message:'Không thể bắt đầu ván.');}
  }
  function resume(mode?:GameMode){
    const s=readSave(mode);if(!s){setToast('Không tìm thấy ván lưu hợp lệ.');cacheSave(mode);return;}
    try{remote.current=null;latestRoom.current=null;setRoom(null);setOnlineBusy(false);setPendingAction(null);session.current=new LocalSession(s.config,s);setConfig(s.config);refresh();setScreen('game');setModal(null);setRevealDismissed(false);window.scrollTo(0,0);}catch(e){setToast(e instanceof Error?e.message:'Không thể khôi phục.');}
  }
  function act(action:GameAction,source?:HTMLElement){
    if(view?.mode===FUSE_CATS){
      const key=action.type==='play'?`play:${action.cardId}`:action.type;
      const time=performance.now();
      if(lastCatInput.current?.action===key&&time-lastCatInput.current.time<180)return;
      lastCatInput.current={action:key,time};
    }
    if(isOnline){void remoteAction(action,source);return;}
    if(!session.current)return;
    const error=session.current.act(action);
    if(error){setToast(error);sound('error',preferences.sound);return;}
    if(action.type==='play')setUnoArmed(false);
    else if(action.type==='draw'||action.type==='risk-draw'||action.type==='second-draw')sound('draw',preferences.sound);
    else if(action.type==='uno'||action.type==='catch')sound('uno',preferences.sound);
    if(action.type==='challenge')setRevealDismissed(false);
    refresh();
  }
  function chooseCard(card:Card,source:HTMLElement){
    if(!view||isOnline&&onlineBusy)return;
    if(!view.playableIds.includes(card.id)){
      if(isMyTurn&&view.pending?.kind==='stack'){
        setToast(`Chỉ cộng dồn bằng lá phạt từ +${view.pending.lastAmount} trở lên.`);
        return;
      }
      setToast(!isMyTurn?'Chờ đến lượt của bạn nhé.':view.phase==='challenge'?'Hãy nhận phạt hoặc thách thức lá Wild trước.':view.phase==='drawn'?(view.canPass?'Bạn chỉ được đánh chính lá vừa rút, hoặc giữ bài và qua lượt.':'Bạn phải đánh chính lá hợp lệ vừa rút.'):`Cần ghép ${COLORS[view.activeColor]?.name.toLowerCase()}, số hoặc biểu tượng của lá trên bàn.`);return;
    }
    const req=view.requirements[card.id];
    if(req?.color||req?.target||req?.canFlex){setSelected(card);setSelectedColor(null);setSelectedTarget(null);setSelectedFlex(req?.normalPlayable===false||!!req?.flex);}
    else act({type:'play',player:view.me,cardId:card.id,uno:unoArmed},source);
  }
  function confirmCard(){
    if(!view||!selected)return;
    const requirement=view.requirements[selected.id]||{};
    const needsColor=selectedFlex?(requirement.flexColor??requirement.color):requirement.color;
    const needsTarget=selectedFlex?(requirement.flexTarget??requirement.target):requirement.target;
    if(needsColor&&!selectedColor||needsTarget&&selectedTarget===null)return;
    act({type:'play',player:view.me,cardId:selected.id,...(selectedColor?{color:selectedColor}:{}),...(selectedTarget!==null?{target:selectedTarget}:{}),uno:unoArmed,...(selectedFlex?{flex:true}:{})},document.querySelector<HTMLElement>('.selection-card .playing-card')??undefined);setSelected(null);
  }
  function callUno(){
    if(!view)return;
    if(view.canCallUno){act({type:'uno',player:view.me});setUnoArmed(false);}
    else if(view.hand.length===2){setUnoArmed(!unoArmed);sound('uno',preferences.sound);}
    else setToast('Bấm UNO khi còn 2 lá để hô cùng lúc đánh lá áp chót.');
  }
  function goHome(){
    const wasOnline=!!remote.current;
    const mode=latestRoom.current?.mode??(screen==='game'?view?.mode:undefined);
    session.current?.save();cacheSave(session.current?.config.mode);
    remote.current=null;latestRoom.current=null;setRoom(null);setOnlineBusy(false);setPendingAction(null);if(wasOnline)setView(null);
    if(mode===GUILD_ID||screen==='guild'){
      const url=new URL(location.href);url.searchParams.delete('room');url.searchParams.set('game',GUILD_ID);
      window.history.replaceState(null,'',url);setScreen('guild');
    }else setScreen(mode===FUSE_CATS||screen==='fuse-home'?'fuse-home':'home');
    setModal(null);setSelected(null);
  }
  function showRules(mode:GameMode){setRuleMode(mode);setModal('rules');}
  function setMode(mode:GameMode){const p=getPreset(mode);setConfig(c=>({...c,mode,seats:Math.min(c.seats,p.max),goal:c.goal?(p.matchTarget||500):0}));}
  const hand=view?(sortHand?[...view.hand].sort((a,b)=>a.face.color.localeCompare(b.face.color)||a.face.kind.localeCompare(b.face.kind)||(a.face.value||0)-(b.face.value||0)):view.hand):[];
  const roomLobby=screen==='room'&&room?<RoomLobby room={room} reducedMotion={preferences.reducedMotion} connected={onlineConnected} busy={onlineBusy} onMutate={(a,b)=>void mutateRoom(a,b)} onHome={goHome} onToast={setToast}/>:null;
  const CatTable=view?.kitchen?FuseDrawTable:FuseTable;
  const guildRoom=room?.guild?room:undefined;
  const defaultRoomMode=screen==='guild'?GUILD_ID:screen==='fuse-home'?FUSE_CATS:config.mode;
  const className=`app ${preferences.reducedMotion?'reduced-motion':''} ${preferences.highContrast?'high-contrast':''} ${preferences.colorSymbols?'':'hide-color-symbols'}`;

  return <div className={className} data-theme={preferences.theme} data-effects={preferences.effects} style={{'--card-flight-duration':`${cardTiming.duration}ms`,'--card-impact-delay':`${cardTiming.impact}ms`} as CSSProperties} onClickCapture={()=>unlockSound(preferences.sound)}>
    {!preferences.reducedMotion&&preferences.effects==='fire'&&<ActionSparks/>}
    {screen==='platform'?<GameHub brand={<Brand href={location.pathname}/>} onSettings={()=>setModal('settings')}/>:screen==='guild'?<GemGuild key={guildRoom?`${guildRoom.code}:${guildRoom.round}`:'local'} brand={<Brand href={location.pathname}/>} onSettings={()=>setModal('settings')} motion={motion}
      onOnline={()=>setModal('online')} room={guildRoom} connected={onlineConnected} busy={onlineBusy} onLeave={goHome}
      onRemoteMove={action=>{if(guildRoom?.guild)void mutateRoom('action',{action,expectedRevision:guildRoom.guild.revision});}}
      onRematch={()=>{if(guildRoom?.me.isHost)void mutateRoom('rematch');else setScreen('room');}}/>:screen==='fuse-home'?<FuseHome
      brand={<Brand href={location.pathname}/>} onSettings={()=>setModal('settings')} onOnline={()=>setModal('online')}
      onSolo={seats=>start({mode:FUSE_CATS,seats,difficulty:'normal',goal:0,seed:''})}
      onResume={savedFuse?()=>resume(FUSE_CATS):undefined}/>:screen==='game'&&view?.mode===FUSE_CATS?<CatTable
      key={room?`${room.code}:${room.round}`:config.seed} view={view} room={room} connected={onlineConnected}
      busy={onlineBusy} animated={motion&&preferences.effects==='fire'} onAction={act}
      onHome={goHome} onSettings={()=>setModal('settings')} onAgain={()=>{
        if(room){if(room.me.isHost)void mutateRoom('rematch');else setScreen('room');}
        else start({...config,seed:''});
      }}/>:screen==='room'&&(room?.mode===FUSE_CATS||room?.mode===GUILD_ID)?<>
      <header className="site-header"><Brand href={location.pathname}/><div className="header-actions"><button className="text-button" onClick={goHome}>Về sân chơi</button><button className="icon-button" onClick={()=>setModal('settings')} aria-label="Cài đặt"><Icon name="settings"/></button></div></header>
      {roomLobby}
    </>:screen!=='game'?<>
      <header className="site-header"><Brand href={location.pathname}/><nav className="main-nav" aria-label="Điều hướng chính"><button className={screen==='home'?'active':''} onClick={()=>setScreen('home')}>Sân chơi</button><button className={screen==='catalog'?'active':''} onClick={()=>setScreen('catalog')}>Bộ sưu tập</button><button onClick={()=>setModal('help')}>Cách chơi</button></nav><div className="header-actions"><button className="play-local" onClick={()=>setModal('online')}><Icon name="people" size={17}/> Chơi cùng bạn</button><button className="icon-button" onClick={()=>setModal('settings')} aria-label="Cài đặt"><Icon name="settings"/></button></div></header>
      {screen==='home'?<main className="lobby">
        <section className="lobby-hero"><div className="hero-copy"><div className="eyebrow hero-eyebrow"><span>&#10022;</span> UNO</div><h1>Một lá bài.<br/>Ngàn <span>bất ngờ.</span></h1><p>Đổi màu. Đảo chiều. Lật ngược thế trận.<br/>Rủ một chút may mắn, vào bàn cùng boardgems.</p><div className="hero-actions"><button className="button primary large-button" onClick={()=>start({...config,mode:'classic',seats:4,goal:0,seed:''})}><Icon name="play" size={20}/> Chơi ngay</button><button className="button outline large-button" onClick={()=>{setConfig(c=>({...c,seed:''}));setModal('setup');}}><Icon name="settings" size={19}/> Tạo ván của bạn</button></div><div className="hero-note"><span className="mini-bot-stack"><i>♞</i><i>✹</i><i>✿</i></span><span>Bạn + 3 bot · Vào chơi ngay · Tự lưu ván</span></div><button className="online-hero-link" onClick={()=>setModal('online')}><Icon name="people" size={17}/> Chơi cùng bạn bè <span>PHÒNG RIÊNG</span></button>{saved&&<button className="resume-link" onClick={()=>resume()}><Icon name="refresh" size={16}/> Tiếp tục {getPreset(saved.config.mode).name} · ván {saved.round}</button>}</div><HeroCards/></section>
        <section className="mode-section" aria-labelledby="mode-heading"><div className="section-heading"><div><span className="eyebrow muted-eyebrow">CHỌN MỘT CHÚT BẤT NGỜ</span><h2 id="mode-heading">Hôm nay, chơi kiểu gì?</h2></div><button className="text-button" onClick={()=>setScreen('catalog')}><Icon name="cards" size={18}/> Khám phá bộ sưu tập</button></div><div className="preset-grid">{PRESETS.slice(0,4).map((p,i)=><button className={`preset-tile tile-${p.id}`} style={{'--accent':p.color} as CSSProperties} key={p.id} onClick={()=>{setMode(p.id);setConfig(c=>({...c,seed:''}));setModal('setup');}}><div className="preset-tile-top"><span className={`tag ${p.adapted?'adapted':'verified'}`}>{p.adapted?'Bản chuyển thể':p.id==='custom'?'Luật nhà':i===0?'Bắt đầu từ đây':'Đã xác minh'}</span><span className="tile-corner">✦</span></div><PresetArt mode={p.id}/><div className="preset-tile-text"><h3>{p.name}</h3><p>{p.description}</p><div className="preset-meta"><span>{p.min}–{p.max} người</span><span>{p.cards} lá</span><span className="mode-play"><Icon name="play" size={13}/></span></div></div></button>)}</div><div className="more-modes"><span>Đổi gió một chút?</span>{PRESETS.slice(4).map(p=><button key={p.id} onClick={()=>{setMode(p.id);setConfig(c=>({...c,seed:''}));setModal('setup');}}><span style={{color:p.color}}>{p.symbol}</span> {p.name} <small>{p.adapted?'Chuyển thể':p.id==='custom'?'Luật nhà':'Đã xác minh'}</small></button>)}</div></section>
        <section className="home-bottom"><div className="play-promise"><span className="promise-icon"><Icon name="shield" size={25}/></span><div><strong>Luật rõ ràng. Cuộc vui trọn vẹn.</strong><p>Xem nguồn luật và phần chuyển thể của từng chế độ trước khi chơi.</p></div><button className="text-button" onClick={()=>showRules('classic')}>Xem luật Classic</button></div><div className="history-strip"><div><b>{history.played}</b><span>Ván đã chơi</span></div><div><b>{history.played?Math.round(history.won/history.played*100):0}<small>%</small></b><span>Tỉ lệ thắng</span></div><div><b>{history.best}</b><span>Điểm tốt nhất</span></div></div></section>
      </main>:roomLobby?roomLobby:<main className="catalog-page"><div className="catalog-intro"><span className="eyebrow">CÒN NHIỀU CUỘC VUI PHÍA TRƯỚC</span><h1>Một thế giới <span>UNO.</span></h1><p>Khám phá các phiên bản, luật nhà và bộ mở rộng. Mỗi mục ghi rõ nguồn luật, phần còn thiếu và trạng thái chơi thực tế.</p></div><div className="catalog-controls"><label className="search-input"><Icon name="search"/><input placeholder="Tìm Flip, No Mercy, Attack…" value={catalogQuery} onChange={e=>setCatalogQuery(e.target.value)}/></label><div className="filter-pills">{[['all','Tất cả'],['playable','Đang chơi được'],['verified','Có tài liệu'],['unverified','Cần xác minh']].map(([id,label])=><button key={id} className={catalogFilter===id?'active':''} onClick={()=>setCatalogFilter(id)}>{label}</button>)}</div></div><div className="catalog-grid">{catalog.filter(e=>{const playable=PRESETS.some(p=>p.id===e.id);return `${e.name} ${e.sku} ${e.summary}`.toLowerCase().includes(catalogQuery.toLowerCase())&&(catalogFilter==='all'||catalogFilter==='playable'&&playable||catalogFilter==='verified'&&e.status==='verified'||catalogFilter==='unverified'&&e.status==='unverified');}).map((entry,i)=>{const p=PRESETS.find(p=>p.id===entry.id);return <button className="catalog-card" onClick={()=>setCatalogDetail(entry.id)} key={entry.id}><span className="catalog-symbol" style={{color:p?.color||BOT_COLORS[i%BOT_COLORS.length]}}>{p?.symbol||['✦','⇄','♧','◈'][i%4]}</span><span className="tag">{p?(p.adapted?'Chơi được · chuyển thể':'Chơi được'):entry.status==='verified'?'Có tài liệu · chưa chơi':'Cần xác minh'}</span><h3>{entry.name}</h3><p>{entry.summary}</p><div className="catalog-card-meta"><span>{entry.players}</span><span>Xem hồ sơ</span></div></button>;})}</div><p className="catalog-footnote">Danh mục đang mở rộng, không phải toàn bộ lịch sử UNO. “Có tài liệu” không có nghĩa đã triển khai hoặc đã xác minh đủ mọi chi tiết.</p></main>}
      <footer className="site-footer"><span>world of boardgems <span className="footer-star">✦</span> Tụ lại. Chơi thôi.</span><span>Bản chuyển thể độc lập · Nguồn luật Mattel</span><button onClick={()=>setModal('settings')}>Âm thanh & hiển thị</button></footer>
    </>:view&&<>
      <header className="game-header"><Brand small onClick={()=>setModal('pause')}/><div className="game-title"><span>{currentPreset.name}{view.mode==='flip'?<small>{view.side==='light'?'Mặt sáng':'Mặt tối'}</small>:null}</span><span className="game-round">{isOnline?`Phòng ${room!.code} · `:''}Ván {String(round).padStart(2,'0')}{goal?` · Đích ${goal} điểm`:' · Một ván nhanh'}</span></div><div className="game-toolbar"><button className="icon-button" aria-label={preferences.sound?'Tắt âm thanh':'Bật âm thanh'} onClick={()=>setPreferences(p=>({...p,sound:!p.sound}))}><Icon name={preferences.sound?'volume':'mute'}/></button><button className="icon-button" aria-label="Xem luật ván" onClick={()=>showRules(view.mode)}><Icon name="book"/></button><button className="icon-button" aria-label="Cài đặt" onClick={()=>setModal('settings')}><Icon name="settings"/></button><button className="icon-button" aria-label="Tạm dừng" onClick={()=>setModal('pause')}><Icon name="exit"/></button></div></header>
      {isOnline&&!onlineConnected&&<div className="network-banner"><Icon name="refresh" size={17}/> Đang kết nối lại. Phòng giữ ghế trong tối đa 30 giây vắng mặt.</div>}<main className="game-layout"><div className="table-column"><TurnBanner view={view} online={isOnline} busy={isOnline&&onlineBusy} completed={completed} deadline={room?.turnDeadline} serverTime={room?.serverTime}/>
        <section className={`game-table ${view.side==='dark'?'dark-side':''} seats-${view.players.length}`} aria-label="Bàn chơi UNO"><div className="table-grain"/><div className="table-ring"/><div className="table-wordmark">world of<br/><b>boardgems</b></div><div className="opponents">{view.players.map((p,index)=>index===view.me?null:<div key={p.id} className={`opponent opponent-${(index-view.me+view.players.length)%view.players.length} ${view.current===index?'current':''} ${p.eliminated?'eliminated':''}`} style={{'--avatar-color':BOT_COLORS[index%BOT_COLORS.length]} as CSSProperties}><div className="opponent-info"><span className="avatar bot-avatar">{BOT_GLYPHS[index%BOT_GLYPHS.length]}</span><div><strong>{p.name}</strong><span>{p.eliminated?(isOnline&&!room?.members.some(member=>member.seat===index)?'Đã rời phòng':'Đã bị loại'):room?.members.find(member=>member.seat===index)?.connected===false?'Mất kết nối':`${p.count} lá bài`}{p.count===1&&<b className="uno-label">{p.unoDeclared?'UNO!':'Quên UNO?'}</b>}{p.power!==undefined&&<b className={`power-indicator ${p.power?'':'red-power'}`}>{p.power?'✦':'◇'}</b>}</span></div>{view.current===index&&<span className="thinking-dots"><i/><i/><i/></span>}</div><div className={`opponent-cards ${p.visibleBacks?'visible-backs':''}`} aria-label={p.visibleBacks?`Mặt ngược công khai của ${p.name}`:`${p.count} lá úp`}>{(p.visibleBacks?p.visibleBacks.slice(0,12):Array.from({length:Math.min(p.count,7)},()=>undefined)).map((face,j)=><div key={j} style={{'--j':j,'--count':Math.min(p.count,p.visibleBacks?12:7)} as CSSProperties}><CardArt face={face} back={!face} small/></div>)}{p.count>(p.visibleBacks?12:7)&&<span className="extra-cards">+{p.count-(p.visibleBacks?12:7)}</span>}</div>{p.visibleBacks&&p.visibleBacks.length>12&&<details className="all-backs"><summary>Xem {p.count} mặt ngược</summary><div>{p.visibleBacks.map((face,j)=><CardArt key={j} face={face} small/>)}</div></details>}</div>)}</div>
          <div className="center-board"><div className="direction-track"><span>{view.direction===1?'↻':'↺'}</span><small>{view.direction===1?'Thuận chiều':'Ngược chiều'}</small></div><DrawPile view={view} busy={isOnline&&onlineBusy} drawing={pendingAction?.type==='draw'||pendingAction?.type==='accept'} draw={()=>act({type:'draw',player:view.me})}/><DrawFeedback key={`${room?.code??session.current?.config.seed}:${round}`} view={view} reducedMotion={preferences.reducedMotion}/><DiscardPile view={view} game={room?.code??session.current} round={round} soundEnabled={preferences.sound} reducedMotion={preferences.reducedMotion} preview={pendingAction?.play} impactDelay={cardTiming.impact}/><div className="color-indicator" style={{'--active-color':view.colors.length?COLORS[view.activeColor].hex:'#b49cf0'} as CSSProperties}><span>{view.colors.length?COLORS[view.activeColor].symbol:'✦'}</span><div><small>{view.colors.length?'MÀU HIỆN TẠI':'TẤT CẢ LÀ WILD'}</small><strong>{view.colors.length?COLORS[view.activeColor].name:'Tự do đánh bài'}</strong></div></div></div>
          <div className={`table-event ${toast?'event-muted':''}`} key={view.logs.at(-1)?.id} aria-live="polite"><Icon name={view.logs.at(-1)?.kind==='timeout'?'clock':view.logs.at(-1)?.kind==='uno'?'bolt':'cards'} size={15}/><span>{view.logs.at(-1)?.text||'Sẵn sàng bắt đầu.'}</span></div>
        </section>
        <section className={`hand-zone ${isMyTurn?'active-hand':''}`} aria-label="Bài trên tay bạn"><div className="hand-heading"><div className="you-label"><span className="avatar your-avatar">◇</span><div><strong>Bạn <span>{view.hand.length} lá</span>{view.players[view.me].power!==undefined&&<b className={`power-indicator ${view.players[view.me].power?'':'red-power'}`}>{view.players[view.me].power?'Power xanh':'Power đỏ'}</b>}</strong><small>{view.players[view.me].unoDeclared&&view.hand.length===1?'Đã hô UNO!':view.phase==='drawn'&&isMyTurn?'Chỉ lá vừa rút có thể đánh.':isMyTurn?`${view.playableIds.length} lá có thể đánh`:'Một nước đi hay đang chờ bạn.'}</small></div></div><div className="hand-tools">{view.hand.some(c=>c.back)&&<button className="text-button" onClick={()=>setModal('backs')}><Icon name="eye" size={16}/>Mặt còn lại</button>}<button className={`text-button ${sortHand?'active':''}`} onClick={()=>setSortHand(!sortHand)}><Icon name="list" size={16}/>{sortHand?'Theo màu':'Sắp xếp'}</button><button className="text-button mobile-log-button" onClick={()=>setShowLog(!showLog)}><Icon name="clock" size={16}/>Nhật ký</button></div></div>
          {view.players[view.me].eliminated&&<div className="pending-stack-banner"><Icon name="eye" size={18}/><span>Bạn đã bị loại vì có từ 25 lá. Bàn vẫn tiếp tục; bạn có thể xem các đối thủ đấu đến cuối ván.</span></div>}
          <StackAlert view={view}/>
          {view.canChallenge&&<div className="decision-banner"><div><Icon name="shield" size={21}/><span><strong>Bạn nhận {view.pending?.amount?`+${view.pending.amount}`:'một hình phạt Wild'}.</strong> Nghi ngờ đối thủ còn bài cùng màu trước đó?</span></div><div><button className="button outline" disabled={isOnline&&onlineBusy} onClick={()=>act({type:'challenge',player:view.me})}>Thách thức</button><button className="button primary" disabled={isOnline&&onlineBusy} onClick={()=>act({type:'accept',player:view.me})}>Nhận phạt</button></div></div>}
          {view.phase==='choose-color'&&isMyTurn&&<div className="opening-choice"><strong>Chọn màu để tiếp tục</strong><div className="inline-colors">{view.colors.map(c=><button key={c} style={{background:COLORS[c].hex}} onClick={()=>act({type:'choose-color',player:view.me,color:c})} aria-label={`Chọn ${COLORS[c].name}`}>{COLORS[c].symbol}<span>{COLORS[c].name}</span></button>)}</div></div>}
          {view.phase==='choose-target'&&isMyTurn&&<div className="opening-choice"><strong>Chọn người đổi bài</strong><div className="inline-targets">{view.players.map((p,i)=>i!==view.me&&!p.eliminated?<button className="button outline" key={p.id} onClick={()=>act({type:'choose-target',player:view.me,target:i,uno:unoArmed})}>{p.name} · {p.count} lá</button>:null)}</div></div>}
          <div className="hand-scroller" key={view.side}>{hand.map((card,i)=><button key={card.id} className={`hand-card ${view.playableIds.includes(card.id)?'playable':'unplayable'} ${view.drawnCardId===card.id?'just-drawn':''} ${pendingAction?.play?.card.id===card.id?'card-in-flight':''}`} style={{'--card-index':i} as CSSProperties} onClick={event=>chooseCard(card,event.currentTarget)} aria-disabled={isOnline&&onlineBusy} aria-label={`${faceLabel(card.face)}${view.drawnCardId===card.id?' · Vừa rút':''}${view.playableIds.includes(card.id)?' · Có thể đánh':' · Chưa thể đánh'}`} title={faceLabel(card.face)}><CardArt face={card.face}/>{view.drawnCardId===card.id&&<span className="drawn-badge">VỪA RÚT</span>}{view.playableIds.includes(card.id)&&<span className="playable-dot"/>}</button>)}</div>
          <div className="hand-actions"><div className="action-hint">{view.hand.length>8?<span>Vuốt ngang để xem tất cả lá bài.</span>:view.playableIds.length>0&&<span>Chọn một lá sáng viền để đánh.</span>}<small>Phím D: rút bài · U: hô UNO</small></div><div className="primary-actions">{view.catchable.map(target=><button className="button catch-button" key={target} onClick={()=>act({type:'catch',player:view.me,target})}><Icon name="eye" size={18}/> Bắt UNO · {view.players[target].name}</button>)}{view.canPass&&<button className="button outline" onClick={()=>act({type:'pass',player:view.me})}>Giữ bài, qua lượt</button>}{view.canAccept&&!view.canChallenge&&<button className={`button ${view.pending?.kind==='stack'?'stack-accept':'outline'}`} disabled={isOnline&&onlineBusy} onClick={()=>act({type:'accept',player:view.me})}><Icon name="bolt" size={18}/> Nhận phạt {view.pending?.amount?`+${view.pending.amount}`:''}</button>}<button className={`button draw-button ${view.canDraw&&!view.playableIds.length?'draw-required':''}`} disabled={!view.canDraw||isOnline&&onlineBusy} onClick={()=>act({type:'draw',player:view.me})}><Icon name="cards" size={19}/> Rút bài</button><button className={`uno-button ${unoArmed||view.players[view.me].unoDeclared?'armed':''} ${view.canCallUno?'urgent':''}`} onClick={callUno} aria-pressed={unoArmed} aria-label={unoArmed?'Đã chuẩn bị hô UNO':'Hô UNO'}><b>UNO!</b><span>{unoArmed?'ĐÃ SẴN SÀNG':view.canCallUno?'HÔ NGAY':'CÒN MỘT LÁ'}</span></button></div></div>
        </section>
      </div><aside className={`game-sidebar ${showLog?'mobile-visible':''}`}><div className="sidebar-section"><div className="sidebar-heading"><Icon name="cup" size={18}/><h3>Bảng điểm</h3><span>VÁN {round}</span></div><div className="score-list">{view.players.map((p,i)=><div key={p.id} className={i===view.me?'you-score':''}><span className="score-avatar" style={{color:BOT_COLORS[i%BOT_COLORS.length]}}>{BOT_GLYPHS[i%BOT_GLYPHS.length]}</span><strong>{p.name}</strong><b>{view.scores[i]}</b></div>)}</div>{goal>0&&<p className="sidebar-note">Người đầu tiên đạt {goal} điểm thắng trận.</p>}</div><div className="sidebar-section log-section"><div className="sidebar-heading"><Icon name="clock" size={18}/><h3>Trên bàn vừa có</h3></div><ol className="event-log" aria-label="Nhật ký công khai">{[...view.logs].reverse().slice(0,18).map((entry,i)=><li className={i===0?'latest':''} key={entry.id}><span className="log-marker">{entry.card?<span style={{background:COLORS[entry.card.color]?.hex}}/>:<Icon name={entry.kind==='win'?'cup':entry.kind==='uno'?'bolt':'cards'} size={14}/>}</span><div>{entry.text}<small>Lượt sự kiện {entry.id}</small></div></li>)}</ol></div><div className="sidebar-tip"><Icon name="spark" size={20}/><strong>Mẹo nhỏ, lợi thế lớn</strong><p>{legacyClassic?'Bạn có thể thách thức Wild +4 nếu nghi người đánh vẫn còn lá cùng màu.':PRESET_TIPS[view.mode]}</p><button className="text-button" onClick={()=>showRules(view.mode)}>Xem luật của ván</button></div><div className="autosave-note"><Icon name={isOnline?'shield':savedOk?'check':'info'} size={14}/>{isOnline?'Phòng được máy chủ giữ trạng thái':savedOk?'Ván được tự lưu trên thiết bị này':'Trình duyệt không cho phép lưu ván'}</div></aside></main>
    </>}

    {modal==='backs'&&view&&<Modal title="Mặt còn lại trên tay bạn." kicker="XEM TRƯỚC KHI TUNG FLIP" wide onClose={()=>setModal(null)}><p className="rules-intro">Mỗi cặp bên dưới là hai mặt của cùng một lá. Mặt đang úp ra ngoài cũng là mặt đối thủ nhìn thấy.</p><div className="own-card-pairs">{view.hand.filter(c=>c.back).map(c=><div key={c.id}><div><CardArt face={c.face}/><small>Đang chơi</small></div><span>⇄</span><div><CardArt face={c.back}/><small>Sau khi lật</small></div></div>)}</div></Modal>}
    {modal==='online'&&<Modal title={defaultRoomMode===GUILD_ID?`Phòng ${GUILD_TITLE}`:screen==='fuse-home'?`Phòng ${FUSE_TITLE}`:'Hội bạn đã đủ chưa?'} kicker="CHƠI CÙNG NHAU QUA PHÒNG RIÊNG" onClose={()=>setModal(null)}><OnlineSetup defaultMode={defaultRoomMode} onConnect={connectRoom} onEnded={exitEndedRoom}/></Modal>}
    {modal==='setup'&&<Modal title="Một ván theo ý bạn." kicker="CHỌN LUẬT. CHỌN ĐỐI THỦ. VÀO BÀN." wide onClose={()=>setModal(null)}><div className="setup-modes">{PRESETS.map(p=><button className={config.mode===p.id?'selected':''} onClick={()=>setMode(p.id)} key={p.id} style={{'--accent':p.color} as CSSProperties}><span>{p.symbol}</span><strong>{p.name}</strong><small>{p.adapted?'Chuyển thể web':p.id==='custom'?'Luật nhà':'Luật đã xác minh'}</small>{config.mode===p.id&&<Icon name="check" size={16}/>}</button>)}</div><div className="setup-body"><div className="setup-summary"><PresetArt mode={config.mode}/><span className="eyebrow">{getPreset(config.mode).kicker}</span><h3>{getPreset(config.mode).name}</h3><p>{getPreset(config.mode).detail}</p><div className="summary-chips"><span>{getPreset(config.mode).cards} lá bài</span><span>{getPreset(config.mode).deal||7} lá khởi đầu</span><span>Tự lưu</span></div><button className="text-button" onClick={()=>showRules(config.mode)}><Icon name="book" size={17}/> Đọc luật đầy đủ</button></div><div className="setup-options"><fieldset><legend>Số người trên bàn <span>Bao gồm bạn</span></legend><div className="segmented seat-options">{Array.from({length:getPreset(config.mode).max-getPreset(config.mode).min+1},(_,i)=>i+getPreset(config.mode).min).map(n=><button className={config.seats===n?'active':''} onClick={()=>setConfig(c=>({...c,seats:n}))} key={n}>{n} người</button>)}</div></fieldset><fieldset><legend>Độ khó của bot</legend><div className="difficulty-options">{DIFFICULTIES.map(d=><button className={config.difficulty===d.id?'active':''} onClick={()=>setConfig(c=>({...c,difficulty:d.id}))} key={d.id}><span className="radio-dot"/><span><strong>{d.name}</strong><small>{d.detail}</small></span></button>)}</div></fieldset><fieldset><legend>Chơi đến khi nào?</legend><div className="segmented"><button className={config.goal===0?'active':''} onClick={()=>setConfig(c=>({...c,goal:0}))}>Một ván nhanh</button><button className={config.goal>0?'active':''} onClick={()=>setConfig(c=>({...c,goal:getPreset(c.mode).matchTarget||500}))}>Tranh tài {getPreset(config.mode).matchTarget||500} điểm</button></div></fieldset><details className="advanced-settings"><summary>Seed để chơi lại cùng cách chia</summary><label><span>Để trống để tạo ván mới</span><input value={config.seed} maxLength={100} placeholder="Ví dụ: boardgems-cuoi-tuan" onChange={e=>setConfig(c=>({...c,seed:e.target.value}))}/></label></details></div></div>{getPreset(config.mode).adaptation&&<div className="adaptation-notice"><Icon name="info" size={20}/><p><strong>Về bản chuyển thể này.</strong> {getPreset(config.mode).adaptation}</p></div>}{config.mode==='custom'&&<div className="adaptation-notice"><Icon name="info" size={20}/><p>Quy ước web cho 7–0: đổi/chuyển tay bài trước khi xét thắng; người nhận tay rỗng thắng. Tay mới còn một lá cần hô UNO. Không bật cộng dồn, jump-in hay rút liên tục.</p></div>}<div className="modal-footer"><span><Icon name="people" size={18}/> Bạn + {config.seats-1} bot · {getPreset(config.mode).name}</span><button className="button primary" onClick={()=>start(config)}><Icon name="play" size={18}/> Vào bàn thôi</button></div></Modal>}
    {modal==='settings'&&<Modal title="Tùy chỉnh bàn chơi" onClose={()=>setModal(null)}><TableCustomization preferences={preferences} onChange={patch=>setPreferences(current=>({...current,...patch}))}/><div className="settings-list"><Toggle checked={preferences.sound} onChange={v=>{setPreferences(p=>({...p,sound:v}));sound('card',v);}} title="Âm thanh bàn chơi" description="Tiếng đánh bài, hô UNO và chiến thắng."/><Toggle checked={preferences.reducedMotion} onChange={v=>setPreferences(p=>({...p,reducedMotion:v}))} title="Giảm chuyển động" description="Giảm hiệu ứng, giữ nguyên nhịp xử lý luật."/><Toggle checked={preferences.colorSymbols} onChange={v=>setPreferences(p=>({...p,colorSymbols:v}))} title="Ký hiệu phân biệt màu" description="Chấm, hình thoi, tam giác và hình vuông trên lá."/><Toggle checked={preferences.highContrast} onChange={v=>setPreferences(p=>({...p,highContrast:v}))} title="Tương phản cao" description="Làm rõ chữ, viền bài và nút thao tác."/></div><div className="settings-preview"><CardArt face={{color:'red',kind:'number',value:7}} small/><CardArt face={{color:'yellow',kind:'number',value:5}} small/><CardArt face={{color:'green',kind:'skip'}} small/><CardArt face={{color:'blue',kind:'reverse'}} small/><span>Mỗi màu có một dấu hiệu riêng.</span></div><p className="modal-note">Cài đặt được nhớ trên trình duyệt này. {isOnline?'Phòng bạn bè tiếp tục theo lượt của mọi người.':'Ván đấu với bot tạm dừng khi bạn mở cửa sổ này.'}</p></Modal>}
    {modal==='rules'&&<Modal title={`Luật ${getPreset(ruleMode).name}`} kicker={getPreset(ruleMode).tag} wide onClose={()=>setModal(null)}><p className="rules-intro">{getPreset(ruleMode).detail}</p><ol className="rules-list">{ruleItems.map((text,i)=><li key={i}><span>{String(i+1).padStart(2,'0')}</span><p>{text}</p></li>)}</ol>{getPreset(ruleMode).adaptation&&<div className="adaptation-notice"><Icon name="info"/><p>{getPreset(ruleMode).adaptation}</p></div>}<div className="source-row"><Icon name="book"/><a href={getPreset(ruleMode).source} target="_blank" rel="noreferrer">Mở tài liệu luật chính thức Mattel</a><span>Kiểm tra 28/11/2026</span></div>{ruleMode==='classic'&&<p className="modal-note">Ấn bản 41940 · 108 lá. Quy tắc hai người được đối chiếu thêm với <a href="https://service.mattel.com/instruction_sheets/53641.pdf" target="_blank" rel="noreferrer">hướng dẫn Mattel 53641</a>. Cộng dồn +2 và Wild +4 là luật nhà của Boardgems.</p>}<div className="modal-footer"><span>Có thể xem lại luật bất cứ lúc nào.</span><button className="button primary" onClick={()=>setModal(null)}>Đã hiểu</button></div></Modal>}
    {modal==='help'&&<Modal title="Vào bàn trong một phút." kicker="CHÀO BẠN ĐẾN VỚI BOARDGEMS" wide onClose={()=>setModal(null)}><div className="help-steps"><div><div className="help-illustration"><CardArt face={{color:'red',kind:'number',value:7}} small/><CardArt face={{color:'blue',kind:'number',value:7}} small/></div><h3>Ghép một lá</h3><p>Cùng màu, số hoặc biểu tượng với lá trên bàn. Các lá đánh được sẽ sáng viền.</p></div><div><div className="help-illustration"><CardArt back small/><span className="help-plus">+1</span></div><h3>Rút nếu cần</h3><p>Rút một lá. Bạn có thể đánh lá vừa rút nếu hợp lệ, hoặc giữ lại và qua lượt.</p></div><div><div className="help-illustration"><span className="help-uno">UNO!</span></div><h3>Đừng quên hô</h3><p>Khi còn 2 lá, bấm UNO trước khi đánh. Quên hô có thể bị bắt rút thêm 2 lá.</p></div></div><div className="help-bottom"><Icon name="spark"/><p>Trong Classic, nối +2 bằng +2 hoặc Wild +4. Sau Wild +4, chỉ Wild +4 mới nối được. Người nhận phạt bốc toàn bộ tổng cộng dồn rồi mất lượt.</p></div><div className="modal-footer"><button className="text-button" onClick={()=>showRules('classic')}>Đọc toàn bộ luật Classic</button><button className="button primary" onClick={()=>{setModal('setup');setConfig(c=>({...c,mode:'classic',goal:c.goal?500:0,seed:''}));}}>Chọn ván đầu tiên</button></div></Modal>}
    {modal==='pause'&&<Modal title="Bàn chơi đang đợi bạn." kicker="TẠM NGHỈ MỘT CHÚT" onClose={()=>setModal(null)}><p className="pause-copy">{isOnline?'Phòng vẫn tiếp tục khi bạn mở menu. Ghế của bạn được giữ; dùng cùng tab để quay lại.':'Ván hiện tại đã được lưu. Bạn có thể về sân chơi và tiếp tục trên trình duyệt này bất cứ lúc nào.'}</p><div className="pause-actions"><button className="button primary" onClick={()=>setModal(null)}><Icon name="play"/> Tiếp tục ván</button><button className="button outline" onClick={goHome}><Icon name="home"/> Về sân chơi</button><button className="text-button" onClick={()=>{setConfig(c=>({...c,seed:''}));setModal('setup');}}>Tạo ván mới</button></div></Modal>}
    {selected&&view&&<Modal title={view.requirements[selected.id]?.canFlex?'Bạn muốn đánh thế nào?':view.requirements[selected.id]?.target?'Chọn nước đi của bạn.':'Chọn màu tiếp theo.'} kicker={KIND_NAMES[selected.face.kind]||'LÁ HÀNH ĐỘNG'} onClose={()=>setSelected(null)}><div className="selection-card"><CardArt face={selected.face}/></div>{view.requirements[selected.id]?.canFlex&&<><div className="flex-toggle"><button className={!selectedFlex?'active':''} disabled={view.requirements[selected.id]?.normalPlayable===false} onClick={()=>{setSelectedFlex(false);setSelectedTarget(null);setSelectedColor(null);}}>Chơi thường<small>Giữ trạng thái Power</small></button><button className={selectedFlex?'active':''} onClick={()=>{setSelectedFlex(true);setSelectedTarget(null);setSelectedColor(null);}}>Dùng Flex<small>Dùng Power xanh</small></button></div><p className="flex-card-note">{selected.face.altColor?`Flex cho phép dùng màu phụ ${COLORS[selected.face.altColor].name.toLowerCase()}. Màu chính vẫn quyết định lượt kế tiếp.`:KIND_NAMES[selected.face.kind]}{selected.face.powerFlip?' · Lá này có biểu tượng lật Power.':''}</p></>}{(selectedFlex?(view.requirements[selected.id]?.flexColor??view.requirements[selected.id]?.color):view.requirements[selected.id]?.color)&&<div className="color-options">{view.colors.map(c=><button key={c} style={{'--choice-color':COLORS[c].hex} as CSSProperties} className={selectedColor===c?'selected':''} onClick={()=>setSelectedColor(c)}><span>{COLORS[c].symbol}</span><strong>{COLORS[c].name}</strong>{selectedColor===c&&<Icon name="check" size={18}/>}</button>)}</div>}{(selectedFlex?(view.requirements[selected.id]?.flexTarget??view.requirements[selected.id]?.target):view.requirements[selected.id]?.target)&&<div className="target-options">{view.players.map((p,i)=>i===view.me||p.eliminated?null:<button key={p.id} className={selectedTarget===i?'selected':''} onClick={()=>setSelectedTarget(i)}><span style={{color:BOT_COLORS[i%BOT_COLORS.length]}}>{BOT_GLYPHS[i]}</span><strong>{p.name}</strong><small>{p.count} lá</small>{selectedTarget===i&&<Icon name="check" size={16}/>}</button>)}</div>}{view.requirements[selected.id]?.bluff&&!selectedFlex&&<p className="bluff-notice"><Icon name="info" size={18}/> Bạn còn lá cùng màu. Nước đánh này là bluff và có thể bị thách thức.</p>}{view.hand.length===2&&<label className="uno-checkbox"><input type="checkbox" checked={unoArmed} onChange={e=>setUnoArmed(e.target.checked)}/> Hô UNO cùng lúc đánh lá này</label>}<button className="button primary full-width" disabled={!!((selectedFlex?(view.requirements[selected.id]?.flexColor??view.requirements[selected.id]?.color):view.requirements[selected.id]?.color)&&!selectedColor||(selectedFlex?(view.requirements[selected.id]?.flexTarget??view.requirements[selected.id]?.target):view.requirements[selected.id]?.target)&&selectedTarget===null)} onClick={confirmCard}>Đánh lá này</button></Modal>}
    {reveal&&view?.challengeReveal&&<Modal title={view.challengeReveal.guilty?'Bạn đã bắt đúng bluff!':'Lá Wild đã được đánh hợp lệ.'} kicker="KẾT QUẢ THÁCH THỨC" onClose={()=>setRevealDismissed(true)}><p className="rules-intro">Đây là tay bài của {view.players[view.challengeReveal.player].name} tại thời điểm bị thách thức. Chỉ bạn được xem các lá này.</p><div className="reveal-cards">{view.challengeReveal.cards.map((face,i)=><CardArt key={i} face={face} small/>)}</div><p>{view.logs.at(-1)?.text}</p><button className="button primary full-width" onClick={()=>setRevealDismissed(true)}>Đã xem, tiếp tục</button></Modal>}
    {screen==='game'&&view&&completed&&!modal&&!reveal&&<Modal title={view.phase==='stalled'?'Bàn đang hết đường rút.':view.winner===view.me?'Một ván quá đẹp!':`${view.players[view.winner!].name} thắng ván!`} kicker={view.phase==='stalled'?'CHƯA CÓ NGƯỜI THẮNG':view.winner===view.me?'CHIẾN THẮNG THUỘC VỀ BẠN':'MỖI VÁN LÀ MỘT BẤT NGỜ'} onClose={goHome} className="result-modal"><div className="result-emblem">{view.winner===view.me&&!preferences.reducedMotion&&<CinematicBurst amount={14} tint="#ffcf67" delay={120}/>}<Icon name={view.phase==='stalled'?'cards':'cup'} size={58}/></div>{view.phase==='stalled'?<p>Chồng rút và chồng bỏ không còn đủ lá để tiếp tục. Ván này không được tự động tính thắng. Bạn có thể bắt đầu ván mới.</p>:<><div className="result-score"><b>+{view.roundScore}</b><span>điểm cho {view.players[view.winner!].name}</span></div><div className="result-stats"><div><b>{view.stats.turns}</b><span>Lượt chơi</span></div><div><b>{view.stats.played[view.me]}</b><span>Lá bạn đánh</span></div><div><b>{view.stats.challenges[view.me]}</b><span>Thách thức</span></div></div><div className="result-rankings">{view.players.map((p,i)=>({p,i})).sort((a,b)=>view.scores[b.i]-view.scores[a.i]).map(({p,i},rank)=><div key={p.id}><span>{rank+1}</span><strong>{p.name}</strong><small>{p.count} lá còn lại</small><b>{view.scores[i]} điểm</b></div>)}</div>{goal>0&&<p className="match-note">{Math.max(...view.scores)>=goal?`${view.players[view.scores.indexOf(Math.max(...view.scores))].name} đã đạt đích ${goal} điểm và thắng trận!`:`Trận đấu tiếp tục đến ${goal} điểm.`}</p>}</>}<div className="result-actions"><button className="button outline" onClick={goHome}>Về sân chơi</button>{isOnline?<button className="button primary" disabled={onlineBusy} onClick={()=>{if(room!.me.isHost)void mutateRoom('rematch');else setScreen('room');}}>{room!.me.isHost?'Ván mới cùng phòng':'Về phòng chờ'}</button>:goal>0&&Math.max(...view.scores)<goal&&view.phase!=='stalled'?<button className="button primary" onClick={()=>{session.current!.nextRound();setRevealDismissed(false);setUnoArmed(false);refresh();}}><Icon name="play" size={18}/> Ván tiếp theo</button>:<button className="button primary" onClick={()=>start({...session.current!.config,seed:''})}><Icon name="refresh" size={18}/> Chơi lại</button>}</div></Modal>}
    {catalogDetail&&(()=>{const e=catalog.find(x=>x.id===catalogDetail);if(!e)return null;const p=PRESETS.find(x=>x.id===e.id);return <Modal title={e.name} kicker={p?'CÓ THỂ VÀO BÀN':e.status==='verified'?'ĐÃ ĐỌC TÀI LIỆU LUẬT':'ĐANG XÁC MINH'} wide onClose={()=>setCatalogDetail(null)}><p className="rules-intro">{e.summary}</p><dl className="catalog-facts"><div><dt>Mã sản phẩm</dt><dd>{e.sku}</dd></div><div><dt>Ấn bản</dt><dd>{e.edition}</dd></div><div><dt>Số người</dt><dd>{e.players}</dd></div><div><dt>Bộ bài / thành phần</dt><dd>{e.deck}</dd></div><div><dt>Quan hệ với UNO</dt><dd>{e.relationship}</dd></div><div><dt>Chuyển lên web</dt><dd>{e.adaptation}</dd></div></dl>{e.gaps&&<div className="adaptation-notice"><Icon name="info"/><p><strong>Phần còn thiếu: </strong>{e.gaps}</p></div>}<div className="catalog-sources"><h3>Nguồn đối chiếu</h3>{e.sources.map((s,i)=><a key={i} href={s.url} target="_blank" rel="noreferrer"><Icon name="book" size={16}/>{s.label}</a>)}<small>Kiểm tra ngày {e.checkedAt}</small></div><div className="modal-footer"><span>{p?(p.adapted?'Bản chuyển thể web đang chơi được.':'Chế độ đang chơi được.'):'Chưa có engine hoàn chỉnh cho phiên bản này.'}</span>{p&&<button className="button primary" onClick={()=>{setMode(p.id);setCatalogDetail(null);setModal('setup');}}>Chọn chế độ này</button>}</div></Modal>;})()}
    {endedRoom&&<Modal className="room-ended" title={endedRoom.code==='PLAYER_KICKED'?'Bạn đã bị mời ra':'Phòng đã đóng'} onClose={()=>setEndedRoom(null)}><p>{endedRoom.message}</p><button className="button primary" onClick={()=>setEndedRoom(null)}>Về sân chơi</button></Modal>}
    {toast&&<div className="toast" role="status"><Icon name="info" size={19}/><span>{toast}</span><button onClick={()=>setToast('')} aria-label="Đóng thông báo"><Icon name="close" size={16}/></button></div>}
  </div>;
}
