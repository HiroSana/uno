import type { RoomSnapshot } from '../server/types.ts';
import type { GameAction } from '../game/types.ts';
import type { RoomMode } from '../server/types.ts';

interface Credentials {code:string;token:string;name:string;}
interface PendingRequest {path:string;body:Record<string,unknown>;}
const CREDENTIAL_KEY='boardgems.room.v1';
const PENDING_KEY='boardgems.room-pending.v1';
export function readRoomCredentials(code?:string):Credentials|null {
  function read(storage:Storage,key:string):Credentials|null {
    const c=JSON.parse(storage.getItem(key)||'null');
    return c&&typeof c.code==='string'&&typeof c.token==='string'&&(!code||c.code===code)?c:null;
  }
  try{const current=read(sessionStorage,CREDENTIAL_KEY);if(current)return current;}catch{}
  try{return read(localStorage,code?`${CREDENTIAL_KEY}.${code}`:CREDENTIAL_KEY);}catch{return null;}
}
export class RoomError extends Error {
  room?:RoomSnapshot;
  code?:string;
  status?:number;
  constructor(message:string,room?:RoomSnapshot,code?:string,status?:number){super(message);this.room=room;this.code=code;this.status=status;}
}
export function roomEnded(error:unknown):error is RoomError & {code:'PLAYER_KICKED'|'ROOM_EXPIRED'} {
  return error instanceof RoomError&&(error.code==='PLAYER_KICKED'||error.code==='ROOM_EXPIRED');
}
interface RoomResponse {room:RoomSnapshot;token?:string;duplicate?:boolean;}
async function request(path:string,token?:string,body?:Record<string,unknown>,knownRoom?:RoomSnapshot):Promise<RoomResponse>{
  const response=await fetch(path,{method:body?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout?.(12_000),headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(response.status===204&&knownRoom)return {room:knownRoom};
  const data=await response.json().catch(()=>({error:'Máy chủ chưa trả về dữ liệu hợp lệ.'}));
  if(!response.ok)throw new RoomError(data.error||'Không thực hiện được thao tác.',data.room,data.code,response.status);
  if(!data.room)throw new RoomError('Máy chủ chưa trả về trạng thái phòng.');
  return data;
}
/** Browser keeps only its opaque seat token and its permitted view; never the full game. */
export class RoomClient {
  credentials:Credentials;
  snapshot:RoomSnapshot|null=null;
  private pending:PendingRequest|null=null;
  private flushing:Promise<RoomSnapshot>|null=null;
  private polling:Promise<RoomSnapshot>|null=null;
  get hasPendingMutation():boolean {return this.pending!==null;}
  constructor(credentials:Credentials){
    this.credentials=credentials;
    try{sessionStorage.setItem(CREDENTIAL_KEY,JSON.stringify(credentials));const p=JSON.parse(sessionStorage.getItem(PENDING_KEY)||'null');if(p?.path?.startsWith(`/api/rooms/${credentials.code}/`))this.pending=p;}catch{}
    try{
      const saved=JSON.stringify(credentials);
      localStorage.setItem(CREDENTIAL_KEY,saved);
      localStorage.setItem(`${CREDENTIAL_KEY}.${credentials.code}`,saved);
    }catch{}
  }
  static async create(name:string,mode:RoomMode){
    const data=await request('/api/rooms',undefined,{name,mode});
    const client=new RoomClient({code:data.room.code,token:data.token!,name});client.snapshot=data.room;return client;
  }
  static async join(code:string,name:string){
    const data=await request(`/api/rooms/${code.toUpperCase().trim()}/join`,undefined,{name});
    const client=new RoomClient({code:data.room.code,token:data.token!,name});client.snapshot=data.room;return client;
  }
  private rememberPending(value:PendingRequest|null){this.pending=value;try{value?sessionStorage.setItem(PENDING_KEY,JSON.stringify(value)):sessionStorage.removeItem(PENDING_KEY);}catch{}}
  private acceptSnapshot(room:RoomSnapshot):RoomSnapshot {
    if(room.code!==this.credentials.code)throw new RoomError('Máy chủ trả về sai phòng. Hãy kết nối lại.');
    if(!this.snapshot||room.version>this.snapshot.version)this.snapshot=room;
    return this.snapshot;
  }
  private flush():Promise<RoomSnapshot>{
    if(this.flushing)return this.flushing;
    const pending=this.pending;if(!pending)return Promise.reject(new Error('Không có thao tác chờ.'));
    let operation!:Promise<RoomSnapshot>;
    operation=(async()=>{
      try{
        const data=await request(pending.path,this.credentials.token,pending.body);
        const room=this.acceptSnapshot(data.room);
        // A response only owns the pending request it actually sent.
        if(this.pending===pending)this.rememberPending(null);
        return room;
      }catch(error){
        if(error instanceof RoomError){
          const definitive=error.status!==undefined&&error.status>=400&&error.status<500&&![408,429].includes(error.status);
          if(definitive&&this.pending===pending)this.rememberPending(null);
          if(error.room)error.room=this.acceptSnapshot(error.room);
        }
        throw error;
      }finally{if(this.flushing===operation)this.flushing=null;}
    })();
    this.flushing=operation;
    return operation;
  }
  sync():Promise<RoomSnapshot>{
    if(this.pending)return this.flush();
    if(this.polling)return this.polling;
    let operation!:Promise<RoomSnapshot>;
    operation=(async()=>{
      try{
        const knownRoom=this.snapshot;
        const query=knownRoom?`?since=${knownRoom.version}`:'';
        const data=await request(`/api/rooms/${this.credentials.code}${query}`,this.credentials.token,undefined,knownRoom??undefined);
        return this.acceptSnapshot(data.room);
      }finally{if(this.polling===operation)this.polling=null;}
    })();
    this.polling=operation;
    return operation;
  }
  async mutate(action:string,body:Record<string,unknown>={}):Promise<RoomSnapshot>{
    if(this.pending)throw new RoomError('Một thao tác đang chờ kết nối lại. Hãy đợi trạng thái được đồng bộ.');
    this.rememberPending({path:`/api/rooms/${this.credentials.code}/${action}`,body:{...body,actionId:crypto.randomUUID()}});
    return this.flush();
  }
  async act(action:GameAction){
    const {player:_,...permitted}=action;
    return this.mutate('action',{action:permitted,expectedRevision:this.snapshot?.view?.revision});
  }
}
