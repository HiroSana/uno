let ctx:AudioContext|undefined;
let paperNoise:AudioBuffer|undefined;

export function unlockSound(enabled:boolean) {
  if(!enabled)return;
  try {
    ctx??=new AudioContext();
    if(ctx.state==='suspended')void ctx.resume().catch(()=>{});
  } catch { /* Sound is optional and never changes engine state. */ }
}

function cardImpact(context:AudioContext,at:number,volume:number) {
  if(!paperNoise){
    paperNoise=context.createBuffer(1,Math.ceil(context.sampleRate*.08),context.sampleRate);
    const samples=paperNoise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  }
  // A paper swish first, followed by the low slap and the bright edge click.
  const layers=[
    {offset:0,frequency:2850,attack:.009,decay:.026,peak:.1},
    {offset:.019,frequency:540,attack:.001,decay:.043,peak:.68},
    {offset:.020,frequency:3900,attack:.001,decay:.013,peak:.27}
  ];
  for(const layer of layers){
    const start=at+layer.offset;
    const noise=context.createBufferSource();
    const filter=context.createBiquadFilter();
    const gain=context.createGain();
    noise.buffer=paperNoise;
    filter.type='bandpass';
    filter.frequency.value=layer.frequency;
    filter.Q.value=.65;
    gain.gain.setValueAtTime(.001,start);
    gain.gain.linearRampToValueAtTime(layer.peak*volume,start+layer.attack);
    gain.gain.exponentialRampToValueAtTime(.001,start+layer.decay);
    noise.connect(filter).connect(gain).connect(context.destination);
    noise.start(start);
    noise.stop(start+layer.decay);
  }
}

export function sound(kind:'card'|'combo'|'draw'|'uno'|'win'|'error',enabled:boolean,delay=0) {
  if(!enabled)return;
  unlockSound(enabled);
  try {
    const context=ctx;
    if(!context)return;
    const now=context.currentTime+delay;
    if(kind==='card'||kind==='combo'){
      cardImpact(context,now,.85);
      if(kind==='combo'){
        cardImpact(context,now+.079,.57);
        cardImpact(context,now+.147,.41);
        const bass=context.createOscillator(), gain=context.createGain();
        bass.type='triangle';
        bass.frequency.setValueAtTime(116,now);
        bass.frequency.exponentialRampToValueAtTime(41,now+.29);
        gain.gain.setValueAtTime(.001,now);
        gain.gain.linearRampToValueAtTime(.16,now+.018);
        gain.gain.exponentialRampToValueAtTime(.001,now+.34);
        bass.connect(gain).connect(context.destination);
        bass.start(now);bass.stop(now+.35);
      }
      return;
    }
    const melodies={draw:[260,330],uno:[660,880,1100],win:[523,659,784,1047],error:[180,140]};
    melodies[kind].forEach((hz,i)=>{
      const osc=context.createOscillator(),gain=context.createGain();
      osc.type='sine';osc.frequency.value=hz;
      gain.gain.setValueAtTime(0,now+i*.09);gain.gain.linearRampToValueAtTime(.055,now+i*.09+.012);gain.gain.exponentialRampToValueAtTime(.001,now+i*.09+.17);
      osc.connect(gain);gain.connect(context.destination);osc.start(now+i*.09);osc.stop(now+i*.09+.2);
    });
  } catch { /* Sound is optional and never changes engine state. */ }
}
