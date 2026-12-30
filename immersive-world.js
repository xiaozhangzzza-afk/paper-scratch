import * as THREE from 'three';
import {GLTFLoader} from './GLTFLoader.js';
import {HDRLoader} from './HDRLoader.js';
const q=id=>document.getElementById(id), wrap=q('explorer'), canvas=q('world');
const palette={sport:{name:'体彩风格 · 运动店',color:'#124b70',light:'#57cce9',tickets:["闪电冲刺", "起跑瞬间", "破风冲线", "极速加倍", "巅峰球场", "双星对决", "绝杀21", "冠军之路"],themes:["art-s6.webp", "art-s3.webp", "art-s1.webp", "art-s7.webp", "art-s2.webp", "art-s8.webp", "art-s4.webp", "art-s5.webp"]},welfare:{name:'福彩风格 · 公益店',color:'#761f30',light:'#ffc75d',tickets:["好运福签", "锦鲤报喜", "福气满堂", "金元宝翻倍", "熊猫福运", "金运连线", "福运九宫", "花开富贵"],themes:["art-w6.webp", "art-w3.webp", "art-w1.webp", "art-w7.webp", "art-w4.webp", "art-w2.webp", "art-w8.webp", "art-w5.webp"]},intl:{name:'海外撕票 · PULL TABS',color:'#205343',light:'#9fe4ac',tickets:["樱桃好运", "金铃俱乐部", "幸运七", "淘金之旅", "公路俱乐部", "星光大道", "幸运宝箱", "皇冠珍藏"],themes:["art-i6.webp", "art-i7.webp", "art-i1.webp", "art-i2.webp", "art-i3.webp", "art-i8.webp", "art-i4.webp", "art-i5.webp"]}};
palette.europe={name:"欧洲刮票馆 · EURO STUDIO",color:"#1b4d51",light:"#f3d198",tickets:[],themes:[]};
for(const [type,p] of Object.entries(palette)){p.tickets=templates[type].map(t=>t.name);p.themes=templates[type].map(t=>"art-"+specialArt(t.id)+".webp")}
const storeX={sport:-7.1,welfare:0,intl:7.1,europe:14.2};const nearestStore=()=>Object.keys(storeX).sort((a,b)=>Math.abs(player.x-storeX[a])-Math.abs(player.x-storeX[b]))[0];
const readPreference=(key)=>{try{return localStorage.getItem(key)}catch{return null}};
let night=readPreference('paper-scratch-light')!=='day',quality=readPreference('paper-scratch-quality')||((matchMedia('(pointer:coarse)').matches||navigator.hardwareConcurrency<=4)?'低':'中'),npcs={},lastIdle=0,toolRenderer=null,toolScene=null,toolCamera=null,toolHand=null,toolCoin=null,lastTool=0;let switching=false,approaching=false,toolLoading=null,tableMode=false,tableDisplay=null,tableCamera=new THREE.PerspectiveCamera(44,1,.035,100),tableCards=[],tableAspect=0,tableType='',tableSelected='',tablePointer=null,tablePixelRatio=null,moveVelocity={x:0,z:0},lastHover=0,hoverTarget=null,loads={},hdrLoads={},shopLoads={},ambient=null;let renderer,scene,cam=new THREE.PerspectiveCamera(62,1,.06,100),player={x:0,z:-8,y:1.67,yaw:0,pitch:0},area='street',loaded=false,showing=false,keys=new Set(),held=new Set(),last=0,raf=0,drag=null,moving=0,foot=0,sound=readPreference('paper-scratch-sound')==='on',audio=null,noise=null,worldGroups={},streetGround,loader=new GLTFLoader(),ray=new THREE.Raycaster(),hotspots=[],assets={},hdrMaps={},dayLight=null,skyLight=null,textureLoader=new THREE.TextureLoader();
let vibration=readPreference('paper-scratch-vibration')!=='off';
function savePreference(key,value){try{localStorage.setItem(key,value)}catch{}}
function haptic(ms){if(vibration&&typeof navigator.vibrate==='function')try{navigator.vibrate(ms)}catch{}}
function updateVibrationLabel(){const b=q('vibrationToggle'),supported=typeof navigator.vibrate==='function';b.disabled=!supported;b.textContent=supported?(vibration?'震动：开':'震动：关'):'设备不支持';b.setAttribute('aria-pressed',String(vibration&&supported))}
q('vibrationToggle').onclick=()=>{vibration=!vibration;savePreference('paper-scratch-vibration',vibration?'on':'off');if(vibration)haptic(15);else if(typeof navigator.vibrate==='function')try{navigator.vibrate(0)}catch{}updateVibrationLabel()};updateVibrationLabel();
let autoQuality=readPreference('paper-scratch-quality-mode')!=='manual',frameHistory=[],lastQualityChange=0,activeFrames=0;
const clamp=(v,a,b)=>Math.min(Math.max(v,a),b);
function tone(type){if(!sound)return;try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{});if(type==='scan'||type==='verified'){let osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;osc.type='sine';osc.frequency.setValueAtTime(type==='scan'?880:1180,now);gain.gain.setValueAtTime(.045,now);gain.gain.exponentialRampToValueAtTime(.001,now+.13);osc.connect(gain);gain.connect(audio.destination);osc.start(now);osc.stop(now+.14);return}if(!noise){noise=audio.createBuffer(1,audio.sampleRate*.14,audio.sampleRate);let d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/d.length)}let src=audio.createBufferSource(),gain=audio.createGain(),filter=audio.createBiquadFilter();src.buffer=noise;filter.type='bandpass';filter.frequency.value=type==='tear'?3100:type==='scratch'?1900:type==='paper'?2500:160;filter.Q.value=.8;gain.gain.value=type==='tear'?.18:type==='scratch'?.13:type==='paper'?.18:.25;src.connect(filter);filter.connect(gain);gain.connect(audio.destination);src.start()}catch{}}
let lastScratch=0;q('cover').addEventListener('pointermove',e=>{if(e.buttons&&performance.now()-lastScratch>85){lastScratch=performance.now();tone('scratch');if(e.pointerType==='touch')haptic(8)}});q('cover').addEventListener('pointerdown',()=>{tone('scratch');renderTool(performance.now())});q('cover').addEventListener('pointermove',()=>renderTool(performance.now()));window.addEventListener('paper:tear',e=>{tone('tear');if(e.detail?.end)haptic(15)});window.addEventListener('paper:take',()=>{tone('paper');if(ticket?.product.kind!=='pull')ensureTool();if(document.body.classList.contains('handMode')){q('ticket').classList.add('receiving');if(npcs[area]){npcs[area].rotation.x=.07;render(true)}setTimeout(()=>{q('ticket').classList.remove('receiving');if(npcs[area]){npcs[area].rotation.x=0;render(true)}},480)}});window.addEventListener('paper:scan',()=>{tone('scan');if(npcs[area]){npcs[area].rotation.x=.035;render(true)}});window.addEventListener('paper:verified',()=>{tone('verified');if(npcs[area]){npcs[area].rotation.x=0;render(true)}});
function refreshAmbient(){if(ambient){try{ambient.stop()}catch{}ambient=null}if(!sound||!audio||!showing)return;try{const len=audio.sampleRate*3,b=audio.createBuffer(1,len,audio.sampleRate),d=b.getChannelData(0);let last=0;for(let i=0;i<len;i++){last=.97*last+.03*(Math.random()*2-1);d[i]=last*.3}const src=audio.createBufferSource(),f=audio.createBiquadFilter(),gain=audio.createGain();src.buffer=b;src.loop=true;f.type='lowpass';f.frequency.value=area==='street'?480:190;gain.gain.value=area==='street'?.11:.06;src.connect(f);f.connect(gain);gain.connect(audio.destination);src.start();ambient=src}catch{}}
function updateSoundLabel(){const b=q('soundToggle');b.textContent=sound?'声音：开':'声音：关';b.setAttribute('aria-pressed',String(sound))}
function setSound(){sound=!sound;savePreference('paper-scratch-sound',sound?'on':'off');updateSoundLabel();if(sound)tone('step');refreshAmbient()}q('soundToggle').onclick=setSound;updateSoundLabel();
const std=(c,r=.8,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
function mesh(group,geometry,material,x,y,z){let item=new THREE.Mesh(geometry,material);item.position.set(x,y,z);item.castShadow=true;item.receiveShadow=true;group.add(item);return item}
function cube(g,x,y,z,w,h,d,mat){return mesh(g,new THREE.BoxGeometry(w,h,d),mat,x,y,z)}
function floor(g,x,z,w,d,mat,y=0){let a=mesh(g,new THREE.PlaneGeometry(w,d),mat,x,y,z);a.rotation.x=-Math.PI/2;return a}
const photoCache={},textureLoads={},facadeMaterials=[];
function preloadTex(path){return textureLoads[path]||(textureLoads[path]=textureLoader.loadAsync('./'+path).then(t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()||4);photoCache[path]=t;return t}).catch(e=>{console.warn('Texture '+path,e);return null}))}
function architecturalPanel(g,path,x,y,z,w,h,exterior=false){const mat=new THREE.MeshBasicMaterial({map:tex(path),side:THREE.DoubleSide,toneMapped:false,color:exterior?0xe9e9e9:0xffffff});const obj=mesh(g,new THREE.PlaneGeometry(w,h),mat,x,y,z);obj.rotation.y=Math.PI;obj.castShadow=false;obj.receiveShadow=false;if(exterior)facadeMaterials.push(mat);return obj}
function brandPanel(g,title,subtitle,x,y,z,w,h){let c=document.createElement('canvas');c.width=1024;c.height=200;let a=c.getContext('2d');a.textAlign='center';a.textBaseline='middle';a.font='900 76px "Microsoft YaHei",sans-serif';a.fillStyle='#fff4d8';a.shadowColor='#171813';a.shadowBlur=7;a.fillText(title,512,86,980);a.font='600 26px system-ui';a.fillStyle='#f1e8d5';a.fillText(subtitle,512,156,960);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;const mat=new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide});const o=mesh(g,new THREE.PlaneGeometry(w,h),mat,x,y,z);o.rotation.y=Math.PI;o.castShadow=false;o.receiveShadow=false;o.renderOrder=8;return o}

const textureVariants=new Map();
function tex(path,repeat=1,linear=false){const pair=Array.isArray(repeat)?repeat:[repeat,repeat],key=path+"|"+pair.join(",")+"|"+linear;if(textureVariants.has(key))return textureVariants.get(key);if(!photoCache[path]){let t=textureLoader.load('./'+path,()=>render(true));t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;photoCache[path]=t}let t=photoCache[path].clone();t.colorSpace=linear?THREE.NoColorSpace:THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()||4);if(pair[0]!==1||pair[1]!==1){t.wrapS=t.wrapT=THREE.MirroredRepeatWrapping;t.repeat.set(...pair)}t.needsUpdate=true;textureVariants.set(key,t);return t}

const materialPresets={asphalt:{bump:.035,rough:.92},paving:{bump:.055,rough:.89},limestone:{bump:.024,rough:.71},ceramic:{bump:.025,rough:.57},blueLaminate:{bump:.021,rough:.55,coat:.20},walnut:{bump:.040,rough:.63,coat:.2},plaster:{bump:.018,rough:.84},greenPaint:{bump:.018,rough:.78,coat:.09},redLacquer:{bump:.019,rough:.65,coat:.30}};
function physicalSurface(name,repeat=1,opts={}){const v=materialPresets[name],surface=new THREE.MeshPhysicalMaterial({color:opts.color||0xffffff,roughness:opts.rough??v.rough,metalness:0,clearcoat:opts.coat??v.coat??0,clearcoatRoughness:.35});const stem='v9-'+name;surface.map=tex(stem+'.webp',repeat);surface.normalMap=tex(stem+'-normal.webp',repeat,true);surface.normalScale.setScalar(opts.normalScale??v.bump*10);return surface}
function materialTextures(names){return names.flatMap(n=>[preloadTex('v9-'+n+'.webp'),preloadTex('v9-'+n+'-normal.webp')])}
function roundedCounter(g,x,y,z,w,h,d,mat,r=.02){const shape=new THREE.Shape(),hw=w/2-r,hh=h/2-r;shape.moveTo(-hw,-hh);shape.lineTo(hw,-hh);shape.lineTo(hw,hh);shape.lineTo(-hw,hh);shape.closePath();const geo=new THREE.ExtrudeGeometry(shape,{depth:Math.max(.005,d-r*2),bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:3,curveSegments:1,steps:1});geo.translate(0,0,-d/2+r);const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/w+.5,uv.getY(i)/h+.5);uv.needsUpdate=true;return mesh(g,geo,mat,x,y,z)}
function signTexture(title,sub,bg,fg='#f6ebd3'){let c=document.createElement('canvas');c.width=1024;c.height=256;let a=c.getContext('2d');let v=a.createLinearGradient(0,0,1024,256);v.addColorStop(0,bg);v.addColorStop(1,'#171b21');a.fillStyle=v;a.fillRect(0,0,1024,256);a.strokeStyle=fg;a.lineWidth=5;a.strokeRect(14,14,996,228);a.font='900 86px "Microsoft YaHei", sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillStyle=fg;a.fillText(title,512,106,940);if(sub){a.font='600 30px "Microsoft YaHei", sans-serif';a.fillText(sub,512,196,940)}let t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
function sign(g,title,sub,bg,x,y,z,w,h){let material=new THREE.MeshStandardMaterial({map:signTexture(title,sub,bg),emissive:0xffffff,emissiveMap:signTexture(title,sub,bg),emissiveIntensity:.65,roughness:.6,side:THREE.DoubleSide});let obj=mesh(g,new THREE.PlaneGeometry(w,h),material,x,y,z);obj.rotation.y=Math.PI;return obj}
function ticketTexture(product,image){let c=document.createElement("canvas");c.width=1024;c.height=630;const a=c.getContext("2d"),t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;function paint(img){a.setTransform(1024/832,0,0,630/512,0,0);a.fillStyle="#ece1c6";a.fillRect(0,0,832,512);const plateMap={s1:'#07515a',s2:'#402157',s3:'#843019',s4:'#71362e',s5:'#183653',s6:'#862c1b',s7:'#085257',s8:'#4c2c63',s9:'#29405c',s10:'#261858',w1:'#841c1b',w2:'#65451c',w3:'#0f655b',w4:'#2b5132',w5:'#84284d',w6:'#951c20',w7:'#986517',w8:'#225945',w9:'#245d51',w10:'#752d35',i1:'#1e5149',i2:'#58401f',i3:'#1c3249',i4:'#4b2a57',i5:'#631d29',i6:'#7a2625',i7:'#163f32',i8:'#203959',i9:'#624015',i10:'#35345d',e1:'#342654',e2:'#164359',e3:'#713b2f',e4:'#2a4052',e5:'#684c2b',e6:'#50253a',e7:'#174d46',e8:'#312950'},plate=plateMap[product.id]||'#274953',paper=photoCache['v9-paper.webp']?.image;if(paper){a.globalAlpha=.85;a.fillStyle=a.createPattern(paper,'repeat');a.fillRect(0,0,832,512);a.globalAlpha=1}a.fillStyle=plate;a.fillRect(0,0,832,272);if(img){const srcH=img.height,dw=img.width/srcH*272,x=832-dw;a.drawImage(img,0,0,img.width,srcH,x,0,dw,272);let fade=a.createLinearGradient(x,0,x+dw*.32,0);fade.addColorStop(0,plate);fade.addColorStop(1,plate+'00');a.fillStyle=fade;a.fillRect(x,0,dw*.32,272)}let gr=a.createLinearGradient(0,0,832,0);gr.addColorStop(0,"#081421ba");gr.addColorStop(.48,"#11171c32");gr.addColorStop(1,"#1012140b");a.fillStyle=gr;a.fillRect(0,0,832,272);a.strokeStyle='#d2b57b';a.lineWidth=4;a.strokeRect(9,9,814,254);a.strokeRect(18,18,796,236);a.fillStyle="#fff2cc";a.font='600 23px "Microsoft YaHei",sans-serif';a.fillText("纸上乐 · 模拟即开票",36,53,570);a.font='900 71px "Microsoft YaHei",sans-serif';a.shadowColor='#161711';a.shadowBlur=4;a.fillText(product.name,34,145,570);a.shadowBlur=0;a.fillStyle="#f7edd0";a.fillRect(660,28,145,59);a.fillStyle="#2c281d";a.font="700 42px sans-serif";a.fillText("¥"+product.cost,674,71,120);a.fillStyle="#fff6d8";a.font='500 25px sans-serif';a.fillText("模拟人民币 · 无法兑换",36,210,560);a.font="bold 26px sans-serif";a.fillStyle="#514329";a.fillText(product.desc,27,310,758);a.strokeStyle='#998c72';a.lineWidth=2;a.strokeRect(21,326,790,142);if(product.kind==='pull'){a.fillStyle='#f4e5bc';a.fillRect(28,337,775,121);a.fillStyle='#24473e';a.font='bold 30px sans-serif';a.fillText('BREAK OPEN / 模拟撕票',43,379,735);a.font='bold 24px sans-serif';a.font='bold 19px sans-serif';a.fillText('右侧起撕 · 向左拉 · '+product.rows+' 窗',43,408,735);for(let j=0;j<product.rows;j++){a.fillStyle='#aba69b';a.fillRect(43+j*(730/product.rows),425,715/product.rows-5,21)}}else{const foil=photoCache['v9-foil.webp']?.image;const layout=ticketLayout(productForSeries(product,4)),{count,cols,rows,targets,extra}=layout,gap=5,top=336+(targets?27:0),body=126-(targets?27:0)-(extra?24:0),ww=(774-(cols-1)*gap)/cols,hh=(body-(rows-1)*gap)/rows;if(targets){a.fillStyle='#7d765e';a.font='bold 13px sans-serif';a.fillText('目标',30,352);for(let k=0;k<targets;k++){const tw=Math.min(72,716/targets);a.fillStyle='#a7abad';a.fillRect(82+k*tw,335,Math.max(8,tw-6),20)}}if(extra){a.fillStyle='#aaaba5';a.fillRect(29,443,774,19);a.font='bold 12px sans-serif';a.fillStyle='#514329';a.fillText(product.kind==='grid9'?'整票金额':'加赠区',38,457)}for(let j=0;j<count;j++){let x=29+(j%cols)*(ww+gap),yy=top+Math.floor(j/cols)*(hh+gap);if(foil){a.fillStyle=a.createPattern(foil,'repeat')}else{let f=a.createLinearGradient(x,yy,x+ww,yy+hh);f.addColorStop(0,'#abadad');f.addColorStop(.45,'#dcdedd');f.addColorStop(1,'#979995');a.fillStyle=f}a.fillRect(x,yy,ww,hh);a.strokeStyle='#7b7e7e';a.strokeRect(x+.5,yy+.5,ww-1,hh-1)}}a.font="16px sans-serif";a.fillStyle="#5a4b3b";a.fillText("SIMULATION ONLY · 非官方模拟",25,494);a.fillText("不能提现",720,494,90);t.needsUpdate=true}paint(photoCache[image]?.image);if(!photoCache[image]){let img=new Image();img.onload=()=>{paint(img);render()};img.src="./"+image}return t}
function displayTicket(g,product,image,x,y,z,w,h){let t=ticketTexture(product,image),obj=mesh(g,new THREE.PlaneGeometry(w,w*512/832),new THREE.MeshStandardMaterial({map:t,roughness:.76,side:THREE.DoubleSide}),x,y,z);obj.rotation.order='YXZ';obj.rotation.y=Math.PI;obj.rotation.x=-.29;return obj}
function photo(g,image,x,y,z,w,h){let obj=mesh(g,new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:tex(image),side:THREE.DoubleSide,roughness:.7}),x,y,z);obj.rotation.y=Math.PI;return obj}
function asset(name,w,x,z,rotation=0,y=0){let original=assets[name];if(!original)return null;let o=original.clone(true);let bounds=new THREE.Box3().setFromObject(o),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());let factor=w/size.x;o.scale.multiplyScalar(factor);o.position.set(-center.x*factor,-bounds.min.y*factor,-center.z*factor);let group=new THREE.Group(); group.add(o);group.position.set(x,y,z);group.rotation.y=rotation;group.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true;}});return group}
function loadAsset(name){return loads[name]||(loads[name]=loader.loadAsync('./'+name+'.glb').then(g=>assets[name]=g.scene).catch(e=>{console.warn('Asset '+name,e);return null}))}
function loadHDR(name){return hdrLoads[name]||(hdrLoads[name]=new HDRLoader().loadAsync('./'+name+'.hdr').then(h=>{h.mapping=THREE.EquirectangularReflectionMapping;hdrMaps[name]=h;return h}).catch(e=>{console.warn('HDR '+name,e);return null}))}
function ensureTool(){if(toolRenderer)return Promise.resolve();return toolLoading||(toolLoading=Promise.all(['coin','hand'].map(loadAsset)).then(()=>initTool()))}
function ensureShop(type){return shopLoads[type]||(shopLoads[type]=(async()=>{const p=palette[type];await Promise.all([loadHDR('indoor'),...(type==='europe'?[]:[preloadTex('interior-'+type+'.webp'),preloadTex('staff-'+type+'.webp')]),preloadTex('v9-paper.webp'),preloadTex('v9-foil.webp'),...materialTextures(type==='sport'?['plaster','ceramic','limestone','blueLaminate']:type==='welfare'?['plaster','limestone','walnut','redLacquer']:type==='europe'?['plaster','limestone','walnut','blueLaminate','ceramic']:['plaster','walnut','greenPaint']),...p.themes.map(n=>preloadTex(n.replace('art-','thumb-'))),...([p.themes[0],p.themes[3]].map(preloadTex)),...['plant','till','shelf'].map(loadAsset)]);if(!photoCache['staff-'+type+'.webp'])await loadAsset(type==='sport'?'assistant':'cashier');const g=makeInterior(type);g.visible=false;scene.add(g);worldGroups[type]=g;return g})())}

let renderedToolId="coin",toolRig=null;
function toolPlate(w,h,d,r,color,metalness=.1,roughness=.4){
 const sh=new THREE.Shape(),x=-w/2,y=-h/2;
 sh.moveTo(x+r,y);sh.lineTo(x+w-r,y);sh.quadraticCurveTo(x+w,y,x+w,y+r);
 sh.lineTo(x+w,y+h-r);sh.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
 sh.lineTo(x+r,y+h);sh.quadraticCurveTo(x,y+h,x,y+h-r);sh.lineTo(x,y+r);sh.quadraticCurveTo(x,y,x+r,y);
 const geo=new THREE.ExtrudeGeometry(sh,{depth:d,bevelEnabled:true,bevelThickness:.005,bevelSize:.005,bevelSegments:2,curveSegments:5,steps:1});geo.translate(0,0,-d/2);
 return new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,metalness,roughness}));
}
function flatScratchTool(kind){
 const wide=kind==="card",g=new THREE.Group(),width=wide?1.17:.75,bodyHeight=wide?.58:.48;
 // Grip at the original pinch point; broad plate is above the model's fingertip bounds.
 const handle=toolPlate(wide?.42:.28,.26,.045,.048,wide?0x527f84:0x2c4750,.08,.6);
 handle.position.set(-.142,.995,.283);g.add(handle);
 const plate=toolPlate(width,bodyHeight,.044,.05,wide?0x527e83:0x344d52,.07,.48);
 plate.position.set(-.142,1.085+bodyHeight/2,.282);g.add(plate);
 const edge=toolPlate(width*.99,.105,.052,.025,wide?0xd6e5d9:0xb9c2c4,wide?.04:.62,wide?.52:.3);
 const edgeY=1.085+bodyHeight-.05;edge.position.set(-.142,edgeY,.282);g.add(edge);
 for(let i=-1;i<=1;i++){
  const rib=toolPlate(width*.62,.022,.013,.009,wide?0x9ebdb7:0x22383c,.05,.63);
  rib.position.set(-.142,1.17+i*.064,.247);g.add(rib)
 }
 // Scraping contact is the center of the visible leading edge, not the hand, grip or card body.
 return {group:g,anchor:new THREE.Vector3(-.142,edgeY+.045,.282)};
}
function selectRenderedTool(id){
 if(!toolRig)return;
 id=window.paperScratchTools.validId(id);
 const {pivot,roll,grip,variants}=toolRig;
 for(const [key,item] of Object.entries(variants))item.group.visible=key===id;
 pivot.rotation.set(0,0,0);roll.position.set(0,0,0);toolScene.updateMatrixWorld(true);
 const contact=grip.localToWorld(variants[id].anchor.clone());roll.position.sub(contact);
 toolScene.updateMatrixWorld(true);renderedToolId=id;renderTool(performance.now(),true);
}
window.addEventListener('paper:toolchange',e=>{if(toolRig)selectRenderedTool(e.detail.id)});
function initTool(){
 try{
  if(toolRenderer||!assets.hand||!assets.coin)return;
  q('coin3d').addEventListener('webglcontextlost',e=>{e.preventDefault();q('coin').classList.remove('modelReady')},{once:true});
  toolRenderer=new THREE.WebGLRenderer({canvas:q('coin3d'),alpha:true,antialias:true,powerPreference:'low-power'});toolRenderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));toolRenderer.setSize(232,232,false);toolRenderer.outputColorSpace=THREE.SRGBColorSpace;toolRenderer.toneMapping=THREE.ACESFilmicToneMapping;toolRenderer.toneMappingExposure=1.05;toolRenderer.setClearColor(0x000000,0);
  toolScene=new THREE.Scene();
  // Exact corresponding CSS anchor: x 1.1/4.1, y .65/4.1. Wider frame prevents clipping of alternate tools.
  toolCamera=new THREE.OrthographicCamera(-1.1,3,.65,-3.45,.1,20);toolCamera.position.set(0,0,5);toolCamera.lookAt(0,0,0);
  toolScene.add(new THREE.HemisphereLight(0xf7f4e9,0x6e5f55,1.85));let lamp=new THREE.DirectionalLight(0xffebcf,2.4);lamp.position.set(-3,4,4);toolScene.add(lamp);let fill=new THREE.DirectionalLight(0xd5e6f5,.75);fill.position.set(3,-1,3);toolScene.add(fill);
  const pivot=new THREE.Group(),roll=new THREE.Group(),grip=new THREE.Group();pivot.add(roll);roll.add(grip);roll.rotation.z=.59;grip.rotation.order='YXZ';grip.rotation.y=2.58;grip.rotation.x=-.10;
  const palm=assets.hand.clone(true);grip.add(palm);
  const sleeveMat=new THREE.MeshStandardMaterial({color:0x27333e,roughness:.96}),cuffMat=new THREE.MeshStandardMaterial({color:0x18232c,roughness:.86});
  const sleeve=new THREE.Mesh(new THREE.CylinderGeometry(.39,.46,1.10,36),sleeveMat);sleeve.scale.z=.76;sleeve.position.set(-.10,-1.38,-.12);grip.add(sleeve);
  const cuff=new THREE.Mesh(new THREE.CylinderGeometry(.391,.404,.17,36),cuffMat);cuff.scale.z=.76;cuff.position.set(-.10,-.90,-.12);grip.add(cuff);
  toolCoin=assets.coin.clone(true);toolCoin.scale.setScalar(.45/1.9);toolCoin.position.set(-.142,1.004,.283);toolCoin.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.metalness=.18;o.material.roughness=.45;if(o.material.map){o.material.emissiveMap=o.material.map;o.material.emissive.set(0x9c835c);o.material.emissiveIntensity=.10}}});toolCoin.rotation.set(-.25,.08,.12);grip.add(toolCoin);
  const scraper=flatScratchTool('scraper'),card=flatScratchTool('card');grip.add(scraper.group,card.group);
  toolRig={pivot,roll,grip,variants:{coin:{group:toolCoin,anchor:toolCoin.position.clone()},scraper,card}};
  toolScene.add(pivot);toolHand=pivot;q('coin').classList.add('modelReady');selectRenderedTool(window.paperActiveScratchTool||"coin");
 }catch(e){console.warn('3D scratch tool fallback',e);q('coin').classList.remove('modelReady')}
}
function renderTool(t,force=false){
 if(!toolRenderer||!toolScene||!toolHand||(!force&&t-lastTool<75))return;
 lastTool=t;toolRenderer.render(toolScene,toolCamera);
}
function groundTexture(){let c=document.createElement('canvas');c.width=c.height=512;let a=c.getContext('2d');let id=a.createImageData(512,512);for(let i=0;i<id.data.length;i+=4){let v=99+Math.random()*35;id.data[i]=v;id.data[i+1]=v+3;id.data[i+2]=v+5;id.data[i+3]=255}a.putImageData(id,0,0);let t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(30,30);return t}

function europeFacade(g,x,p){
 const stone=physicalSurface('limestone',[3,2],{color:0xf0dab4,rough:.78}),teal=physicalSurface('blueLaminate',[3,2],{color:0x446f68,rough:.5,coat:.18}),brass=std('#a98446',.38,.66),glass=new THREE.MeshPhysicalMaterial({color:0xadbfb7,transparent:true,opacity:.21,roughness:.10,metalness:.12,depthWrite:false}),dark=std('#263a36',.62);
 const z=3.3,w=6.59,h=3.7;
 cube(g,x,h/2,z+1.55,w,h,3.1,stone);cube(g,x,h+.06,z+1.55,w+.15,.18,3.3,stone);
 // limestone pilasters, dark teal joinery, glazing and metallic glazing bars are real room geometry.
 cube(g,x,1.7,z-.05,w-.30,3.12,.16,teal);cube(g,x,3.20,z-.12,w-.24,.76,.22,teal);
 for(const a of [-3.18,3.18]){cube(g,x+a,1.77,z-.15,.23,3.48,.38,stone);cube(g,x+a,3.45,z-.21,.37,.18,.42,brass)}
 for(const a of [-2.0,2.0]){cube(g,x+a,1.43,z-.17,2.02,2.04,.15,dark);cube(g,x+a,1.43,z-.29,1.95,2.0,.025,glass);for(const d of [-.98,0,.98])cube(g,x+a+d,1.43,z-.34,.06,2.08,.085,brass);for(const dy of [-1.03,0,1.03])cube(g,x+a,1.43+dy,z-.34,2.04,.055,.085,brass)}
 // real paper artwork in shop windows, no true lottery brand.
 for(let j=0;j<3;j++){const a=j===2?2:-2,c=j===0?-.44:j===1?.44:0;photo(g,p.themes[j],x+a+c,1.45,z-.37,.80,.47)}
 const door=cube(g,x,1.27,z-.21,1.20,2.35,.10,teal);door.userData.target='europe';hotspots.push(door);
 const pane=cube(g,x,1.67,z-.30,.92,1.28,.035,glass);pane.userData.target='europe';hotspots.push(pane);
 cube(g,x+.38,1.12,z-.37,.065,.27,.05,brass);cube(g,x,.11,z-.36,w,.13,.50,stone);
 const sign=brandPanel(g,p.name,"PAPIER · SIMULATION UNIQUEMENT",x,3.23,z-.27,5.75,.60);sign.userData.target='europe';hotspots.push(sign);
 for(let j=0;j<3;j++){const l=new THREE.PointLight(0xffd8a3,8,5,2);l.position.set(x+(j-1)*2.2,2.63,z-.4);g.add(l);cube(g,x+(j-1)*2.2,2.62,z-.30,.39,.06,.15,brass)}
}

function createStreet(){let g=new THREE.Group(),road=physicalSurface('asphalt',[20,17]);floor(g,3.55,0,43.1,30,road,-.025);
 const concrete=physicalSurface('paving',[11,1.4]),curb=physicalSurface('limestone',[10,1],{color:0xc2c0b9,rough:.78});
 cube(g,3.55,.02,4.35,32.1,.09,3.2,concrete);cube(g,3.55,.065,2.74,32.1,.12,.16,curb);
 for(let k=-12;k<=18;k+=3){cube(g,k,.005,-5.2,1.3,.01,.055,std('#ddd0a2'));cube(g,k,.071,4.25,.015,.003,2.8,std('#848680'))}
 for(let [idx,type] of Object.keys(storeX).entries()){
  let x=storeX[type],p=palette[type];if(type==='europe'){europeFacade(g,x,p);continue;}let o=asset('store',6.65,x,5.5,Math.PI);if(o)g.add(o);
  let b=o?new THREE.Box3().setFromObject(o):null,front=b?b.min.z-.09:3.3,height=Math.max(3.32,b?.max.y||0),width=6.59;
  // Physical volume, roof and vertical framing around the photo-textured front plane.
  const bodyMat=physicalSurface(type==='sport'?'blueLaminate':type==='welfare'?'redLacquer':'greenPaint',[3,2],{rough:.79,coat:.07}),frameMat=std(type==='sport'?'#8c9fad':type==='welfare'?'#ad9270':'#40604c',.42,.30);
  cube(g,x,height*.5,front+1.55,width,height,3.10,bodyMat);
  cube(g,x,height+.04,front+1.5,width+.14,.12,3.2,frameMat);
  const door=architecturalPanel(g,'facade-'+type+'.webp',x,height*.5+.025,front-.015,width,height,true);door.userData.target=type;hotspots.push(door);
  const s=brandPanel(g,p.name,'纸上乐 · 非官方模拟',x,height*.865,front-.045,width*.85,height*.20);s.userData.target=type;hotspots.push(s);
  for(let side of [-1,1]){cube(g,x+side*(width*.5+.04),height*.50,front-.005,.10,height,.14,frameMat);cube(g,x+side*(width*.5-.03),.085,front-.12,.15,.12,.46,frameMat)}
  let edge=cube(g,x,height-.01,front-.07,width+.10,.055,.10,new THREE.MeshStandardMaterial({color:p.light,emissive:p.light,emissiveIntensity:.65}));let lamp=new THREE.PointLight(p.light,9,6,2);lamp.position.set(x,height-.25,front-.48);g.add(lamp);
  let pl=asset('plant',.52,x+(idx===0?-2.95:2.95),front-.38);if(pl)g.add(pl);
  // Low concrete steps are separate geometry; photo is a material rather than the entire scene.
  cube(g,x,.06,front-.23,width,.12,.48,physicalSurface('limestone',[3,1],{rough:.85}));
 }
 // bollards and street planters give depth without distracting from the three shop doors
 for(let x of [-10.8,-3.6,3.6,10.8,17.9]){const bollard=mesh(g,new THREE.CylinderGeometry(.085,.11,.75,16),std('#444a4a',.7),x,.43,2.35);cube(g,x,.63,2.35,.17,.08,.17,std('#d8cfa7',.5));}
 for(let x of [-10.6,10.6,17.7]){let pole=mesh(g,new THREE.CylinderGeometry(.047,.081,4.6,20),std('#424c50',.55,.3),x,2.30,2.9);cube(g,x,4.57,2.55,.11,.075,.74,std('#555d5c',.5,.22));cube(g,x,4.53,2.16,.29,.14,.52,new THREE.MeshStandardMaterial({color:0xf2e5bf,emissive:0xffddb0,emissiveIntensity:1.3,roughness:.37}));let l=new THREE.PointLight(0xffd4a0,20,8,2);l.position.set(x,4.42,2.18);g.add(l)}
 return g;
}
function contactShadow(g,x,y,z,w,d,alpha=.32){const cv=document.createElement('canvas');cv.width=cv.height=64;const ctx=cv.getContext('2d'),gradient=ctx.createRadialGradient(32,32,5,32,32,32);gradient.addColorStop(0,'rgba(12,9,7,'+alpha+')');gradient.addColorStop(.5,'rgba(12,9,7,'+(alpha*.4)+')');gradient.addColorStop(1,'rgba(12,9,7,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);const map=new THREE.CanvasTexture(cv),m=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false});const o=mesh(g,new THREE.PlaneGeometry(w,d),m,x,y,z);o.rotation.x=-Math.PI/2;o.castShadow=false;o.receiveShadow=false;return o}
function makeInterior(type){let p=palette[type],g=new THREE.Group(),roomMat=physicalSurface('plaster',[2,3],{color:type==='sport'?0xdde9e9:type==='welfare'?0xffe2c5:type==='europe'?0xf3ead5:0xe0d5b6}),floorMat=type==='sport'?physicalSurface('ceramic',[5,7]):type==='welfare'?physicalSurface('limestone',[5,7],{color:0xf4d7a8,rough:.72}):type==='europe'?physicalSurface('ceramic',[7,9],{color:0xe3d9be,rough:.57}):physicalSurface('walnut',[5,9],{rough:.74}),wood=type==='sport'?physicalSurface('limestone',[2,1],{rough:.58,coat:.18}):physicalSurface('walnut',[2,1],{rough:.57,coat:.23}),bodyName=type==='sport'||type==='europe'?'blueLaminate':type==='welfare'?'redLacquer':'greenPaint',panelMat=physicalSurface(bodyName,[1,1],{coat:.24});
 if(type!=='europe')architecturalPanel(g,'interior-'+type+'.webp',0,1.68,3.42,7.84,3.30);else{const backing=physicalSurface('limestone',[3,2],{color:0xf2dfbd,rough:.83}),trim=std('#b08d53',.40,.7);cube(g,0,1.68,3.48,7.84,3.3,.11,backing);for(let i=0;i<4;i++){let x=-2.85+i*1.9;cube(g,x,1.85,3.34,1.62,1.35,.10,trim);photo(g,p.themes[i],x,1.85,3.26,1.54,1.25);cube(g,x,.91,3.29,1.65,.045,.22,trim)}for(const x of [-3.83,-1.9,0,1.9,3.83])cube(g,x,1.75,3.30,.065,3.02,.14,trim);}
 // wallpaper and ceiling behind the imported model, plus believable checkout accessories
 floor(g,0,0,8.3,11,floorMat,-.02);cube(g,-3.95,1.65,1,.1,3.3,12,roomMat);cube(g,3.95,1.65,1,.1,3.3,12,roomMat);cube(g,0,1.65,6.35,8,3.3,.15,roomMat);cube(g,0,3.35,1,8,.10,12,physicalSurface('plaster',[4,6],{color:0xded9cd}));
 for(let i=0;i<3;i++){let l=new THREE.PointLight(type==='sport'?0xe4f3ff:type==='welfare'?0xffdcaa:0xffc88b,5.4,9,2);l.position.set(-2.6+i*2.6,2.95,.25);g.add(l);cube(g,-2.6+i*2.6,3.23,.25,type==='sport'?1.62:.72,.045,type==='sport'?.11:.34,new THREE.MeshStandardMaterial({color:type==='sport'?0xe2edf7:type==='welfare'?0xffe4b9:0xffcd96,emissive:type==='sport'?0xb5e4ff:0xffd3a0,emissiveIntensity:.75}));}
 // Blue sport room uses track-stripe trim; warm welfare room uses wooden wainscoting.
 const trim=physicalSurface(bodyName,[2,5]);
 for(const side of [-1,1]){cube(g,side*3.86,.75,1,.09,1.18,11.8,trim);cube(g,side*3.8,1.39,1,.12,.08,11.8,std(type==='sport'?'#d9edf5':'#b88a50',.38));}
 if(type==='sport'){for(let i=0;i<3;i++)cube(g,0,1.8+i*.13,6.22,7.8,.04,.025,std(i===1?'#c5dbe0':'#477e96',.5));}
 else{for(let i=-3;i<=3;i++){cube(g,i,.85,6.20,.045,1.30,.05,trim)}cube(g,0,.85,6.22,7.9,.04,.06,std('#b99657'))}
 brandPanel(g,p.name,type==='intl'?'BREAK OPEN PAPER TICKETS':type==='europe'?'PAPIER · SIMULATION UNIQUEMENT':'纸上乐 · 非官方模拟',0,2.73,3.36,type==='welfare'?3.1:4.20,.48);
 let counter=roundedCounter(g,0,.50,-.1,3.6,1,.82,panelMat,.032);let top=roundedCounter(g,0,1.04,-.1,3.83,.10,.95,wood,.017);
 const metal=std(type==='sport'?'#b4c1c8':'#ac8847',.35,.55);
 cube(g,0,.91,-.525,3.59,.04,.03,metal);cube(g,0,.13,-.525,3.59,.055,.03,metal);
 if(type==='sport'){for(let j=0;j<4;j++){cube(g,-1.29+j*.86,.50,-.529,.76,.65,.025,physicalSurface('blueLaminate',[1,1],{coat:.22,rough:.5}));cube(g,-1.29+j*.86,.74,-.55,.72,.025,.025,std('#6dcad1',.45,.2));}}
 else{for(let j=0;j<3;j++){let x=-1.12+j*1.12;cube(g,x,.50,-.53,1.02,.64,.03,physicalSurface(bodyName,[1,1],{rough:.66}));for(let d of [-1,1]){cube(g,x+d*.45,.50,-.554,.035,.54,.015,metal)}cube(g,x,.75,-.55,.90,.025,.02,metal);cube(g,x,.25,-.55,.90,.025,.02,metal);}}
 let till=asset('till',.48,1.72,.36,Math.PI,1.10);if(till)g.add(till);
 const slot=3.43/templates[type].length;
 for(let j=0;j<templates[type].length;j++){let x=((templates[type].length-1)/2-j)*slot,product=templates[type][j],w=slot*.92;contactShadow(g,x,1.095,-.23,w*1.05,.45,.28);let base=cube(g,x,1.125,-.23,w,.065,.36,std("#e8ddc3",.86));base.userData.target='counter';base.userData.product=product.id;hotspots.push(base);for(let k=0;k<4;k++){cube(g,x+Math.sin(k+j)*.00065,1.159+k*.009,-.23+Math.cos(k+j)*.0007,w*.98,.006,.35,std(k%2?"#cfc0a5":"#eee6d0",.83))}let card=displayTicket(g,product,p.themes[j].replace("art-","thumb-"),x,1.31,-.165,w,w*512/832);card.userData.target='counter';card.userData.product=product.id;hotspots.push(card);cube(g,x,1.175,.06,w,.03,.055,std('#b8afa0'));}

 // Live role-playing counter: licensed cashier model, visible glass and verification station.
 let clerk;if(photoCache['staff-'+type+'.webp']){clerk=new THREE.Group();clerk.position.set(-2.65,0,.42);clerk.rotation.y=Math.PI;let t=photoCache['staff-'+type+'.webp'];const h=1.72,w=h*t.image.width/t.image.height;mesh(clerk,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t,transparent:true,alphaTest:.12,side:THREE.DoubleSide}),0,h/2,0).castShadow=false;}else clerk=asset(type==='sport'?'assistant':'cashier',type==='sport'?.52:.64,-2.65,.42,Math.PI,0);if(clerk){contactShadow(g,-2.65,.012,.42,.80,.55,.36);clerk.userData.baseYaw=Math.PI;g.add(clerk);npcs[type]=clerk}
 const glass=new THREE.MeshPhysicalMaterial({color:0xd1e9ed,roughness:.055,metalness:.08,transparent:true,opacity:.13,depthWrite:false,side:THREE.DoubleSide,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.45});
 const frameMat=std('#8a9398',.32,.48);let frontGlass=cube(g,0,1.44,-.50,3.66,.57,.018,glass);frontGlass.castShadow=false;frontGlass.receiveShadow=false;frontGlass.renderOrder=10;let topGlass=cube(g,0,1.725,-.12,3.66,.018,.78,glass);topGlass.castShadow=false;topGlass.renderOrder=11;for(let side of [-1,1]){let sideGlass=cube(g,side*1.82,1.44,-.12,.018,.57,.78,glass);sideGlass.castShadow=false;sideGlass.renderOrder=10;cube(g,side*1.82,1.44,-.50,.035,.60,.035,frameMat)}cube(g,0,1.73,.27,3.68,.018,.018,frameMat);const lightStrip=new THREE.MeshStandardMaterial({color:0xfff2d7,emissive:type==='sport'?0xc8e7ff:0xffe2b5,emissiveIntensity:1.15,roughness:.3});cube(g,0,1.705,-.09,3.5,.018,.035,lightStrip);for(let x of [-1.12,1.12]){const local=new THREE.PointLight(type==='sport'?0xd9efff:0xffe5b9,.85,2.2,2);local.position.set(x,1.68,-.095);g.add(local)}
 // Small simulated validation machine and framed posters; nothing connects to real lottery systems.
 let scanner=cube(g,1.46,1.115,.40,.38,.055,.32,std('#222b30',.38,.3));cube(g,1.46,1.147,.40,.28,.012,.17,new THREE.MeshStandardMaterial({color:0x0d4a35,emissive:0x0ae782,emissiveIntensity:.7,roughness:.22}));cube(g,1.46,1.16,.40,.25,.007,.018,new THREE.MeshStandardMaterial({color:0x6affb5,emissive:0x6affb5,emissiveIntensity:1.4}));scanner.userData.target='counter';hotspots.push(scanner);
 for(let j=0;j<2;j++){let xx=j===0?-3.23:3.23,zz=.95;cube(g,xx,1.93,zz+.035,.85,.72,.04,frameMat);photo(g,p.themes[j*3],xx,1.93,zz,.81,.66)}
 cube(g,3.18,2.92,2.88,.86,.44,.10,std('#25272a',.34));sign(g,"模拟监控","模拟核验 · 就绪","#153b3b",3.18,2.92,2.827,.80,.38);
 // Distinct middle-depth store objects, separate from the backdrop art.
 if(type==='sport'){
  cube(g,0,2.40,2.93,1.25,.38,.10,std('#26394b',.45,.25));sign(g,'00:21','PAPER STUDIO','#192e41',0,2.40,2.872,1.18,.34);
  cube(g,-3.75,1.52,1.75,.09,.85,1.10,std('#55778b',.5,.25));for(let i=0;i<6;i++)for(let j=0;j<5;j++){let hole=mesh(g,new THREE.CircleGeometry(.017,10),new THREE.MeshBasicMaterial({color:0x1b3340}),-3.697,1.19+i*.125,1.32+j*.20);hole.rotation.y=Math.PI/2}
  let ball=mesh(g,new THREE.SphereGeometry(.145,24,16),std('#9d4c21',.63),2.9,.94,1.05);cube(g,2.9,.73,1.05,.40,.18,.40,std('#3a5363',.72));
 }else if(type==='welfare'){
  for(let i=0;i<7;i++)cube(g,-3.70,1.85,1.3+i*.16,.065,.93,.035,std('#6c3628',.72));for(let j=0;j<4;j++)cube(g,-3.70,1.49+j*.22,1.78,.065,.035,1.05,std('#6c3628',.72));
  for(let x of [-2.55,2.55]){cube(g,x,3.03,1.65,.025,.42,.025,std('#7d422d',.79));let lamp=mesh(g,new THREE.SphereGeometry(.18,20,14),new THREE.MeshStandardMaterial({color:0xffc17e,emissive:0xff9654,emissiveIntensity:.25,roughness:.95}),x,2.78,1.65);lamp.scale.y=1.2}
  cube(g,1.44,.63,-.55,.24,.27,.02,std('#7e4b37',.62));cube(g,1.44,.67,-.565,.16,.018,.018,std('#c0a477',.37,.5));
 }else{
  for(let j=0;j<3;j++)cube(g,3.0,1.04+j*.11,1.45+j*.11,.72,.06,.52,physicalSurface('walnut',[1,1],{rough:.67}));
  for(let x of [-2.7,2.7]){cube(g,x,2.49,1.7,.028,.70,.028,std('#aa8b49',.36,.72));let lamp=mesh(g,new THREE.ConeGeometry(.19,.23,24,1,true),new THREE.MeshStandardMaterial({color:0xbf9956,roughness:.39,metalness:.63,side:THREE.DoubleSide}),x,2.2,1.7);lamp.rotation.x=Math.PI;let l=new THREE.PointLight(0xffbf75,.9,2.5,2);l.position.set(x,2.06,1.7);g.add(l)}
 }
 let pl=asset('plant',.58,-3.05,-2.4);if(pl)g.add(pl);let shelf=asset('shelf',1.05,3.25,2.7,Math.PI/2);if(shelf)g.add(shelf);
 return g;
}

function disposeTable(){
 if(!tableDisplay)return;
 tableDisplay.removeFromParent();
 tableDisplay.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.userData?.ownedMap)o.material.map?.dispose();o.material.dispose()}});
 tableDisplay=null;tableCards=[];
}
function buildTable(type){
 const portrait=canvas.clientWidth/canvas.clientHeight<.94;
 const products=templates[type],p=palette[type],cols=portrait?2:4,rows=Math.ceil(products.length/cols);
 const w=.40,h=w*512/832,sx=w+.036,sz=h+.051,z0=-2.12;
 const width=cols*sx-.036,depth=rows*sz-.051,g=new THREE.Group();
 g.position.set(0,0,z0);g.name='paper-counter-inspection';
 const wood=physicalSurface(type==='sport'?'limestone':'walnut',[1.5,1.5],{color:type==='sport'?0x858d8a:0x563d30,rough:.66,coat:.14,normalScale:.21});
 // Counter has actual depth and a polished dark edge around the working surface.
 roundedCounter(g,0,1.02,0,width+.52,.10,depth+.48,wood,.025);
 roundedCounter(g,0,.50,0,width+.39,.94,depth+.37,physicalSurface(type==='sport'||type==='europe'?'blueLaminate':type==='welfare'?'redLacquer':'greenPaint',[2,1],{rough:.52}),.035);
 const trim=std(type==='sport'?'#aabcc5':'#a88a55',.42,.65);
 for(let a of [-1,1]){
   cube(g,a*(width+.46)/2,1.079,0,.014,.016,depth+.42,trim);
   cube(g,0,1.079,a*(depth+.42)/2,width+.45,.016,.014,trim);
 }
 tableCards=[];
 products.forEach((product,j)=>{
  const row=Math.floor(j/cols), col=j%cols,x=((cols-1)/2-col)*sx,z=((rows-1)/2-row)*sz;
  const stack=new THREE.Group();stack.position.set(x,0,z);g.add(stack);stack.rotation.y=Math.sin(j*1.7)*.017;
  contactShadow(stack,0,1.076,0,w*1.13,h*1.16,.55);
  // Layered cardstock with real sidewalls. A separate printed plane is the
  // selectable top sheet and the gold frame appears only on selection.
  for(let k=0;k<5;k++){
    const layer=cube(stack,Math.sin(k+j)*.0018,1.084+k*.004,Math.cos(k+j)*.0018,w*.995,.0035,h*.995,std(k%2?'#cfc4ac':'#f0e6cf',.78));
    layer.rotation.y=(k-2)*.002;
  }
  const texture=ticketTexture(product,p.themes[j].replace('art-','thumb-'));
  const mat=new THREE.MeshBasicMaterial({map:texture,toneMapped:false,side:THREE.DoubleSide});mat.userData.ownedMap=true;
  const card=mesh(stack,new THREE.PlaneGeometry(w,h),mat,0,1.107,0);
  card.rotation.order='YXZ';card.rotation.y=Math.PI;card.rotation.x=-Math.PI/2;card.userData.product=product.id;card.userData.target='table';
  const corners=[[-w/2-.009,-h/2-.009],[w/2+.009,-h/2-.009],[w/2+.009,h/2+.009],[-w/2-.009,h/2+.009]];
  const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners.map(([a,b])=>new THREE.Vector3(a,1.113,b))),new THREE.LineBasicMaterial({color:0xffdb8c,transparent:true,opacity:.95,depthTest:true}));
  line.visible=false;stack.add(line);tableCards.push({card,line,stack,id:product.id});
 });
 // Few physical details rather than decorative webpage panels.
 const deskMat=std('#c5aa79',.68,.17);
 if(!portrait){const coin=mesh(g,new THREE.CylinderGeometry(.03,.03,.005,36),std('#b99a59',.31,.75),width/2+.13,1.084,depth/2-.02);coin.castShadow=true;cube(g,-width/2-.12,1.087,-depth/2+.07,.11,.018,.05,deskMat);}
 g.userData={width,depth,z0,portrait};
 worldGroups[type].add(g);tableDisplay=g;tableType=type;
 const spot=new THREE.SpotLight(type==='sport'?0xe8f4ff:0xffe6c2,.65,4,.65,.55,2);spot.position.set(0,2.8,-1);spot.target.position.set(0,1,z0);worldGroups[type].add(spot.target);g.add(spot);
 tableDisplay.userData.spotTarget=spot.target;syncTableSelection();
}
function syncTableSelection(){
 const activeId=selected?.id;
 if(!tableDisplay)return;
 for(const item of tableCards){
   const on=item.id===activeId;item.line.visible=on;item.stack.position.y=on?.013:0;
 }
 tableSelected=activeId;
}
function tableFrame(){
 if(!tableDisplay||tableType!==area||tableDisplay.userData.portrait!==(canvas.clientWidth/canvas.clientHeight<.94)){if(tableDisplay?.userData.spotTarget)tableDisplay.userData.spotTarget.removeFromParent();disposeTable();buildTable(area)}
 const {width,depth,z0,portrait}=tableDisplay.userData,aspect=canvas.clientWidth/canvas.clientHeight;
 tableCamera.aspect=aspect;tableCamera.fov=47;tableCamera.updateProjectionMatrix();
 const f=Math.tan(THREE.MathUtils.degToRad(tableCamera.fov/2));
 // Fit the physical stacks to the top 66% of the visible display on a phone,
 // with extra space at the bottom for the compact book/number confirmation.
 let dist=Math.max(width/(2*f*aspect*(portrait?.88:.73)),depth/(2*f*(portrait?.60:.61)));
 const aim=z0-(portrait?.13:.13)*depth;
 tableCamera.position.set(0,1.08+dist*.94,aim-dist*.342);
 tableCamera.lookAt(0,1.08,aim);tableCamera.updateMatrixWorld();
 syncTableSelection();
}
function setTableMode(on){
 if(tableMode===on&&(!on||tableDisplay))return;
 tableMode=on;document.body.classList.toggle('physicalCounter',on);
 if(!on){if(tableDisplay){tableDisplay.visible=false;}if(tablePixelRatio!==null&&renderer){renderer.setPixelRatio(tablePixelRatio);tablePixelRatio=null}return;}
 if(renderer&&tablePixelRatio===null){tablePixelRatio=renderer.getPixelRatio();renderer.setPixelRatio(Math.max(tablePixelRatio,Math.min(devicePixelRatio||1,1.4)))}
 if(!tableDisplay||tableType!==area){if(tableDisplay?.userData.spotTarget)tableDisplay.userData.spotTarget.removeFromParent();disposeTable();buildTable(area)}
 tableDisplay.visible=true;tableFrame();render(true);
}
function pickTableAt(x,y){
 if(!tableMode||transactionBusy||scanning||paperGameModalOpen()||ticket&&!ticket.done)return;
 const r=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1),tableCamera);
 let hit=ray.intersectObjects(tableCards.map(item=>item.card),false)[0]?.object;if(!hit)return;
 const p=templates[area]?.find(x=>x.id===hit.userData.product);if(!p)return;
 selectProduct(p);syncTableSelection();render(true);haptic(10);
}
// A conventional accessible selector remains available if someone uses a keyboard;
// it is a compact dropdown, independent of actual rendering.
function updateTableSelector(){
 const s=q('physicalTicketPicker');if(!s||!tableMode)return;
 const options=templates[area]||[];
 if(s.dataset.shop!==area){s.replaceChildren(...options.map(p=>{let o=document.createElement('option');o.value=p.id;o.textContent=p.name+' · ¥'+p.cost;return o}));s.dataset.shop=area;}
 s.value=selected?.id||'';q('handClose').textContent='返回店内';
}
q('physicalTicketPicker').addEventListener('change',e=>{if(tableMode&&!transactionBusy&&(!ticket||ticket.done)){let item=templates[area]?.find(p=>p.id===e.target.value);if(item){selectProduct(item);syncTableSelection();render(true)}}});
const tableObserver=new MutationObserver(()=>{if(tableMode){if(selected?.id!==tableSelected){syncTableSelection();render(true)}updateTableSelector()}});
tableObserver.observe(q('result'),{childList:true,characterData:true,subtree:true});
const tableTicketObserver=new MutationObserver(()=>{
 if(tableMode&&!q('ticket').hidden&&ticket&&!ticket.done){setTableMode(false);render(true)}
});
tableTicketObserver.observe(q('ticket'),{attributes:true,attributeFilter:['hidden']});

window.addEventListener('paper:take',()=>{if(tableMode){setTableMode(false);render(true)}});
window.addEventListener('paper:verified',()=>{if(document.body.classList.contains('handMode'))render(true)});
function resize(){let w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h){let v=renderer.getSize(new THREE.Vector2());if(v.x!==w||v.y!==h){renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}}}
function render(force=false){if(!loaded||(!showing&&!force))return;resize();cam.position.set(player.x,player.y,player.z);cam.rotation.order='YXZ';cam.rotation.set(player.pitch,Math.PI+player.yaw,0);const renderStart=performance.now();if(tableMode){tableFrame();renderer.render(scene,tableCamera)}else renderer.render(scene,cam);const renderEnd=performance.now();window.paperPerfPush?.(renderEnd,!!(approaching||drag||keys.size||held.size||Math.hypot(moveVelocity.x,moveVelocity.z)>.025),renderEnd-renderStart)}
function setQuality(next,manual=true){
 if(next==='自动'){autoQuality=true;quality=(matchMedia('(pointer:coarse)').matches||navigator.hardwareConcurrency<=4)?'低':'中'}
 else if(['低','中','高'].includes(next)){quality=next;if(manual)autoQuality=false}
 try{localStorage.setItem('paper-scratch-quality',quality);localStorage.setItem('paper-scratch-quality-mode',autoQuality?'auto':'manual')}catch{}
 q('qualityToggle').textContent=autoQuality?'画质：自动('+quality+')':'画质：'+quality;
 if(!renderer)return;const dpr=quality==='低'?.86:quality==='中'?1.28:1.8;renderer.setPixelRatio(Math.min(devicePixelRatio||1,dpr));renderer.shadowMap.enabled=quality!=='低';if(dayLight){let size=quality==='高'?2048:1024;if(dayLight.shadow.mapSize.x!==size){dayLight.shadow.mapSize.set(size,size);if(dayLight.shadow.map){dayLight.shadow.map.dispose();dayLight.shadow.map=null}}}renderer.shadowMap.needsUpdate=true;frameHistory=[];lastQualityChange=performance.now();render(true)
}
function adaptQuality(t,dt,movingNow){if(!autoQuality||!movingNow||t-lastQualityChange<2300)return;if(dt>0&&dt<5)frameHistory.push(dt);if(frameHistory.length<8)return;let average=frameHistory.reduce((a,b)=>a+b,0)/frameHistory.length;if(average>.060&&quality!=='低'){frameHistory=[];setQuality(quality==='高'?'中':'低',false);return}if(frameHistory.length<24)return;frameHistory=[];if(average>.034&&quality!=='低')setQuality(quality==='高'?'中':'低',false);else if(average<.018&&quality!=='高'&&!matchMedia('(pointer:coarse)').matches&&(devicePixelRatio||1)>1.05)setQuality(quality==='低'?'中':'高',false)}

function updateLighting(){q('nightToggle').textContent=night?'灯光：夜':'灯光：日';if(!loaded)return;let outdoors=area==="street";facadeMaterials.forEach(m=>m.color.set(night?0xd4d8dc:0xffffff));scene.background=outdoors?(photoCache['neighborhood.webp']||hdrMaps.street||new THREE.Color(night?0x24344a:0x687b8b)):new THREE.Color(0xd6d1c6);scene.backgroundBlurriness=outdoors?.006:0;scene.backgroundIntensity=outdoors?(night?.72:1.08):.85;scene.environment=outdoors?hdrMaps.street:hdrMaps.indoor;scene.environmentIntensity=outdoors?(night?.55:1.05):.88;scene.fog=outdoors?new THREE.FogExp2(night?0x32465a:0x7f8b95,.013):null;if(dayLight)dayLight.intensity=outdoors?(night?.42:1.65):.12;if(skyLight)skyLight.intensity=outdoors?(night?.48:1.04):area==='sport'?.73:.67;renderer.toneMappingExposure=outdoors?(night?1.08:1.20):1.14;q('nightToggle').textContent=night?'灯光：夜':'灯光：日';renderer.shadowMap.needsUpdate=true;render()}
function activate(s){area=s;Object.entries(worldGroups).forEach(([key,g])=>g.visible=key===s);player={x:s==='street'?3.55:0,z:s==='street'?-13.0:-3.35,y:1.67,yaw:0,pitch:s==='street'?-.015:-.05};moveVelocity={x:0,z:0};updateLighting();hint();render()}
function hint(){q('locationText').textContent=area==='street'?'街区 · 选一家店':palette[area].name;q('worldBalance').textContent='¥'+state.balance+' 模拟';let s=nearestStore();let near=player.z>1.2&&Math.abs(player.x-storeX[s])<2.5;q('worldHint').textContent=!loaded?'正在加载 3D 街区…':area==='street'?(near?'E 进入店内':'WASD 移动 · 拖动视角 · E 互动 · Esc 返回'):(player.z>-2.0?'点击票堆 · E 到柜台 · Esc 返回':'点击票堆选票，或按 E 靠近柜台');q('fastSport').hidden=q('fastWelfare').hidden=q('fastIntl').hidden=q('fastEurope').hidden=area!=='street';q('backStreet').hidden=q('fastCounter').hidden=area==='street'}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function enter(s){if(transactionBusy||scanning||paperGameModalOpen()||ticket&&!ticket.done)return;if(!loaded||switching||approaching||s===area)return;switching=true;rememberGuide();clearMove();moveVelocity={x:0,z:0};q('fastSport').disabled=q('fastWelfare').disabled=q('fastIntl').disabled=q('fastEurope').disabled=true;const shade=q('transitionShade');shade.classList.add('on');q('worldHint').textContent=s==='street'?'返回街区…':'正在加载店铺…';try{if(s!=='street')await ensureShop(s);if(!reduced)await pause(225);activate(s);refreshAmbient();if(s!=='street'&&s!=='intl')ensureTool();}catch(e){console.warn(e);q('worldHint').textContent='店铺模型加载失败，可直接刮票。'}finally{shade.classList.remove('on');switching=false;q('fastSport').disabled=q('fastWelfare').disabled=q('fastIntl').disabled=q('fastEurope').disabled=false}}
async function approachDesk(){if(approaching||switching||!showing)return false;approaching=true;clearMove();moveVelocity={x:0,z:0};const from={...player},to={x:0,z:-1.74,y:1.64,yaw:0,pitch:-.29};let now=performance.now(),duration=reduced?0:620;await new Promise(resolve=>{function step(t){let a=duration?Math.min(1,(t-now)/duration):1,e=a*a*(3-2*a);for(const k of Object.keys(to))player[k]=from[k]+(to[k]-from[k])*e;render();if(a<1)requestAnimationFrame(step);else resolve()}requestAnimationFrame(step)});approaching=false;return true}

async function openCounter(s=area,direct=false,productId=null){
 if(transactionBusy||scanning||paperGameModalOpen())return;
 rememberGuide();
 if(approaching||switching&&!direct)return;
 if(!direct&&loaded&&area!=='street'&&showing){if(!await approachDesk())return;}if(transactionBusy||scanning||paperGameModalOpen())return;
 if(s==='street')s=shop;
 if(s!=='intl')ensureTool();
 if(ticket&&!ticket.done&&ticket.shop!==s)s=ticket.shop;
 if(shop!==s||!ticket||ticket.done)switchShop(s);
 if(productId&&(!ticket||ticket.done)){let picked=templates[s].find(t=>t.id===productId);if(picked){selected=picked;showShop(s)}}
 if(direct||!loaded||area==="street"){setTableMode(false);document.body.classList.remove("handMode","handTicket");q("handHud").hidden=true;wrap.hidden=true;showing=false;refreshAmbient();clearMove();moveVelocity={x:0,z:0};cancelAnimationFrame(raf);window.scrollTo({top:0});return}
 // Keep the rendered first-person counter in view. The printed ticket is held in front of it, not a separate page.
 showing=false;refreshAmbient();clearMove();moveVelocity={x:0,z:0};cancelAnimationFrame(raf);wrap.hidden=false;document.body.classList.add("handMode");document.body.classList.toggle("handTicket",!!(ticket&&!ticket.done));q("handHud").hidden=false;update();if(!ticket||ticket.done){setTableMode(true);q('result').textContent=selected.name+' · ¥'+selected.cost+' 模拟';updateTableSelector()}else{setTableMode(false);render(true)}
 if(productId&&!ticket){q("result").textContent="已选择 "+selected.name+"，确认领取后才扣减模拟余额。";q("buy").focus({preventScroll:true})}
 if(ticket&&!ticket.done)requestAnimationFrame(()=>{document.querySelector("main.layout").scrollTop=0;if(!maskReady)drawMask()});
}
function returnCounter(){if(transactionBusy||scanning||paperGameModalOpen()||ticket&&!ticket.done)return;setTableMode(false);moveVelocity={x:0,z:0};const from={...player};const end={x:0,z:-3.35,y:1.67,yaw:0,pitch:-.05};document.body.classList.remove("handMode","handTicket");q("handHud").hidden=true;switchShop(area==="street"?shop:area);wrap.hidden=false;showing=true;refreshAmbient();last=performance.now();hint();render();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);if(area!=='street'){approaching=true;const t0=performance.now(),duration=reduced?0:480;function retreat(t){let a=duration?Math.min(1,(t-t0)/duration):1,e=a*a*(3-2*a);for(let k of Object.keys(end))player[k]=from[k]+(end[k]-from[k])*e;render();if(a<1)requestAnimationFrame(retreat);else approaching=false}requestAnimationFrame(retreat)}}
function action(){if(!loaded)return;if(area==='street'){let s=nearestStore();if(player.z>.55&&Math.abs(player.x-storeX[s])<3.0)enter(s);else if(hoverTarget&&Object.hasOwn(storeX,hoverTarget.userData.target))enter(hoverTarget.userData.target);else q('worldHint').textContent='靠近店门按 E，或点击招牌进入。'}else openCounter(area)}
function show(initial=false){setTableMode(false);if(initial!==true&&(transactionBusy||scanning||paperGameModalOpen()))return;if(ticket&&!ticket.done){q('result').textContent='请先结算当前票券再返回街区。';return}wrap.hidden=false;showing=true;if(loaded)activate('street');refreshAmbient();last=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame)}
const keymap={w:'w',a:'a',s:'s',d:'d',ArrowUp:'w',ArrowDown:'s',ArrowLeft:'left',ArrowRight:'right',q:'left',f:'right'};
const syncKeys=()=>wrap.querySelectorAll('[data-move]').forEach(b=>b.classList.toggle('pressed',keys.has(b.dataset.move)||held.has(b.dataset.move)));
function clearMove(){keys.clear();held.clear();syncKeys()}
window.addEventListener('paper:settings-open',()=>{clearMove();drag=null;moveVelocity={x:0,z:0}});
function goBack(){if(!q('ledger').hidden||!q('guide').hidden)return;if(document.body.classList.contains('handMode')){if(ticket&&!ticket.done){q('result').textContent='先结算手上的票，再返回柜台。';return}returnCounter();return}if(showing&&area!=='street'){enter('street');return}if(!showing&&(!ticket||ticket.done))show()}
window.addEventListener('keydown',e=>{if(paperGameModalOpen()||transactionBusy||scanning||e.ctrlKey||e.metaKey||e.altKey||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;let k=e.key.length===1?e.key.toLowerCase():e.key;if(k==='Escape'&&!e.repeat){e.preventDefault();goBack();return}if(!showing||switching||approaching||!q('ledger').hidden||!q('guide').hidden)return;if(k==='e'){e.preventDefault();if(!e.repeat)action();return}if(keymap[k]){e.preventDefault();keys.add(keymap[k]);syncKeys()}});window.addEventListener('keyup',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;if(keymap[k]){keys.delete(keymap[k]);syncKeys()}});window.addEventListener('blur',()=>{clearMove();drag=null;moveVelocity={x:0,z:0}});const has=k=>keys.has(k)||held.has(k);
function frame(t){if(!showing)return;if(switching||approaching||paperGameModalOpen()||transactionBusy||scanning){if(keys.size||held.size||drag){clearMove();drag=null;moveVelocity={x:0,z:0}}last=t;raf=requestAnimationFrame(frame);return}let realDt=Math.max((t-last)/1000,0),dt=Math.min(realDt,.06);last=t;let changed=false;if(has('left')){player.yaw+=1.72*dt;changed=true}if(has('right')){player.yaw-=1.72*dt;changed=true}let f=(has('w')?1:0)-(has('s')?1:0),s=(has('d')?1:0)-(has('a')?1:0),mag=Math.hypot(f,s)||1,speed=(area==='street'?2.75:1.8)/mag,tx=(Math.sin(player.yaw)*f-Math.cos(player.yaw)*s)*speed,tz=(Math.cos(player.yaw)*f+Math.sin(player.yaw)*s)*speed,blend=1-Math.exp(-dt*16);moveVelocity.x+=(tx-moveVelocity.x)*blend;moveVelocity.z+=(tz-moveVelocity.z)*blend;if(Math.hypot(moveVelocity.x,moveVelocity.z)>.025){player.x+=moveVelocity.x*dt;player.z+=moveVelocity.z*dt;if(area==='street'){player.x=clamp(player.x,-11.2,18.3);player.z=clamp(player.z,-16,2.55)}else{player.x=clamp(player.x,-2.85,2.85);player.z=clamp(player.z,-4.0,-.95)}moving+=dt*10;player.y=1.67+(reduced?0:Math.sin(moving)*.016);foot+=dt;if(foot>.42){foot=0;tone('step')}changed=true}else if(Math.abs(player.y-1.67)>.003){player.y+=(1.67-player.y)*.3;changed=true}if(npcs[area]&&t-lastIdle>(quality==='低'?500:quality==='中'?340:220)){lastIdle=t;npcs[area].rotation.z=Math.sin(t*.0012)*.008;npcs[area].position.y=Math.sin(t*.0017)*.008;changed=true}if(changed){hint();render();adaptQuality(t,realDt,!!(f||s||has('left')||has('right')))}raf=requestAnimationFrame(frame)}
function rayHit(x,y){if(!loaded||switching||approaching)return null;let r=canvas.getBoundingClientRect();if(!r.width||!r.height)return null;ray.setFromCamera(new THREE.Vector2((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1),cam);return ray.intersectObjects(hotspots.filter(o=>o.parent?.visible))[0]?.object||null}
canvas.addEventListener('pointerdown',e=>{if(tableMode){tablePointer={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);e.preventDefault();return;}if(paperGameModalOpen()||transactionBusy||scanning||!showing||switching||approaching||!q('ledger').hidden||!q('guide').hidden)return;drag={x:e.clientX,y:e.clientY,origX:e.clientX,origY:e.clientY};canvas.setPointerCapture(e.pointerId);e.preventDefault()});canvas.addEventListener('pointermove',e=>{if(tableMode){return}if(!drag){if(showing&&e.pointerType==='mouse'&&performance.now()-lastHover>75){lastHover=performance.now();hoverTarget=rayHit(e.clientX,e.clientY);canvas.style.cursor=hoverTarget?'pointer':'grab';if(hoverTarget){let d=hoverTarget.userData;if(d.target==='counter'){let item=templates[area]?.find(v=>v.id===d.product);q('worldHint').textContent=item?'点击选择 '+item.name+' · '+'¥'+item.cost+' 模拟':'点击柜台选票'}else q('worldHint').textContent='点击进入'+palette[d.target].name}else hint()}return}player.yaw-=(e.clientX-drag.x)*.004;player.pitch=clamp(player.pitch+(drag.y-e.clientY)*.003,-.40,.35);drag.x=e.clientX;drag.y=e.clientY;render();hint()});canvas.addEventListener('pointerup',e=>{if(tableMode){if(tablePointer&&Math.hypot(e.clientX-tablePointer.x,e.clientY-tablePointer.y)<12)pickTableAt(e.clientX,e.clientY);tablePointer=null;return}if(drag&&loaded&&Math.hypot(e.clientX-drag.origX,e.clientY-drag.origY)<7){let hit=rayHit(e.clientX,e.clientY);if(hit){if(hit.userData.target==='counter')openCounter(area,false,hit.userData.product);else enter(hit.userData.target)}}drag=null;});['pointercancel','lostpointercapture'].forEach(e=>canvas.addEventListener(e,()=>drag=null));window.addEventListener('resize',()=>{if(loaded&&!wrap.hidden)requestAnimationFrame(()=>render(true))});canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();clearMove();moveVelocity={x:0,z:0};showing=false;cancelAnimationFrame(raf);q('worldHint').textContent='3D 暂时不可用；仍可继续直接刮票。';q('fastSport').disabled=q('fastWelfare').disabled=q('fastIntl').disabled=q('fastEurope').disabled=true;refreshAmbient()});canvas.addEventListener('webglcontextrestored',()=>{if(!loaded)return;q('fastSport').disabled=q('fastWelfare').disabled=q('fastIntl').disabled=q('fastEurope').disabled=false;if(!wrap.hidden&&!document.body.classList.contains('handMode')){showing=true;last=performance.now();render(true);raf=requestAnimationFrame(frame)}});
wrap.querySelectorAll('[data-move]').forEach(b=>{let k=b.dataset.move;b.addEventListener('pointerdown',e=>{if(paperGameModalOpen()||transactionBusy||scanning)return;b.setPointerCapture(e.pointerId);held.add(k);syncKeys();e.preventDefault()});['pointerup','pointercancel','lostpointercapture'].forEach(e=>b.addEventListener(e,()=>{held.delete(k);syncKeys()}))});
q('exploreAgain').onclick=show;q('directPlay').onclick=async()=>{if(!loaded){openCounter(area,true);return}if(area==='street'){await enter(shop);if(area==='street'){openCounter(shop,true);return}}await openCounter(area)};q('handClose').onclick=()=>{if(!transactionBusy&&!scanning&&ticket?.done&&document.body.classList.contains('handMode')){switchShop(area==='street'?shop:area);setTableMode(true);update();q('result').textContent=selected.name+' · ¥'+selected.cost+' 模拟';updateTableSelector();render(true);return}returnCounter()};q('nightToggle').onclick=()=>{night=!night;savePreference('paper-scratch-light',night?'night':'day');updateLighting()};updateLighting();q('qualityToggle').onclick=()=>setQuality(autoQuality?'低':quality==='低'?'中':quality==='中'?'高':'自动');q('qualityToggle').textContent=autoQuality?'画质：自动('+quality+')':'画质：'+quality;q('fastSport').onclick=()=>enter('sport');q('fastWelfare').onclick=()=>enter('welfare');q('fastIntl').onclick=()=>enter('intl');q('fastEurope').onclick=()=>enter('europe');q('backStreet').onclick=()=>enter('street');q('worldLedger').onclick=()=>{clearMove();moveVelocity={x:0,z:0};openLedger()};q('worldGuide').onclick=()=>{clearMove();moveVelocity={x:0,z:0};openGuide()};q('tipGuide').onclick=openGuide;q('tipClose').onclick=rememberGuide;q('fastCounter').onclick=()=>openCounter(area);q('interaction').onclick=action;
async function init(){try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.23;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;scene=new THREE.Scene();skyLight=new THREE.HemisphereLight(0xe3f1ff,0x65554d,1.25);scene.add(skyLight);let sun=new THREE.DirectionalLight(0xffe0b7,1.65);dayLight=sun;sun.position.set(-6,9,-5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-12;sun.shadow.camera.right=12;sun.shadow.camera.top=14;sun.shadow.camera.bottom=-12;sun.shadow.bias=-.0007;scene.add(sun);
 // Initial street: only exterior assets and outdoor light. Indoor models/HDR load on entering; scratch tools on first use.
 await Promise.all([loadHDR('street'),loadAsset('store'),loadAsset('plant'),preloadTex('neighborhood.webp'),...materialTextures(['asphalt','paving','limestone','blueLaminate','greenPaint','redLacquer']),...Object.keys(palette).filter(s=>s!=='europe').map(s=>preloadTex('facade-'+s+'.webp')),...palette.europe.themes.slice(0,3).map(preloadTex)]);if(photoCache['neighborhood.webp'])photoCache['neighborhood.webp'].mapping=THREE.EquirectangularReflectionMapping;
 worldGroups={street:createStreet()};scene.add(worldGroups.street);loaded=true;setQuality(autoQuality?'自动':quality,false);activate('street');q('fastSport').disabled=q('fastWelfare').disabled=q('fastIntl').disabled=q('fastEurope').disabled=false;hint();render();if(!guideSeen&&!ticket&&state.count===0)q('welcomeTip').hidden=false;if(ticket&&!ticket.done&&ticket.product.kind!=='pull')ensureTool();
 }catch(e){console.warn(e);q('worldHint').textContent='当前设备无法加载 3D，仍可直接刮票。';q('fastSport').disabled=q('fastWelfare').disabled=q('fastIntl').disabled=q('fastEurope').disabled=true}}
q('fastSport').disabled=q('fastWelfare').disabled=q('fastIntl').disabled=q('fastEurope').disabled=true;if(!ticket||ticket.done){show(true);hint()}else wrap.hidden=true;init();
