/* Shared visual and physical scratch footprints. Coordinates are CSS pixels, not backing-store pixels. */
(function(root){
 "use strict";
 const tools=Object.freeze({
  coin:Object.freeze({id:"coin",name:"硬币",size:"小范围",width:24,height:17,angle:-.59,shape:"ellipse",edgeRadius:8.5,step:3.25}),
  scraper:Object.freeze({id:"scraper",name:"刮片",size:"中范围",width:36,height:22,angle:-.59,shape:"rounded",edgeRadius:7,step:4.5}),
  card:Object.freeze({id:"card",name:"宽刮卡",size:"大范围",width:56,height:30,angle:-.59,shape:"rounded",edgeRadius:6,step:6})
 });
 const validId=id=>Object.hasOwn(tools,id)?id:"coin";
 function metrics(id,screenWidth){
  const profile=tools[validId(id)],factor=screenWidth<=640?.775:1;
  return {...profile,width:profile.width*factor,height:profile.height*factor,edgeRadius:profile.edgeRadius*factor,step:profile.step*factor};
 }
 function inBounds(p,w,h){return p.x>=0&&p.y>=0&&p.x<=w&&p.y<=h}
 // Called only if the segment starts inside. Clip a captured pointer at the page edge,
 // then break the stroke; re-entering won't erase a diagonal across the ticket.
 function clippedEnd(start,end,w,h){
  if(inBounds(end,w,h))return end;
  let f=1,dx=end.x-start.x,dy=end.y-start.y;
  if(dx>0)f=Math.min(f,(w-start.x)/dx);else if(dx<0)f=Math.min(f,-start.x/dx);
  if(dy>0)f=Math.min(f,(h-start.y)/dy);else if(dy<0)f=Math.min(f,-start.y/dy);
  f=Math.max(0,Math.min(1,f));
  return {x:Math.max(0,Math.min(w,start.x+f*dx)),y:Math.max(0,Math.min(h,start.y+f*dy))};
 }
 function planStroke(last,end,w,h){
  if(inBounds(end,w,h))return {start:last&&inBounds(last,w,h)?last:end,end,continueAt:end};
  if(!last||!inBounds(last,w,h))return null;
  return {start:last,end:clippedEnd(last,end,w,h),continueAt:null};
 }
 // The canvas already contains only opaque scratch pads; destination-out leaves the printed
 // paper, rules, result engine, and surrounding UI untouched. Retains fine ragged foil edges.
 function erase(ctx,stroke,profile,sx,sy){
  const {start,end}=stroke,dx=end.x-start.x,dy=end.y-start.y,dist=Math.hypot(dx,dy),n=Math.min(800,Math.max(1,Math.ceil(dist/profile.step)));
  const hw=profile.width/2,hh=profile.height/2;
  ctx.save();ctx.setTransform(sx,0,0,sy,0,0);ctx.globalCompositeOperation="destination-out";ctx.fillStyle="#000";
  for(let i=0;i<=(dist>.01?n:0);i++){
   const t=i/n,x=start.x+dx*t,y=start.y+dy*t;
   const hash=Math.sin(Math.floor(x)*12.9898+Math.floor(y)*78.233)*43758.5453,g=hash-Math.floor(hash),j=(g-.5)*1.6;
   ctx.save();ctx.translate(x,y);ctx.rotate(profile.angle);
   ctx.beginPath();
   if(profile.shape==="ellipse")ctx.ellipse(0,0,hw+j,hh+j*.3,0,0,Math.PI*2);
   else ctx.roundRect(-hw-j,-hh-j*.3,2*(hw+j),2*(hh+j*.3),Math.max(1,Math.min(profile.edgeRadius,hh-1)));
   ctx.fill();
   // Tiny separated chips around the footprint; do not increase the primary range.
   ctx.globalAlpha=.45;
   for(let k=0;k<3;k++){const a=k*2.094+g*2*Math.PI;ctx.beginPath();ctx.ellipse(Math.cos(a)*(hw-.6),Math.sin(a)*(hh-.5),.7,.5,0,0,2*Math.PI);ctx.fill()}
   ctx.restore();
  }
  ctx.restore();
  const margin=Math.hypot(hw,hh)+2;
  return {low:(Math.min(start.y,end.y)-margin)*sy,high:(Math.max(start.y,end.y)+margin)*sy,distance:dist};
 }
 root.paperScratchTools=Object.freeze({tools,validId,metrics,inBounds,clippedEnd,planStroke,erase});
})(typeof window!=="undefined"?window:globalThis);
