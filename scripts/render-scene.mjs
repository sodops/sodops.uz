// Draws the night scene (src/assets/moon.webp, ridge.webp) from noise. Run: node scripts/render-scene.mjs
import fs from 'node:fs';
import { chromium } from '@playwright/test';
const b=await chromium.launch(); const p=await b.newPage();
const out=await p.evaluate(()=>{
  // seeded value noise with smooth derivative
  const P=new Uint8Array(65536); let s=20261222; for(let i=0;i<65536;i++){s=(Math.imul(s,1664525)+1013904223)>>>0;P[i]=s>>>24;}
  const g=(x,y)=>P[((x&255)<<8|(y&255))]/255;
  const n=(x,y)=>{const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*u*(u*(u*6-15)+10);v=v*v*v*(v*(v*6-15)+10);
    const a=g(i,j),c=g(i+1,j),d=g(i,j+1),e=g(i+1,j+1);return a+(c-a)*u+(d-a)*v+(a-c-d+e)*u*v;};
  const fbm=(x,y,o)=>{let r=0,a=.5;for(let i=0;i<o;i++){r+=a*n(x,y);a*=.5;const t=x*1.6-y*1.2;y=x*1.2+y*1.6;x=t+17.3;}return r;};
  const H=(x,y,o)=>{ // ridged multifractal
    const wx=fbm(x*.7+5,y*.7,3)*.9, wy=fbm(x*.7,y*.7+9,3)*.9; x+=wx;y+=wy;
    let r=0,a=.55,w=1;for(let i=0;i<o;i++){let v=1-Math.abs(n(x,y)*2-1);v*=v;r+=a*v*w;w=Math.min(1,v*1.7);a*=.48;const t=x*1.6-y*1.2;y=x*1.2+y*1.6;x=t+11.7;}
    return r;};
  const W=2400,HH=1100,c=document.createElement('canvas');c.width=W;c.height=HH;const im=c.getContext('2d').createImageData(W,HH),D=im.data;
  const buf=new Float32Array(W).fill(HH), camH=.86, hor=560, sc=1180;
  const L=[.62,.42,.66]; // moon: to the right, behind
  const fog=[74,99,132];
  for(let z=2.6;z<13;z*=1.0011){
    const oct=z<5?8:z<8?7:6, t0=Math.min(1,Math.max(0,(z-3)/4.5)), amp=.12+1.75*t0*t0*(3-2*t0);
    for(let x=0;x<W;x++){
      const wx=(x/W-.5)*z*2.0+3.4, wz=z+2.1;
      const h=H(wx*.62,wz*.62,oct)*amp*1.35;
      const y=hor+(camH-h)/z*sc; if(y>=buf[x])continue;
      const e=.0035*z, hx=H((wx+e)*.62,wz*.62,oct)*amp*1.35, hz=H(wx*.62,(wz+e)*.62,oct)*amp*1.35;
      let nx=-(hx-h)/e,nz=-(hz-h)/e,ny=1,l=Math.hypot(nx,ny,nz);nx/=l;ny/=l;nz/=l;
      const dif=Math.max(0,nx*L[0]+ny*L[1]+nz*L[2]), snow=Math.min(1,Math.max(0,(ny-.42)*4))*Math.min(1,Math.max(0,(h-.25)*3));
      const k=.10+1.05*dif, sky=.10+.12*ny;
      let r=(20+150*snow)*k+30*sky, gg=(28+172*snow)*k+52*sky, bb=(42+196*snow)*k+84*sky;
      const f=1-Math.exp(-Math.pow(z/11,1.9)), lo=Math.max(0,.55-h)*Math.min(1,z/6)*1.1, F=Math.min(.93,f+lo*(1-f));
      r+=(fog[0]-r)*F;gg+=(fog[1]-gg)*F;bb+=(fog[2]-bb)*F;
      const y0=Math.max(0,Math.floor(y)),y1=Math.min(HH,Math.ceil(buf[x]));
      for(let yy=y0;yy<y1;yy++){const q=(yy*W+x)*4;const a=yy===y0?1-(y-Math.floor(y)):1; if(D[q+3]===255)continue; D[q]=r;D[q+1]=gg;D[q+2]=bb;D[q+3]=255*a;}
      buf[x]=y;
    }
  }
  c.getContext('2d').putImageData(im,0,0); const ridge=c.toDataURL('image/webp',.82);
  // moon
  const M=1000,m=document.createElement('canvas');m.width=m.height=M;const mc=m.getContext('2d'),mi=mc.createImageData(M,M);
  const cr=[];for(let i=0;i<170;i++){const a=g(i,91)*6.283,q=Math.sqrt(g(i,17)),r=.005+.035*Math.pow(g(i,53),9);cr.push([Math.cos(a)*q,Math.sin(a)*q,r]);}
  for(let y=0;y<M;y++)for(let x=0;x<M;x++){const u=(x-M/2)/(M/2-3),v=(y-M/2)/(M/2-3),r2=u*u+v*v,q=(y*M+x)*4;if(r2>1.01)continue;
    const zz=Math.sqrt(Math.max(0,1-r2)),pu=u/(.45+.55*zz),pv=v/(.45+.55*zz);
    let t=.80+.16*fbm(pu*9+3,pv*9+3,6); const mar=fbm(pu*1.5+8.2,pv*1.5+2.4,5); t-=.34*Math.min(1,Math.max(0,(mar-.44)*4));
    for(const [cx,cy,cr0] of cr){const d=Math.hypot(u-cx,v-cy)/cr0;if(d<1.5){const sh=((u-cx)*-.7+(v-cy)*-.7)/cr0;t+=d<1?-.015+.04*-sh*d:.05*(1.5-d);}}
    t*=.74+.26*zz; const e=Math.min(1,Math.max(0,(1-Math.sqrt(r2))*(M/2)/1.5));
    mi.data[q]=212*t+14;mi.data[q+1]=224*t+16;mi.data[q+2]=238*t+20;mi.data[q+3]=255*e;}
  mc.putImageData(mi,0,0); return {ridge,moon:m.toDataURL('image/webp',.86)};
});
for(const k in out)fs.writeFileSync(`src/assets/${k}.webp`,Buffer.from(out[k].split(',')[1],'base64')); await b.close();
