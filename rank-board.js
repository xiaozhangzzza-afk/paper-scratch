'use strict';
const rankApi='https://ofowyiyqlsepgxvtaiqc.supabase.co/functions/v1/paper-rank';
const rankDialog=$('rankDialog');
const rankStatus=$('rankStatus');
let rankToken='',rankHealth=null,rankProfile=null,rankBusy=false,rankAuthMode='login';
let rankViewOwner='',rankSessionKind='account',rankRestoreTimer=null,rankRestoreRunning=false,rankRestoring=false,rankRestoreEpoch=0,rankHealthPending=null,lastRankHealthAttempt=0,rankRenderedAt=0,rankPublicRows=new Map(),rankSelf=null,rankIdentityEpoch=0;
const guestKeyStorage='paper-rank-guest-key-v1',guestActiveStorage='paper-rank-guest-active-v1',guestKindStorage='paper-rank-session-kind-v1';
let rankMetric='peak',rankSnapshot=null,rankProfileExpanded=false;
let guestMemoryKey='',rankEntryPending=false;const rankAccountStorage='paper-rank-account-session-v1';
function rankLocal(k,v){try{if(v===undefined)return localStorage.getItem(k)||'';v===null?localStorage.removeItem(k):localStorage.setItem(k,v);return true}catch{return v===undefined?'':false}}
function guestKey(make=false){
 let key=rankLocal(guestKeyStorage)||guestMemoryKey;
 if(/^[0-9a-f]{64}$/.test(key))return key;
 if(!make)return '';
 if(!globalThis.crypto?.getRandomValues)throw new Error('此浏览器无法安全创建联网游客身份，请尝试注册账号。');
 key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 guestMemoryKey=key;rankLocal(guestKeyStorage,key);return key;
}
function rememberSession(kind,token,username){
 rankSessionKind=kind;rankToken=token;rankStore('paper-rank-token',token);rankStore(guestKindStorage,kind);rankLocal(rankAccountStorage,kind==='account'?token:null);
 if(username!==undefined)rankStore('paper-rank-username',username);
 rankLocal(guestActiveStorage,kind==='guest'?'1':null);
 rankIdentityEpoch++;rankSnapshot=null;rankSelf=null;renderRankSelf(null);clearOwnRows();rankLive.identityChanged();
}
function clearSession(forgetGuest=false){
 rankToken='';rankStore('paper-rank-token',null);rankStore(guestKindStorage,null);rankLocal(rankAccountStorage,null);rankLocal(guestActiveStorage,null);
 if(forgetGuest){rankLocal(guestKeyStorage,null);rankLocal('paper-rank-guest-view-v1',null);guestMemoryKey=''}
 rankRestoreEpoch++;clearTimeout(rankRestoreTimer);rankRestoreTimer=null;rankRestoring=false;rankIdentityEpoch++;rankSnapshot=null;rankSelf=null;renderRankSelf(null);clearOwnRows();rankLive.identityChanged();
}
function rankStore(k,v){try{v===null?sessionStorage.removeItem(k):sessionStorage.setItem(k,v)}catch{}}
function rankStored(k){try{return sessionStorage.getItem(k)||''}catch{return ''}}
function rankText(s){rankStatus.textContent=s;rankStatus.classList.toggle('rank-quiet',!!rankProfile&&(/^(已登录 · 独立在线模拟账本同步完成。|联网游客身份已保存，独立账本已连接。)$/.test(s)||(!rankProfileExpanded&&s==='榜单设置已保存。')))}
const authFeedback=document.createElement('p');
authFeedback.id='rankAuthFeedback';authFeedback.setAttribute('role','status');authFeedback.setAttribute('aria-live','polite');
Object.assign(authFeedback.style,{fontSize:'13px',lineHeight:'1.5',margin:'6px 0 8px',overflowWrap:'anywhere'});
$('rankLogin').before(authFeedback);
$('rankAuthForm').noValidate=true;
const rankEntryActions=document.createElement('div');
rankEntryActions.id='rankEntryActions';rankEntryActions.className='rank-actions';rankEntryActions.hidden=true;rankEntryActions.style.margin='12px 0';
const rankEnterGame=document.createElement('button');rankEnterGame.type='button';rankEnterGame.textContent='进入游戏';rankEnterGame.hidden=true;
const rankOfflineEntry=document.createElement('button');rankOfflineEntry.type='button';rankOfflineEntry.textContent='仅本地试玩（不参与全服榜）';rankOfflineEntry.style.fontSize='12px';
rankEntryActions.append(rankEnterGame,rankOfflineEntry);$('rankProfile').after(rankEntryActions);
rankEnterGame.onclick=()=>finishRankEntry();
rankOfflineEntry.onclick=()=>{if(rankBusy||rankRestoring)return;finishRankEntry()};
function refreshRankEntry(){
 rankEntryActions.hidden=!rankEntryPending;rankEntryActions.style.display=rankEntryPending?'flex':'none';
 rankEnterGame.hidden=!rankProfile;rankOfflineEntry.hidden=!!rankProfile||rankRestoring||rankBusy;
 $('rankClose').hidden=rankEntryPending;
 rankDialog.querySelector('h2').textContent=rankEntryPending?'欢迎来到纸上乐 · 登录 / 注册':'在线排行榜';
}
function startRankEntry(){rankEntryPending=true;refreshRankEntry();openRank()}
function finishRankEntry(){rankEntryPending=false;refreshRankEntry();closeRank(true)}

function authFeedbackText(message='',error=false){authFeedback.textContent=message;authFeedback.style.color=error?'#ffb7ad':'#c7e4d4'}
function authValidationMessage(mode,username,password){
 if(!/^[a-zA-Z0-9_-]{3,24}$/.test(username))return '用户名须为3–24位英文字母、数字、_ 或 -（不能含中文或空格）。';
 if(!password||password.length>128||(mode!=='login'&&password.length<12))return mode==='login'?'请输入有效密码（最多128个字符）。':'请设置12–128个字符的密码。';
 if(mode==='register'&&!$('rankConsent').checked)return '请先勾选同意隐私说明和虚拟游戏声明。';
 if(mode==='reset'&&!/^[0-9a-f]{64}$/i.test($('rankRecoveryInput').value.trim()))return '请输入注册时保存的64位恢复码。';
 return '';
}
function friendlyAuthError(err){
 if(err?.name==='TypeError'||/failed to fetch|networkerror|load failed|network request failed/i.test(err?.message||''))return '无法访问注册服务。请检查网络，然后重试；也可点下方“网络诊断”。';
 return err?.message||'账号操作失败，请重试。';
}
async function rankRequest(path,body,opts={}){
 const options={method:body===undefined?'GET':'POST',headers:{Accept:'application/json'},cache:'no-store'};
 const controller=typeof AbortController==='function'?new AbortController():null,timeout=path==='/api/leaderboard'?4500:20000;
 let timer=null;if(controller)options.signal=controller.signal;
 if(body!==undefined){options.headers['Content-Type']='application/json';options.body=JSON.stringify(body)}
 if(rankToken&&!opts.anonymous&&!path.startsWith('/api/auth/'))options.headers.Authorization='Bearer '+rankToken;
 let timedOut=false;
 const perform=async()=>{const r=await fetch(rankApi+path+(path.includes("?")?"&":"?")+"rules=6",options);let j;try{j=await r.json()}catch{const e=new Error(r.status===403?'站点拒绝访问（403），可能为网站访问限制。':'排行榜服务器返回非 JSON 响应');e.status=r.status;throw e}if(!r.ok){const e=new Error(r.status===403?'站点拒绝访问（403），可能为网站访问限制。':j.error||'排行榜连接失败');e.status=r.status;throw e}return j};
 try{
  if(controller||path==='/api/leaderboard')return await Promise.race([perform(),new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;controller?.abort();reject(new Error('服务器连接超时'))},timeout)})]);
  return await perform();
 }catch(e){if(timedOut)throw new Error('服务器连接超时');throw e}finally{if(timer!==null)clearTimeout(timer)}
}
function authMode(mode){
 if(rankBusy||rankRestoring)return;rankAuthMode=mode;const reg=mode==='register',reset=mode==='reset';authFeedbackText(reg?'请使用至少12个字符的密码，并勾选同意隐私说明。':'');
 $('rankConsentRow').hidden=!reg;$('rankRecoveryRow').hidden=!reset;$('rankPassword').autocomplete=mode==='login'?'current-password':'new-password';
 $('rankPassword').value='';$('rankRecoveryInput').value='';$('rankConsent').checked=false;$('rankPrivateAtRegister').checked=false;
 $('rankLogin').textContent=reg?'创建账号':reset?'重置密码':'登录';
 document.querySelectorAll('[data-rank-auth]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.rankAuth===mode)));
}
function showRecovery(code){
 if(!code)return;$('rankRecoveryCode').value=code;$('rankRecoveryPanel').hidden=false;
}
async function submitRankAuth(e){
 e.preventDefault();if(rankBusy||rankRestoring)return;
 const username=$('rankUsername').value.trim(),password=$('rankPassword').value,mode=rankAuthMode;
 const validation=authValidationMessage(mode,username,password);
 if(validation){authFeedbackText(validation,true);return}
 rankBusy=true;syncRankAuthAvailability();
 authFeedbackText('正在连接账号服务器，请稍候…');
 try{
  if(!rankHealth?.database||!rankHealth?.localAuth){
   await refreshRankHealth();
   if(!rankHealth)throw new Error('暂时无法连接账号服务器，请检查网络后重试。');
   if(!rankHealth.database||!rankHealth.localAuth)throw new Error('账号服务器暂不可用，请稍后重试。');
  }
  authFeedbackText(mode==='register'?'正在创建账号，请勿重复提交…':mode==='login'?'正在登录…':'正在重置密码…');
  let payload={username,password};if(mode==='register'){payload.accept=$('rankConsent').checked;payload.publicRanking=!$('rankPrivateAtRegister').checked;payload.publicNoticeVersion='rank-share-v1';}if(mode==='reset')payload.recoveryCode=$('rankRecoveryInput').value.trim();
  const result=await rankRequest('/api/auth/'+mode,payload);
  if(!result?.token)throw new Error('账号服务未返回会话');
  if(!rankedMode&&ticket&&!ticket.done)persistMask(true);
  rememberSession('account',result.token,username);
  $('rankPassword').value='';$('rankRecoveryInput').value='';
  showRecovery(result.recoveryCode);
  authFeedbackText(mode==='register'?'账号创建成功，正在同步存档…':'身份验证成功，正在同步存档…');
  rankRestoring=true;transactionBusy=true;update();const restored=await restoreRankSession();
  if(restored&&result.recoveryCode)$('rankRecoveryPanel').scrollIntoView({block:'nearest',behavior:'instant'});
  else if(restored&&rankEntryPending)finishRankEntry();
  if(!restored)authFeedbackText('身份验证成功，正在重连并恢复存档，请勿重复注册。',true);
 }catch(err){const message=friendlyAuthError(err);authFeedbackText(message,true);rankText(message)}
 finally{rankBusy=false;syncRankAuthAvailability()}
}
const motionOK=()=>typeof matchMedia!=='function'||!matchMedia('(prefers-reduced-motion: reduce)').matches;
function makeRankRow(){
 const d=document.createElement('div');d.className='rank-row';d.setAttribute('role','row');
 for(let i=0;i<5;i++){const x=document.createElement('span');x.setAttribute('role','cell');d.append(x)}return d;
}
function finiteRank(v){const n=Number(v);return Number.isFinite(n)&&n>0?Math.floor(n):null}
function yuan(v){let n=Number(v);return Number.isFinite(n)?'¥'+n.toLocaleString('zh-CN'):'—'}
function clearOwnRows(){for(const node of rankPublicRows.values()){if(node.classList.contains('rank-own-row')){node.classList.remove('rank-own-row');node.removeAttribute('aria-current');if(node.children[1]?.textContent.endsWith(' · 我'))node.children[1].textContent=node.children[1].textContent.slice(0,-4)}}}
function renderRankRows(entries,self){
 const el=$('rankEntries'),seen=new Set(),oldRects=new Map(),priorRanks=new Map(),motion=motionOK();
 for(const [id,node] of rankPublicRows){if(motion&&node.isConnected)oldRects.set(id,node.getBoundingClientRect());priorRanks.set(id,Number(node.dataset.rank)||0)}
 const next=new Map(),order=[];
 if(!entries.length){el.replaceChildren();const p=document.createElement('p');p.textContent='暂无已公开的联网成绩。';el.append(p);rankPublicRows=next;return}
 for(const row of entries.slice(0,100)){
  const n=finiteRank(row.rank);if(!n)continue;
  // Legacy snapshots without a stable public identifier can still be displayed but never falsely highlighted.
  const stable=typeof row.publicId==='string'&&row.publicId.length>0;
  const id=stable?'id:'+row.publicId:'rank:'+n;if(seen.has(id))continue;seen.add(id);
  const node=rankPublicRows.get(id)||makeRankRow(),mine=row.isSelf===true||!!(stable&&self?.publicId===row.publicId);
  node.dataset.rank=String(n);node.classList.toggle('rank-own-row',mine);
  if(mine)node.setAttribute('aria-current','true');else node.removeAttribute('aria-current');
  const vals=[String(n),String(row.alias??'玩家')+(mine?' · 我':''),yuan(row.peakBalance??row.balance)+(row.recordsPartial?'*':''),row.maxPrize==null?'—':yuan(row.maxPrize)+(row.recordsPartial?'*':''),Number.isFinite(Number(row.settled))?Number(row.settled).toLocaleString('zh-CN'):'—'];
  Array.from(node.children).forEach((child,i)=>{if(child.textContent!==vals[i])child.textContent=vals[i]});
  next.set(id,node);order.push(node);
 }
 // Append existing nodes in new order, preserving identity; FLIP offsets animate only genuine moves.
 const desired=new Set(next.values());for(const child of Array.from(el.childNodes))if(!desired.has(child))child.remove();
 for(const node of order)el.append(node);rankPublicRows=next;
 if(motion&&typeof Element!=='undefined'&&typeof Element.prototype.animate==='function')for(const [id,node] of next){
  const before=oldRects.get(id);if(!before||!id.startsWith('id:'))continue;
  const dy=before.top-node.getBoundingClientRect().top;
  if(Math.abs(dy)>1){
   for(const a of node.getAnimations?.()||[])a.cancel();
   node.animate([{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],{duration:320,easing:'cubic-bezier(.2,.7,.3,1)'});
   const old=priorRanks.get(id),cur=Number(node.dataset.rank);
   if(old&&old!==cur){const badge=cur<old?'rank-up':'rank-down';node.classList.remove('rank-up','rank-down');node.classList.add(badge);setTimeout(()=>node.classList.remove(badge),850)}
  }
 }
}
function renderRankSelf(self){
 const box=$('rankSelf');rankSelf=self;box.hidden=!self;
 if(!self)return;
 const n=finiteRank(rankMetric==='prize'?self.prizeRank:self.rank);
 $('rankSelfName').textContent=String(self.alias??'我');
 $('rankSelfPlace').textContent=!self.listed?'未公开':n?'第 '+n.toLocaleString('zh-CN')+' 名':self.eligible===false?'暂未进入榜单':'排名暂不可用';
 $('rankSelfBalance').textContent=yuan(self.peakBalance??self.balance)+(self.recordsPartial?'*':'');$('rankSelfMaxPrize').textContent=self.maxPrize==null?'—':yuan(self.maxPrize)+(self.recordsPartial?'*':'');
 $('rankSelfSettled').textContent=Number.isFinite(Number(self.settled))?Number(self.settled).toLocaleString('zh-CN'):'—';
 $('rankSelfNote').textContent=!self.listed?'成绩未公开。可在右上角账号设置加入全服榜，已结算的合法成绩会同步。':n>100?'前100名之外，仍可查看你的真实排名。':n?'服务端实时排名。':'完成并结算至少一张模拟票后自动上榜。不是仅领取或刮开。';if(self.recordsPartial)$('rankSelfNote').textContent+=' · ＊见纪录说明';
}
function renderRankSnapshot(list,received){
 rankRenderedAt=received;if(!rankHealth&&Date.now()-lastRankHealthAttempt>=5000)refreshRankHealth();
 rankSnapshot=list;renderActiveRank();
 const count=Number(list.total);
 $('rankTotal').textContent=Number.isFinite(count)&&count>=0?'公开玩家 '+count.toLocaleString('zh-CN')+' 人 · 前100名':'全服公开榜 · 前100名';
}
function renderActiveRank(){
 const list=rankSnapshot;if(!list)return;
 const data=rankMetric==='prize'?list.prizeEntries:list.entries;
 if(!Array.isArray(data)){rankPublicRows=new Map();$('rankEntries').textContent='该榜尚未取得联网结果，请稍候重试。';renderRankSelf(list.self||null);return}
 renderRankRows(data,list.self||null);renderRankSelf(list.self||null);
}
for(const b of document.querySelectorAll('[data-rank-metric]'))b.onclick=()=>{
 const metric=b.dataset.rankMetric;if(metric===rankMetric)return;
 rankMetric=metric;rankPublicRows=new Map();$('rankTableRegion').dataset.metric=metric;
 for(const x of document.querySelectorAll('[data-rank-metric]'))x.setAttribute('aria-pressed',String(x===b));
 $('rankEntries').replaceChildren();renderActiveRank();if(!rankSnapshot) $('rankEntries').textContent='正在加载…';
};
function connectionStatus(info){
 const state=$('rankConnection'),label=$('rankConnectionLabel'),stamp=$('rankConnectionTime'),rendered=info.lastReceived||rankRenderedAt;
 const fresh=info.kind==='live'||info.kind==='poll',kind=info.kind==='live'?'live':info.kind==='poll'?'poll':info.kind==='offline'?'offline':info.kind==='stale'?'stale':'connecting';
 const txt=info.kind==='live'?'实时连接 · 自动更新':info.kind==='poll'?'联网轮询 · 每5秒更新':info.kind==='offline'?'当前设备离线 · 等待恢复':info.kind==='stale'?(info.httpStatus===403?'站点访问受限（403） · 自动重试':'无法访问服务器（可能网络或访问限制） · 自动重试'):info.kind==='reconnecting'?'正在重新连接 · 自动重试':'正在连接服务器…';
 state.dataset.state=kind;
 state.title=txt;const compact=info.kind==='live'?'实时在线':info.kind==='poll'?'联网 · 5秒刷新':info.kind==='offline'?'离线 · 自动恢复':info.kind==='stale'?(info.httpStatus===403?'访问受限（403）':'连接异常 · 重试中'):'连接中…';if(label.textContent!==compact)label.textContent=compact;
 const updated=rendered?new Date(rendered).toLocaleTimeString('zh-CN',{hour12:false}):'';
 stamp.textContent=updated?(fresh?'最近更新 ':'上次确认（旧数据） ')+updated:'尚未取得联网数据';
 $('rankTableRegion').classList.toggle('rank-is-stale',!fresh&&!!rendered);
 if(!rendered&&!fresh&&['stale','offline'].includes(info.kind)){
  const el=$('rankEntries');if(!rankPublicRows.size)el.textContent=info.kind==='offline'?'设备离线，暂无联网结果。':'暂未取得联网排名，正在自动重试。';
 }
}
function syncRankAuthAvailability(){
 $('rankLogin').disabled=rankBusy||rankRestoring;
 $('rankLogin').setAttribute('aria-busy',String(rankBusy||rankRestoring));
 $('rankLogin').title=!rankHealth?.database?'点击后检查服务器连接，再提交账号操作':'';
 $('rankGuestStart').disabled=rankBusy||rankRestoring;
 refreshRankEntry();
 $('rankGuestResume').hidden=!guestKey(false);
 if(!rankHealth?.guestAuth)$('rankGuestStart').title='点击后检查服务器连接';
 else $('rankGuestStart').title='';
 $('rankLocalFallback').hidden=!rankRestoring&&!(rankedMode&&!rankToken);
}
function renderRankProfile(){
 if(!rankProfile)rankProfileExpanded=false;
 $('rankProfileToggle').hidden=!rankProfile;$('rankProfileToggle').setAttribute('aria-expanded',String(rankProfileExpanded));
 $('rankProfile').hidden=!rankProfile||!rankProfileExpanded;$('rankLoginArea').hidden=!!rankProfile;
 rankStatus.classList.toggle('rank-quiet',!!rankProfile&&(/^(已登录 · 独立在线模拟账本同步完成。|联网游客身份已保存，独立账本已连接。)$/.test(rankStatus.textContent)||(!rankProfileExpanded&&rankStatus.textContent==='榜单设置已保存。')));
 if(rankProfile){
  $('rankAlias').value=rankProfile.alias??'';$('rankListed').checked=!!rankProfile.listed;
  $('rankIdentityLabel').textContent=rankSessionKind==='guest'?'联网游客 · 浏览器持久身份':'账号已登录 · 独立在线账本';
  $('rankLogout').textContent=rankSessionKind==='guest'?'返回本地游客':'退出登录';
  $('rankDelete').textContent=rankSessionKind==='guest'?'删除联网游客身份':'删除在线账号';
  $('rankJoinNow').hidden=!!rankProfile.listed;
 }
 $('rankEntryHint').hidden=!!rankProfile?.listed;$('rankEntryHint').textContent=rankProfile?'在线成绩未公开 · 点击加入全服榜':'本地试玩 · 不参与全服榜';
 syncRankAuthAvailability();
}
async function refreshRankHealth(){
 if(rankHealthPending)return rankHealthPending;
 lastRankHealthAttempt=Date.now();rankHealthPending=(async()=>{
  try{rankHealth=await rankRequest('/api/health',undefined,{anonymous:true});}
  catch(e){rankHealth=null}
  finally{syncRankAuthAvailability();rankHealthPending=null}
 })();
 return rankHealthPending;
}
const rankLive=PaperRankLive.create({request:()=>rankRequest('/api/leaderboard'),render:renderRankSnapshot,status:connectionStatus,streamUrl:rankApi+'/api/leaderboard/stream',sessionExpired:onRankSessionExpired});
function refreshRankPanel(){refreshRankHealth();if(!rankDialog.hidden&&!document.hidden){if(rankLive.state().active)rankLive.refresh('manual');else rankLive.start()}}
function openRank(){rankProfileExpanded=false;renderRankProfile();rankDialog.hidden=false;rankDialog.querySelector('.rank-card').scrollTop=0;if(!rankEntryPending)$('rankClose').focus({preventScroll:true});refreshRankHealth();if(!document.hidden)rankLive.start()}
function closeRank(force=false){if(rankEntryPending||(force!==true&&(rankBusy||rankRestoring)))return;rankProfileExpanded=false;$('rankProfile').hidden=true;rankDialog.hidden=true;rankLive.stop()}
['rankOpen','worldRank','handRank'].forEach(id=>$(id).onclick=openRank);
$('rankProfileToggle').onclick=()=>{rankProfileExpanded=!rankProfileExpanded;$('rankProfile').hidden=!rankProfileExpanded;$('rankProfileToggle').setAttribute('aria-expanded',String(rankProfileExpanded));rankText(rankStatus.textContent);if(rankProfileExpanded)$('rankAlias').focus({preventScroll:true})};
$('rankClose').onclick=closeRank;$('rankRefresh').onclick=()=>refreshRankPanel();
$('rankAuthForm').addEventListener('submit',submitRankAuth);document.querySelectorAll('[data-rank-auth]').forEach(b=>b.onclick=()=>authMode(b.dataset.rankAuth));
authMode('login');$('rankUsername').value=rankStored('paper-rank-username');
$('rankCopyRecovery').onclick=async()=>{try{await navigator.clipboard.writeText($('rankRecoveryCode').value);$('rankCopyRecovery').textContent='已复制'}catch{$('rankRecoveryCode').select();$('rankCopyRecovery').textContent='请长按复制'}};
$('rankDismissRecovery').onclick=()=>{$('rankRecoveryPanel').hidden=true;$('rankRecoveryCode').value='';if(rankEntryPending&&rankProfile)finishRankEntry()};
async function beginOnlineGuest(){
 if(rankBusy||rankRestoring)return;
 const previous=guestKey(false);
 if(!previous&&!$('rankGuestConsent').checked){rankText('请先确认联网游客公开榜单与独立虚拟账本的说明。');$('rankGuestConsent').focus();return}
 rankBusy=true;syncRankAuthAvailability();
 try{
  if(!rankHealth?.database||!rankHealth?.guestAuth){rankText('正在连接联网游客服务…');await refreshRankHealth();if(!rankHealth?.database||!rankHealth?.guestAuth)throw new Error('联网游客暂不可用，请检查网络后重试。')}
  const key=guestKey(true);
  if(!rankedMode&&ticket&&!ticket.done)persistMask(true);
  rankSessionKind='guest';rankLocal(guestActiveStorage,'1');
  rankRestoring=true;transactionBusy=true;update();const restored=await restoreRankSession(true);if(restored&&rankEntryPending)finishRankEntry();
 }catch(e){rankText(e.message||'联网游客暂不可用')}
 finally{rankBusy=false;syncRankAuthAvailability()}
}
$('rankGuestStart').onclick=beginOnlineGuest;
$('rankLocalFallback').onclick=()=>{
 if(rankedMode&&ticket&&!ticket.done){persistRankedView()}
 if(!rankedMode&&ticket&&!ticket.done)persistMask(true);
 clearSession(false);location.reload();
};
window.addEventListener('online',()=>{if(!rankDialog.hidden)refreshRankHealth();rankLive.networkChanged();if(rankRestoring)restoreRankSession()});
window.addEventListener('offline',()=>rankLive.networkChanged());
document.addEventListener('visibilitychange',()=>{if(document.hidden){rankLive.stop()}else if(!rankDialog.hidden){refreshRankHealth();rankLive.start()}});
window.addEventListener('pagehide',()=>{rankLive.stop();clearTimeout(rankRestoreTimer)});
rankDialog.addEventListener('click',e=>{if(e.target===rankDialog)closeRank()});
window.addEventListener('keydown',e=>{if(!rankDialog.hidden){if(e.key==='Escape'){closeRank();e.preventDefault()}e.stopImmediatePropagation()}},true);
function rankAccountViewKey(id){return rankViewOwner&&id?'paper-rank-account-view-v2:'+rankViewOwner+':'+id:null}
function persistRankedView(){
 if(!rankedMode||!ticket?.rankedTicketId||ticket.done)return;
 const view=JSON.stringify({id:ticket.rankedTicketId,pullProgress:ticket.pullProgress,openTabs:ticket.openTabs,pullBack:ticket.pullBack,revealed:ticket.revealed});rankStore('paper-rank-view',view);if(rankSessionKind==='guest')rankLocal('paper-rank-guest-view-v1',view);else{const key=rankAccountViewKey(ticket.rankedTicketId);if(key)rankLocal(key,view)}
}
function restoreRankedView(pending){
 const stored=rankStored('paper-rank-view'),key=rankAccountViewKey(pending.rankedTicketId);
 const views=rankSessionKind==='guest'?[rankLocal('paper-rank-guest-view-v1'),stored]:[stored,key?rankLocal(key):''];
 for(const raw of views){try{const v=JSON.parse(raw);if(v?.id!==pending.rankedTicketId)continue;if(pending.product.kind==='pull'&&Array.isArray(v.pullProgress)&&v.pullProgress.length===pending.product.rows){pending.pullProgress=v.pullProgress;pending.openTabs=Array.isArray(v.openTabs)?v.openTabs:[];pending.pullBack=!!v.pullBack}pending.revealed=!!v.revealed;break}catch{}}
}
function setRankedState(p){
 rankViewOwner=String(p.playerId||'');rankedMode=true;rankedVersion=p.version;state=p.state;staleState=false;maskRestoring=false;rankProfile={alias:p.alias,listed:p.listed,guest:p.guest===true||rankSessionKind==='guest'};if(p.guest===true)rankSessionKind='guest';$('saveNotice').hidden=true;
 ticket=null;if(state.pending){restoreRankedView(state.pending);shop=state.pending.shop;selected=state.pending.product;showShop(shop);place(state.pending)}else{switchShop(shop,true)}
 document.querySelector('.heldHud b').textContent='柜台 · 在线模拟';update();
}
async function rankedSync(){
 const p=await rankRequest('/api/me');setRankedState(p);renderRankProfile();return true;
}
function rankGuestReload(forgetGuest=false){clearSession(forgetGuest);location.reload()}
function scheduleRankRestore(){
 clearTimeout(rankRestoreTimer);rankRestoreTimer=setTimeout(()=>{rankRestoreTimer=null;if(rankRestoring)restoreRankSession()},5000);
}
function onRankSessionExpired(force=false){
 if(rankRestoreRunning&&!force)return;
 if(rankSessionKind==='guest'&&guestKey(false)){
  rankToken='';rankStore('paper-rank-token',null);
  rankRestoring=true;transactionBusy=true;syncRankAuthAvailability();
  rankText('联网游客会话已过期，正在恢复同一身份…');scheduleRankRestore();
 }else{
  // Do not silently drop a real account's pending ticket. Re-login restores it from the server.
  rankToken='';rankStore('paper-rank-token',null);rankStore(guestKindStorage,null);rankLocal(rankAccountStorage,null);
  rankRestoring=false;rankProfile=null;renderRankSelf(null);clearOwnRows();renderRankProfile();$('rankLocalFallback').hidden=false;
  rankText('在线账号会话已过期。请重新登录恢复在线账本，或返回本地游客。');
  rankLive.identityChanged();
 }
}
async function restoreRankSession(forceGuest=false){
 if(rankRestoreRunning)return false;
 if(!rankToken&&rankSessionKind!=='guest')return false;
 const epoch=rankRestoreEpoch;
 rankRestoreRunning=true;rankRestoring=true;transactionBusy=true;update();renderRankProfile();
 try{
  if(rankSessionKind==='guest'&&(!rankToken||forceGuest)){
   const key=guestKey(false);if(!key)throw new Error('未找到保存的联网游客身份');
   const response=await rankRequest('/api/auth/guest',{guestKey:key,accept:true,listed:true},{anonymous:true});
   if(epoch!==rankRestoreEpoch)return false;
   if(!response?.token)throw new Error('游客身份恢复失败');
   rememberSession('guest',response.token);
  }
  let p;
  try{p=await rankRequest('/api/me')}
  catch(e){
   if(e.status!==401||rankSessionKind!=='guest'||!guestKey(false))throw e;
   // Expired guest token: exchange the persisted key for a fresh session exactly once.
   const got=await rankRequest('/api/auth/guest',{guestKey:guestKey(false),accept:true,listed:true},{anonymous:true});
   if(epoch!==rankRestoreEpoch)return false;
   if(!got?.token)throw e;rememberSession('guest',got.token);p=await rankRequest('/api/me');
  }
  if(epoch!==rankRestoreEpoch)return false;
  setRankedState(p);if(rankSessionKind==='account')rankLocal(rankAccountStorage,rankToken);rankRestoring=false;transactionBusy=false;renderRankProfile();
  rankText(rankSessionKind==='guest'?(rankLocal(guestKeyStorage)?'联网游客身份已保存，独立账本已连接。':'联网游客已连接，但当前浏览器限制存储，关闭后可能无法恢复。'):'已登录 · 独立在线模拟账本同步完成。');
  rankLive.identityChanged();return true;
 }catch(e){
  if(epoch!==rankRestoreEpoch)return false;
  if(e.status===401&&rankSessionKind!=='guest'){
   rankRestoring=false;transactionBusy=false;onRankSessionExpired(true);
  }else{
   rankText('在线账本暂未恢复：'+(e.message||'连接失败')+'。每5秒自动重试，也可返回本地游客；原进度不会合并。');
   $('rankLocalFallback').hidden=false;scheduleRankRestore();
  }
  return false;
 }finally{rankRestoreRunning=false;if(!rankRestoring){transactionBusy=false;update()}syncRankAuthAvailability()}
}
async function rankedIssue(){
 if(rankRestoring||!rankToken){openRank();return false}if(transactionBusy||staleState||ticket&&!ticket.done)return false;
 const request={productId:selected.id,version:rankedVersion,...(state.bookSchema===3?{bookKey:selectedBookKey(selected),...(state.selectPositions===true?{bookPosition:selectedBookPosition(selected)}:{})}:{})};transactionBusy=true;update();try{const p=await rankRequest('/api/issue',request);rankedVersion=p.version;state=p.state;rankStore('paper-rank-view',null);if(rankSessionKind==='guest')rankLocal('paper-rank-guest-view-v1',null);place(state.pending);window.dispatchEvent(new CustomEvent('paper:take'));rankLive.refresh('issue');return true}
 catch(e){if(e.status===401){onRankSessionExpired();openRank();return false}if(e.status===409||!e.status||e.status>=500){try{await rankedSync();if(state.pending){$('result').textContent='已同步在线账本，恢复手中的待结算票。';return true}}catch{}}$('result').textContent=e.message||'在线领票未确认，请查看账本后再试';return false}finally{transactionBusy=rankRestoring;update()}
}
async function rankedRestart(early=false){
 if(rankRestoring||!rankToken||transactionBusy||!rankedMode||state.pending||(early?!state.canEndRound:state.balance>=3))return false;
 const priorRestarts=state.restarts||0;transactionBusy=true;update();try{const p=await rankRequest('/api/restart',{version:rankedVersion,confirm:early?'END_ROUND_SIMULATION':'RESTART_SIMULATION'});rankedVersion=p.version;state=p.state;clearSavedMask();rankStore('paper-rank-view',null);if(rankSessionKind==='guest')rankLocal('paper-rank-guest-view-v1',null);switchShop(shop,true);rankLive.refresh('restart');return true}
 catch(e){if(e.status===401){onRankSessionExpired();throw new Error('登录已失效，请重新登录。')}if(e.status===409||!e.status||e.status>=500){try{await rankedSync();if((state.restarts||0)>priorRestarts)return true}catch{}}throw e}finally{transactionBusy=rankRestoring;update()}
}
async function rankedSettle(t){
 if(rankRestoring||!rankToken){openRank();return false}if(transactionBusy||!rankedMode||!t||t.done)return false;
 transactionBusy=true;update();try{const p=await rankRequest('/api/settle',{ticketId:t.rankedTicketId,version:rankedVersion});rankedVersion=p.version;state=p.state;t.done=true;clearSavedMask();if(rankSessionKind==='account'){const key=rankAccountViewKey(t.rankedTicketId);if(key)rankLocal(key,null)}rankStore('paper-rank-view',null);if(rankSessionKind==='guest')rankLocal('paper-rank-guest-view-v1',null);$('result').textContent=p.result?'已结算，返还 ¥'+p.result+'（在线模拟）':'已结算，本票无奖';rankLive.refresh('settle');return true}
 catch(e){if(e.status===401){onRankSessionExpired();openRank();return false}if(e.status===409||!e.status||e.status>=500){try{await rankedSync();if(!state.pending&&state.history.some(h=>h.serial===t.serial)){t.done=true;clearSavedMask();const key=rankAccountViewKey(t.rankedTicketId);if(key)rankLocal(key,null);$('result').textContent='已同步，确认本票已结算。';return true}}catch{}}$('result').textContent=e.message||'在线结算未确认，请检查账本后再试';return false}finally{transactionBusy=rankRestoring;update()}
}
$('rankEntryHint').onclick=()=>{openRank();if(rankProfile&&!rankProfile.listed)$('rankProfileToggle').click()};$('rankJoinNow').onclick=()=>{if(!rankProfile||rankBusy)return;$('rankListed').checked=true;$('rankProfileSave').click()};
$('rankProfileSave').onclick=async()=>{
 if(rankBusy||!rankToken)return;rankBusy=true;
 try{const updated=await rankRequest('/api/profile',{alias:$('rankAlias').value,listed:$('rankListed').checked});rankProfile={...rankProfile,...updated};renderRankProfile();rankText('榜单设置已保存。');rankLive.refresh('profile')}
 catch(e){rankText(e.message)}finally{rankBusy=false;syncRankAuthAvailability()}
};
$('rankLogout').onclick=async()=>{if(rankBusy||transactionBusy||scanning)return;if(ticket&&!ticket.done)persistRankedView();rankBusy=true;try{await rankRequest('/api/logout',{});rankGuestReload(false)}catch(e){if(e.status===401||rankSessionKind==='guest')rankGuestReload(false);else rankText(e.message)}finally{rankBusy=false}};
$('rankDelete').onclick=async()=>{if(rankBusy||transactionBusy||scanning||!confirm('永久删除此在线身份、历史和榜单成绩？本地游客存档不会被删除。'))return;rankBusy=true;try{await rankRequest('/api/account/delete',{confirm:'DELETE_RANKED_ACCOUNT'});if(rankSessionKind==='account'){const key=rankAccountViewKey(ticket?.rankedTicketId);if(key)rankLocal(key,null)}rankGuestReload(rankSessionKind==='guest')}catch(e){rankText(e.message)}finally{rankBusy=false}};
(async()=>{
 rankToken=rankStored('paper-rank-token')||rankLocal(rankAccountStorage);
 rankSessionKind=rankStored(guestKindStorage)==='guest'||(!rankToken&&rankLocal(guestActiveStorage)==='1')?'guest':'account';
 if(!rankToken&&!(rankSessionKind==='guest'&&guestKey(false))){renderRankProfile();startRankEntry();return}
 if(!rankedMode&&ticket&&!ticket.done)persistMask(true);
 rankRestoring=true;transactionBusy=true;update();const restored=await restoreRankSession();
 if(!restored)startRankEntry();
})();
