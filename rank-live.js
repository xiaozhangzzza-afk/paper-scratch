(function(root){
 "use strict";
 // A public SSE carries only rank revision invalidation, never an account credential.
 // Fetching the authenticated snapshot is independent, and one request at a time.
 const POLL_MS=5000,RETRY_STREAM_MS=30000,HELLO_MS=10000,HEARTBEAT_MS=20000;
 function create(options){
  const {request,render,status,streamUrl}=options;
  const now=options.now||Date.now,online=options.online||(()=>typeof navigator==="undefined"||navigator.onLine!==false),setTimer=options.setTimer||setTimeout,clearTimer=options.clearTimer||clearTimeout;
  const sourceFactory=options.sourceFactory||(typeof EventSource==="function"?(url)=>new EventSource(url):null);
  let active=false,generation=0,source=null,timer=null,watch=null,retryAt=0,streamProof=false,streamLast=0,inflight=false,queued=false,lastData=null,lastReceived=0,revision=null,pendingRevision=null,mode='idle';
  function emit(kind,error){mode=kind;status({kind,error:dataError(error),httpStatus:error?.status||null,lastReceived,hasData:!!lastData,stream:streamProof});}
  function dataError(e){return e?String(e.message||e):''}
  function clearSchedule(){if(timer!==null){clearTimer(timer);timer=null}}
  function clearWatch(){if(watch!==null){clearTimer(watch);watch=null}}
  function closeSource(){clearWatch();if(source){try{source.close()}catch{}source=null}streamProof=false;streamLast=0}
  function schedulePoll(ms=POLL_MS){clearSchedule();if(!active)return;const epoch=generation;timer=setTimer(()=>{timer=null;if(active&&epoch===generation)tickPoll()},ms)}
  function watchdog(ms){clearWatch();if(!active||!source)return;const epoch=generation,s=source;watch=setTimer(()=>{watch=null;if(active&&epoch===generation&&s===source)fallback('实时连接未响应')},ms)}
  function connect(){
   if(!active||!online()||!sourceFactory||source)return;
   const epoch=generation;let s;
   try{s=sourceFactory(streamUrl);source=s;streamProof=false;streamLast=0;
    const receive=e=>{
     if(!active||epoch!==generation||s!==source)return;
     let signal;try{signal=JSON.parse(e.data)}catch{return}
     if(signal?.revision===undefined||signal.revision===null)return;
     streamProof=true;streamLast=now();watchdog(HEARTBEAT_MS);
     // A stale heartbeat from an old connection cannot overwrite a new rendered snapshot.
     if(String(signal.revision)!==String(revision)||!lastData){pendingRevision=String(signal.revision);refresh('event')}
     else{pendingRevision=null;clearSchedule();if(lastReceived){lastReceived=now();emit('live')}}
    };
    s.addEventListener('leaderboard',receive);
    s.addEventListener('heartbeat',receive);
    // Some proxies convert named SSE events to unnamed message events.
    s.onmessage=receive;
    s.onerror=()=>{if(active&&epoch===generation&&s===source)fallback('实时连接中断')};
    watchdog(HELLO_MS);
   }catch(e){if(s)try{s.close()}catch{}source=null;fallback(e)}
  }
  function fallback(reason){
   const proved=streamProof;closeSource();retryAt=now()+(proved?POLL_MS:RETRY_STREAM_MS);
   if(!active)return;
   emit(lastReceived?'reconnecting':'connecting',reason);
   if(!online()){emit('offline');schedulePoll();return}
   refresh('fallback');
  }
  function valid(data){return data&&Array.isArray(data.entries)&&data.virtualOnly===true}
  async function refresh(trigger='manual'){
   if(!active)return;
   if(!online()){emit('offline');schedulePoll();return}
   if(inflight){queued=true;return}
   inflight=true;queued=false;const epoch=generation,signalBefore=pendingRevision;
   if(!lastReceived)emit('connecting');
   try{
    const data=await request();
    if(!active||epoch!==generation)return;
    if(!valid(data))throw new Error('排行榜响应格式不完整');
    lastData=data;lastReceived=now();revision=data.revision===undefined||data.revision===null?null:String(data.revision);
    render(data,lastReceived);
    if(pendingRevision===revision||pendingRevision===signalBefore)pendingRevision=null;
    if(streamProof&&revision!==null){emit('live');clearSchedule()}else{emit('poll');schedulePoll()}
   }catch(err){
    if(!active||epoch!==generation)return;
    if(err?.status===401&&options.sessionExpired)options.sessionExpired(err);
    if(!active||epoch!==generation)return;
    if(source){closeSource();retryAt=now()+RETRY_STREAM_MS}
    emit(online()?'stale':'offline',err);schedulePoll();
   }finally{
    if(active&&epoch===generation){inflight=false;const again=queued;queued=false;
      if(again&&online()){refresh('queued')}
    }
   }
  }
  function tickPoll(){
   if(!active)return;
   if(!online()){emit('offline');schedulePoll();return}
   if(!source&&sourceFactory&&now()>=retryAt)connect();
   refresh('poll');
  }
  function start(){
   if(active){refresh('open');return}
   active=true;generation++;inflight=queued=false;retryAt=0;
   lastData=null;lastReceived=0;revision=pendingRevision=null;
   emit(online()?'connecting':'offline');
   if(online()){connect();refresh('start')}else schedulePoll();
  }
  function stop(){
   active=false;generation++;inflight=queued=false;clearSchedule();closeSource();pendingRevision=null;mode='idle';
  }
  function identityChanged(){const wasActive=active;stop();if(wasActive)start()}
  function networkChanged(){
   if(!active)return;
   if(!online()){closeSource();clearSchedule();emit('offline');schedulePoll();return}
   retryAt=0;emit('reconnecting');connect();refresh('online');
  }
  return Object.freeze({start,stop,refresh,identityChanged,networkChanged,state:()=>({active,mode,revision,lastReceived,stream:streamProof,lastData})});
 }
 root.PaperRankLive=Object.freeze({create,POLL_MS,RETRY_STREAM_MS,HELLO_MS,HEARTBEAT_MS});
})(typeof window==='undefined'?globalThis:window);
