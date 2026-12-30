/* Decorative loop for the CK still. No chat pixels or input text. */
(() => {
  'use strict';
  const script = document.currentScript;
  const source = script.dataset.night || new URL('zip-night.webp', script.src).href;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const night = new Image();
  const limit = v => Math.min(1, Math.max(0, v));
  const smooth = v => (v = limit(v), v*v*(3-2*v));
  const tau = 2*Math.PI;
  const chrome = ['#142539','#faf9ee','#8d9fbc','#394860','#e4f2ff','#fff8e8','#b5b7b8','#504842','#e2bb9b','#171e2e'];
  const edge = ['#536579','#fff','#74829a','#212839','#b4bcc9','#fff0da','#453342'];

  function ramp(g, x, y, dx, dy, colors) {
    const grad = g.createLinearGradient(x, y, x+dx, y+dy);
    colors.forEach((color,i) => grad.addColorStop(i/(colors.length-1),color));
    return grad;
  }
  function sprite(w,h,draw) {
    const bitmap = document.createElement('canvas');
    bitmap.width = w*2; bitmap.height = h*2;
    const g = bitmap.getContext('2d');
    g.scale(2,2); g.translate(w/2,0); g.lineJoin='round';
    function paint(path,fill,stroke,width=1) {
      const p = new Path2D(path);
      if (fill) {g.fillStyle=fill; g.fill(p,'evenodd');}
      if (stroke) {g.strokeStyle=stroke; g.lineWidth=width; g.stroke(p);}
    }
    draw(g,paint);
    return bitmap;
  }
  // Hardware is painted once. The pivot, slider and pull tab turn independently.
  function hardware() {
    const body=sprite(152,160,(g,path)=>{
      const hull='M-46 43 Q-54 15 -30 13 Q-1 19 30 13 Q54 15 46 43 L31 76 Q28 81 28 101 Q28 109 20 110 L-20 110 Q-28 109 -28 101 Q-28 81 -31 76 Z';
      g.shadowBlur=17; g.shadowOffsetY=16; g.shadowColor='#020615ee';
      path(hull,'#101729','#111921',6);
      g.shadowBlur=0;g.shadowColor='transparent';
      g.translate(0,-5);
      path(hull,ramp(g,-48,18,94,16,chrome),ramp(g,-21,10,32,110,edge),3.6);
      path('M-40 42 Q-46 20 -28 20 Q0 25 28 20 Q46 20 40 42 L24 78 Q22 85 22 97 Q0 103 -22 97 Q-22 85 -24 78 Z',
        ramp(g,-35,10,72,45,['#96a1b4','#f9ffff','#a6b3c3','#556279','#202836','#504c4c','#f9debc','#8490a0']), '#343746',1.5);
      path('M-42 38 Q-46 17 -27 18 L-13 20 M43 30 Q40 12 25 18',null,'#ffffffe0',2.5);
      path('M-13 34 Q0 26 13 34 L17 75 Q-2 81 -17 75 Z','#091422cc','#dae5f2',1.4);
    });
    const loop=sprite(66,96,(g,path)=>{
      path('M-12 68 L-11 31 Q-10 23 0 23 Q10 23 11 31 L12 68 Q10 77 0 77 Q-10 77 -12 68 Z',ramp(g,-12,0,24,0,chrome),'#182133',2.5);
      path('M-7 46 L-6 30 Q0 24 6 30 L7 63 L-7 63 Z',ramp(g,0,25,0,41,edge));
      path('M-7 67 Q1 71 7 67',null,'#fffffc',2);
    });
    const tab=sprite(130,205,(g,path)=>{
      const ring='M-18 10 Q0 5 18 10 Q25 13 25 23 L31 141 Q31 152 21 155 Q0 161 -21 155 Q-31 152 -31 141 L-25 23 Q-25 13 -18 10 Z M-13 27 Q0 23 13 27 L14 44 Q0 48 -14 44 Z M-12 73 Q0 70 12 73 L16 132 Q0 136 -16 132 Z';
      g.shadowColor='#030517b0';g.shadowOffsetX=7;g.shadowOffsetY=14;g.shadowBlur=13;
      path(ring,'#16202e','#0f1827',4);
      g.shadowColor='transparent';g.shadowBlur=0;
      g.translate(0,-4);
      path(ring,ramp(g,-30,35,61,4,chrome),ramp(g,-25,25,70,99,edge),4);
      path(ring,ramp(g,0,13,-17,140,['#10142659','#ffffff66','#09163490','#79819388','#121e2fae','#fdeed466','#191d2999']));
      path('M-23 22 L-29 140 Q-29 152 -18 153 M22 16 L28 135 M-10 70 L11 70',null,'#fcffffcc',2);
      path('M-18 76 L-21 134 Q-22 139 -16 140 L14 140',null,'#222f42bc',2);
    });
    // Teeth point inward. A half-pitch stagger meshes the two rows under the shoe.
    const tooth=sprite(44,24,(g,path)=>{
      const t='M-18 5 L-6 5 Q-2 10 4 7 Q6 3 10 4 L16 6 L16 16 L10 19 Q6 20 4 16 Q-2 13 -6 18 L-18 18 Z';
      path(t,ramp(g,-10,4,1,15,['#e1e5f4','#99abc1','#53637a','#283140','#0b1726']),'#0d1626',1);
      path('M-16 7 H-8 L-5 11 H5 L9 6 H13 L15 8',null,'#fff9ee',1.3);
      path('M-14 11 H-6 M10 10 L14 10',null,'#aeb9c7',2);
      path('M-16 15 H-7',null,'#101829',2);
    });
    const star=sprite(124,124,(g,path)=>{
      const light=g.createRadialGradient(0,62,0,0,62,57);
      light.addColorStop(0,'#fffbef');light.addColorStop(.14,'#ffe6bb8c');
      light.addColorStop(.55,'#c0e8ff26');light.addColorStop(1,'#87cfff00');
      g.fillStyle=light;g.fillRect(-62,0,124,124);
      path('M0 17 Q2 59 4 59 L41 62 L4 65 Q2 66 0 107 Q-2 65 -4 65 L-41 62 L-4 59 Q-2 59 0 17','#fffbe7');
    });
    return {body,loop,tab,tooth,star};
  }

  // All underwater & city artwork is built from vector paths and seeded geometry.
  function landscape(width,height,dpr) {
    const k=dpr;
    const H=900, W=H*width/height, factor=height*k/H;
    let seed=9182;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const make=()=>{
      const c=document.createElement('canvas');
      c.width=Math.ceil(width*k);c.height=Math.ceil(height*k);return c;
    };
    const flats=[];
    let c;
    const gradient=(y,stop,colors)=>ramp(c,0,y,0,stop-y,colors);
    function box(x,y,w,h,color) {c.fillStyle=color;c.fillRect(x,y,w,h);}
    function path(p,color,line=0) {
      const shape=new Path2D(p);
      if(line){c.strokeStyle=color;c.lineWidth=line;c.stroke(shape);}
      else {c.fillStyle=color;c.fill(shape);}
    }
    function oval(x,y,r,ry,color,tilt=0) {
      c.beginPath();c.ellipse(x,y,r,ry,tilt,0,tau);c.fillStyle=color;c.fill();
    }
    function glow(x,y,r,colors) {
      const grad=c.createRadialGradient(x,y,0,x,y,r);
      colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v));
      box(x-r,y-r,r*2,r*2,grad);
    }
    function place(x,y,s,a,draw) {
      c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);draw();c.restore();
    }
    function ocean() {
      seed=8923;
      box(0,0,W,H,gradient(0,876,['#abfaf2','#09acbe','#037fa3','#024d76','#082f59','#051938']));
      glow(W*.38,-20,500,['#ffffffe6','#82ffe937','#74f4fa00']);
      // Scattered shafts of sunlight refract through the surface.
      for(let i=0;i<W/5;i++) {
        const x=rand()*W*1.5-W*.25,d=(x-W*.4)*.84-180;
        c.globalAlpha=.015+rand()*.08;
        path('M'+x+' -8l'+(rand()*22+2)+' 0 l'+(d+80)+' 777 l-138 0Z',gradient(0,694,['#ceffff','#baffff00']));
      }
      c.globalAlpha=1;
      for(let i=0;i<W*1.4;i++) {
        const y=rand()**1.85*94;
        oval(rand()*W,y,rand()*34+1,rand()*1.6,(rand()<.56?'#00759024':'#f3ffff6b'),rand()*.11-.055);
      }
      for(let i=0;i<W*1.5;i++)oval(rand()*W,rand()*800,rand()*1.3,.94,'#c2fcff6b');
      for(let i=0;i<4;i++) {
        const rocks=['#00547f87','#064068bc','#07294d','#031a33'][i];
        for(let x=-30;x<W+80;x+=6) {
          const v=Math.abs(2*x/W-1);
          const y=720-140*v+i*72+Math.sin(x/46+i*2)*21+rand()*35;
          oval(x,y+160,rand()*39+13,rand()*41+147,rocks);
        }
      }
      function branch(length,level,color) {
        path('M0 0 Q-4 '+(-length*.4)+' 0 '+(-length),color,level*1.03);
        c.translate(0,-length);
        if(level>1) for(const sign of [-1,1]) {
          c.save();c.rotate(sign*(.06+rand()*.72));branch(length*(.56+rand()*.28),level-1,color);c.restore();
        }
      }
      c.lineCap='round';
      for(const side of [1,-1]) {
        c.save();
        if(side<0){c.translate(W,0);c.scale(-1,1);}
        for(let j=0;j<32;j++) {
          const x=rand()*Math.min(W*.46,408),y=804+x*.48;
          place(x,y,.4+rand(),rand()*.92-.46,()=>branch(18+rand()*29,5,['#026282','#03a6aa','#092d4a','#064264'][j%4]));
        }
        for(let j=0;j<5;j++){
          const x=rand()*Math.min(W*.26,250);
          place(x,769+x*.65,1,rand()-.5,()=>branch(16+rand()*19,6,['#fc766b','#d34161','#ffad79','#ff6554','#7e4269'][j]));
        }
        for(let j=0;j<31;j++) {
          const x=rand()*Math.min(W*.7,600), y=820+rand()*95;
          place(x,y,.6+rand()*.8,(rand()-.45)*1.5,()=>{
            path('M-6 65Q-30 2 0 -97 Q23 -38 5 64Z',gradient(-78,52,j%2?['#0e6575','#041736']:['#023859','#020d28']));
          });
        }
        c.restore();
      }
    }

    function whale(t,small) {
      const a=Math.sin(t*1.24+(small?1:0));
      const x=W*(small?.36:.62)-Math.min(W,830)*t*(small?.032:.031);
      const y=(small?454:324)+14*a;
      place(x,y,Math.min(W/489,1.79)*(small?.44:1),.07*a+ (small?-.05:.09),()=>{
        // Tail stock bends into a pair of flukes, slightly behind the pectoral stroke.
        place(114,-12,1,a*.19,()=>{
          path('M-25 -12 Q31 -2 53 -32 Q52 -61 91 -74 Q84 -43 65 -28 Q111 -29 128 -12 Q85 -3 59 -18 Q38 8 -24 18 Z',gradient(-52,18,['#055273','#072d50','#0a5074']));
          path('M51 -36 Q59 -63 90 -73 Q70 -68 51 -36M65 -28 Q101 -33 127 -12 Q103 -25 65 -28','#83ece3');
        });
        path('M-58 7 Q-22 82 52 75 Q33 59 20 18Z','#062842');
        path('M-195 -1 C-180 -32 -91 -56 -31 -43 Q24 -46 70 -34 Q99 -37 106 -50 L114 -29 Q124 -25 137 -25 L139 -7 C111 -6 42 35 -48 41 Q-155 46 -195 9Z',
             gradient(-46,40,['#35b6c1','#135f82','#062c50','#103657','#53939e']));
        path('M-195 5 Q-114 22 -70 7 C-36 17 27 25 72 14 Q-119 84 -195 9Z',
             gradient(6,47,['#66a1a9','#b8e1d7','#6396a8']));
        for(let i=0;i<5;i++)path('M-184 '+(9+i*.9)+' Q-119 '+(25+i*6)+' -52 '+(12+i*7),'#1a577ea1',1);
        path('M-184 -13 Q-120 -57 -8 -43 Q-102 -44 -184 -13','#89faed');
        for(let j=0;j<43;j++){
          let b=j*7;
          oval(-158+b,-21+Math.sin(b*.68)*5-10*Math.sin(b*.013),1+j%3,1,'#99f6f350');
        }
        place(-51,9,1,.18*a,()=>{
          path('M-10 1 Q35 2 83 62 Q111 88 125 85 Q82 111 3 42 Q-18 25 -10 1',gradient(0,93,['#0d3961','#052844','#84cdc3']));
          path('M-5 26 Q55 92 111 88 Q33 86 -5 26','#c1eee2');
        });
        oval(-93,1,5,4,'#09253f'); oval(-94,0,1.35,1.35,'#acedea');
      });
    }
    function swim(t) {
      whale(t,true);whale(t,false);
      // Refraction over the whales. The caustics follow different periods.
      const sun=gradient(0,532,['#d5fffc32','#acf6fc11','#97edff00']);
      for(let i=0;i<7;i++){
        const x=W*(.18+i*.074)+Math.sin(t*.95+i)*15;
        const d=92*Math.cos(i*6.7+t*.49)-74;
        path('M'+x+' -3 h'+(12+10*Math.sin(i+t*1.51))+' l'+d+' 539 h-62Z',sun);
      }
      seed=1594;
      for(let i=0;i<98;i++) {
        const dx=rand(),size=3+rand()*12;
        const x=(W*(dx+.32)+t*34)%(W+80)-40;
        const a=t*6+i, y=483+dx*186+Math.sin(i)*56+Math.cos(a*.35)*9;
        place(x,y,size/11,.16*Math.cos(a*.35),()=>{
          const color=i%5===0?'#ffaf5f':i%3===0?'#67d6d4':'#002c50';
          oval(0,0,9,3.5,color);
          place(-7,0,1,Math.sin(a)*.44,()=>path('M1 0L-7 -4Q-5 0 -7 4Z',color));
          path('M-5 -2 L-3 -5 L2 -3Z',color);
        });
      }
      for(let i=0;i<70;i++) {
        const r=rand()**3*5+.4, y=869-((t*(26+r*11)+rand()*870)%930);
        const x=rand()*W+Math.cos(y*.022)*5;
        oval(x,y,r,r,'#aeffff2b');oval(x-r*.23,y-r*.52,r*.54,r*.19,'#faffffbf',-.5);
      }
    }
    function city(){
      seed=6729;
      box(0,0,W,H,gradient(0,680,['#312964','#965f99','#ff8d73','#ffca80','#fa634e']));
      const sunX=W*.65;
      glow(sunX,264,264,['#ffea95','#ffa33955','#fa993700']);
      oval(sunX,264,74,74,'#fff6c5');
      for(let i=0;i<54;i++) {
        const x=rand()*W,y=rand()*310;
        for(let j=0;j<5;j++)oval(x+rand()*106,y+rand()*9,rand()*68,rand()*3.5,'#ffc5ad55');
      }
      for(let i=0;i<4;i++){
        const fill=['#ab546a','#7e405d','#42365c','#222349'][i];
        let x=-64;
        while(x<W) {
          const w=13+rand()*41+i*8;
          const y=287+rand()*192+i*36+Math.cos(x/130)*38;
          box(x,y,w,695-y,fill);
          box(x+w-3,y,3,695-y,'#f98b6cb8');
          if(rand()<.52)box(x+w*.2,y-13,w*.51,14,fill);
          if(rand()<.34)box(x+w*.3,y-34,1,36,fill);
          for(let a=5;a<w-6;a+=5+i)for(let b=y+8;b<680;b+=7) {
            if(rand()<.32)box(x+a,b,2+i,3,['#ffda83','#ffb281','#cdc5ee','#f56952'][Math.floor(rand()*4)]);
          }
          x+=w+rand()*11;
        }
      }
      function spire(x,y,z) {
        place(x,y,z,0,()=>{
          box(-1,-78,2,80,'#251b46');
          oval(0,-78,2.4,2.4,'#ff6a48');
          for(let j=0;j<5;j++) {
            const a=6+j*10;
            box(-a,j*26,2*a,686-j*26,'#302857');
            box(-a,j*26,a*.51,686-j*26,'#514072');
            box(a-4,j*26,4,686-j*26,'#f58566');
          }
          for(let a=-41;a<=41;a+=5) {
            for(let b=10+Math.floor(Math.abs(a)/10)*26;b<590;b+=8) {
              box(a,b,2,6,b<132?'#ffe79b':rand()>.52?'#ff965f':'#594374');
            }
          }
        });
      }
      c.save();c.beginPath();c.rect(0,0,W,655);c.clip();
      spire(W*.28,179,Math.min(1.23,W/511));
      if(W>720)spire(W*.92,304,1.06);
      c.restore();
      box(0,655,W,245,gradient(655,900,['#593a71','#372a60','#201e44']));
      for(let i=0;i<W*5;i++) {
        const x=rand()*W, y=rand()*241;
        const light=Math.abs(x-sunX)<(17+y*.26)*rand();
        oval(x,655+y,rand()*y*.09+1,rand()*1.9,light?'#ffa563c9':rand()<.5?'#2d235199':'#ee8b873b');
      }
      // Distant suspension bridge.
      for(let x=-40;x<W+400;x+=311) {
        path('M'+x+' 491 q155 212 311 0','#251d43',4);
        for(let n=0;n<311;n+=11) {
          const v=n/311, y=491+424*v*(1-v);
          box(x+n,y,1.5,611-y,'#211b3e');
        }
        box(x-6,476,12,193,'#241c40');
        oval(x,476,3,3,'#ffe8c2');
      }
      box(0,608,W,10,'#1a1737');
      for(let x=0;x<W;x+=10)oval(x,607,1.8,1.8,'#fff1ad');
      box(0,775,W,16,'#0c1030');
      box(0,774,W,2,'#ff9b77');
      for(let x=70;x<W+80;x+=210){
        box(x-12,791,24,110,'#0d102e');
        box(x-25,790,50,11,'#0d102e');
      }
      for(let i=0;i<150;i++) {
        const x=rand()*W;
        oval(x,903+11*Math.cos(x/52),rand()*52,rand()*46,'#0c102a');
      }
    }
    function commute(t) {
      for(let i=0;i<18;i++){
        const x=((i*77+t*39)%(W+120))-30,y=128+Math.sin(i*42)*41+i*4;
        const a=Math.sin(i+t*6)*7;
        path('M'+x+' '+y+' q-4 -6 -12 '+a+' M'+x+' '+y+' q5 -7 11 '+a,'#301e45',1.8);
      }
      for(let i=0;i<58;i++) {
        const y=660+(i*17.4)%112, phase=i*27.4+t*2.6;
        const x=W*.65+Math.sin(i*19.1)*(y-626)*.42+5*Math.sin(phase);
        oval(x,y,1+(1+Math.cos(phase))*6,.75,'#ffdf99aa');
      }
      const front=(t*152+70)%(W+950)-35;
      for(let i=0;i<6;i++)place(front-i*164,767,1,0,()=>{
        box(-160,-49,158,54,'#ec9c85');box(-159,-42,157,26,'#201e43');
        box(-160,-8,158,13,'#471e44');box(-159,-16,158,6,'#e3484c');
        for(let j=0;j<10;j++)box(-155+j*15,-39,11,19,j%3?'#ffc16d':'#ffe7ad');
        for(const x of [-140,-37])oval(x,4,8,8,'#10102a');
      });
      place(front,747,1,0,()=>{
        path('M-12 -29 Q7 -26 9 23 L-12 23Z','#ffa787');
        path('M-10 -19 Q1 -19 3 -2 H-10Z','#261f41');
        oval(5,9,5,2.2,'#fffbea');
        path('M8 6 L109 -1 L103 21 L8 12Z','#ffda9042');
      });
      glow(front,747,35,['#fffdcd','#ffb24a33','#ffb24a00']);
      for(let x=23;x<W;x+=186){
        box(x,667,4,132,'#0a0a23');box(x,667,17,3,'#101433');
        glow(x+17,669,31,['#fffcd3','#ff971536','#ff451500']);
        oval(x+17,669,6,3,'#ffeba9');
      }
    }
    function prepare(scene) {
      if(flats[scene])return;
      const flat=make();
      c=flat.getContext('2d',{alpha:false});
      c.setTransform(factor,0,0,factor,0,0);
      if(scene===0)ocean();else city();
      flats[scene]=flat;
    }
    function draw(scene,t,target) {
      prepare(scene);
      const flat=flats[scene];
      c=target.getContext('2d');
      c.save();
      c.setTransform(1,0,0,1,0,0);
      c.drawImage(flat,0,0);
      c.scale(factor,factor);
      if(scene===0)swim(t);else commute(t);
      c.restore();
    }
    return {draw,prepare};
  }

  function painter(canvas,w,h,dpr) {
    const g=canvas.getContext('2d');
    if (!g) return;
    const {body,loop,tab,tooth,star}=hardware();
    const scale=Math.min(1,Math.max(.39,Math.min(w,h)*.00144));
    const pitch=15*scale, viewWidth=w, viewHeight=h;
    let cx=w*.5, sideways=false;
    function transform(a,b,c,d,x,y) {
      if(sideways)g.setTransform(b,-a,d,-c,y,canvas.height-x);
      else g.setTransform(a,b,c,d,x,y);
    }
    const fit=Math.max(w/night.naturalWidth,h/night.naturalHeight);
    const iw=night.naturalWidth*fit, ih=night.naturalHeight*fit;
    const left=(w-iw)*(w/h>=.8?1:.88), top=(h-ih)*.45;
    const render=landscape(w,h,dpr);
    const print=document.createElement('canvas');
    print.width=canvas.width;print.height=canvas.height;
    const ink=print.getContext('2d',{alpha:false});
    ink.drawImage(night,left*dpr,top*dpr,iw*dpr,ih*dpr);
    let fabric=print;
    // The star field and peak use the same cover crop as the final CSS scene.
    function panel(side, y, wake, drift, release) {
      const s=Math.max(0,(wake-y)/h);
      const flare=s*(.13+.48*Math.sqrt(s));
      const offset=drift * Math.exp(-Math.abs(wake-y)/h*4);
      return cx+offset+side*(w*(flare*(1+side*.07*Math.sin(s*5))+release));
    }
    // A single shaded cross-section for both sides. The backing, satin cord,
    // fine stitches and contact shadow are sampled in the same draw call.
    const welt=document.createElement('canvas');
    welt.width=360;welt.height=120;
    const tape=welt.getContext('2d');
    tape.scale(2,2);tape.translate(54,0);
    const band=(x,w,c)=>{tape.fillStyle=c;tape.fillRect(x,0,w,60);};
    const fade=(x,w,colors)=>band(x,w,ramp(tape,x,0,w,0,colors));
    fade(-54,56,['#06052200','#03051c09','#05081b32','#00010ac4']);
    fade(0,126,['#051128da','#09162dc7','#07122484','#09162b48','#10193315','#07163000']);
    fade(36,33,['#10122245','#bfdfff34','#ddecff00']);
    fade(-2,40,['#040815','#101424','#0c1a2c','#2c405b','#121e35','#273c54','#081321']);
    band(-1,1.8,'#a9bcda');band(16,1,'#acc6e4b0');band(34,1.3,'#68809e');
    for(let i=0;i<60;i+=10){
      tape.fillStyle='#e0f4ff19';
      for(let j=i;j<i+10;j+=2.5)tape.fillRect(19,j,15,1);
      for(const x of [23,29]){
        tape.fillStyle='#020417cf';tape.fillRect(x-1,i,2,7);
        tape.fillStyle='#b0bfcc';tape.fillRect(x,i,1.5,5);
      }
    }
    function drawSide(side,head,drift,release) {
      const step=Math.max(Math.ceil(h*dpr/68),10)/dpr;
      const points=[];
      let arc=0,px,py;
      for(let y=h;y>=-step;y-=step) {
        const x=panel(side,y,head,drift,release);
        const len=px==null?0:Math.hypot(x-px,y-py);
        arc+=len;
        points.push({x,y,arc,len});
        px=x;py=y;
      }
      // Crop the two halves in source space. This avoids a full-screen,
      // antialiased clip per scanline. The seam conceals their 1px overlap.
      const half=(sideways?fabric.height:fabric.width)/2;
      for(let i=1;i<points.length;i++){
        const a=points[i-1], b=points[i];
        if((side<0&&Math.max(a.x,b.x)<-2)||(side>0&&Math.min(a.x,b.x)>w+2))continue;
        const delta=side*(b.x-cx);
        const span=cx-Math.min(.48*cx,delta*.33,delta-2);
        const shear=Math.abs(a.x-b.x)<.7?0:(a.x-b.x)/step;
        const thick=step+.55/dpr;
        if(sideways) {
          g.setTransform(dpr,-shear*dpr,0,dpr,b.y*dpr,canvas.height-b.x*dpr);
          g.drawImage(fabric,b.y/h*fabric.width,side<0?half:0,thick/h*fabric.width,half,
            0,side<0?-1:-span,thick,span+1);
        } else {
          g.setTransform(dpr,0,shear*dpr,dpr,b.x*dpr,b.y*dpr);
          g.drawImage(fabric,side<0?0:half,b.y/h*fabric.height,half,thick/h*fabric.height,
            side<0?-span:-1,0,span+1,thick);
        }
      }
      // Follow the bend at constant apparent thickness. Stitches are anchored
      // at the bottom stop, independent of the frame rate and the slider speed.
      for(let i=1;i<points.length;i++) {
        const a=points[i-1], b=points[i], stretch=b.len/step;
        if((side<0?-b.x:b.x-w)>140*stretch*scale)continue;
        transform(side*scale*stretch*dpr,0,(a.x-b.x)/step*dpr,dpr,b.x*dpr,b.y*dpr);
        const texel=2/scale;
        const start=40-((h-b.y)*texel)%20;
        g.drawImage(welt,0,start,360,Math.min(step*texel,78),-54,0,180,step+.2/dpr);
      }
      let next=side<0?0:pitch/2;
      for(let i=1;i<points.length;i++) {
        const a=points[i-1],b=points[i];
        const dx=(b.x-a.x)/b.len,dy=(b.y-a.y)/b.len;
        for(;next<b.arc;next+=pitch) {
          const d=next-a.arc;
          const x=a.x+d*dx,y=a.y+d*dy;
          if(x<-24||x>w+24)continue;
          transform(-side*(-dy)*dpr*scale,-side*dx*dpr*scale,
            -dx*dpr*scale,-dy*dpr*scale,x*dpr,y*dpr);
          g.drawImage(tooth,-31,-12,40,22);
        }
      }
    }
    // The three releases open on the reef, the city and the existing summit.
    // During a shot only the fish, whale, train and other moving details are redrawn.
    let previous=-1;
    const copy=document.createElement('canvas');
    function freeze(scene) {
      copy.width=canvas.width;
      copy.height=canvas.height;
      render.draw(scene,7,copy);
      return copy;
    }
    return function paint(seconds) {
      const shot=seconds<7?0:seconds<14?1:2;
      const local=seconds-shot*7;
      const t=limit(local/2.15);
      if(shot!==previous){
        sideways=shot===1;
        w=sideways?viewHeight:viewWidth;h=sideways?viewWidth:viewHeight;cx=w*.5;
        if(shot===0)fabric=print;
        if(shot===1)fabric=freeze(0);
        if(shot===2)fabric=freeze(1);
        previous=shot;
      }
      if(shot===0 && local>4.25)render.prepare(1);
      if(shot<2) {
        if(local>.26)render.draw(shot,local,canvas);
        else render.prepare(shot);
      }else g.clearRect(0,0,canvas.width,canvas.height);
      if(t>=1){
        if(shot===2){
          // Daylight retreats across the ridge. Flecks of spindrift disappear
          // before the last sample, leaving the exact night print at the wrap.
          const dusk=limit((seconds-16.15)/7.85);
          g.save();
          g.globalAlpha=smooth(dusk);
          g.drawImage(print,0,0);
          g.scale(dpr,dpr);
          const strength=Math.sin(Math.PI*dusk);
          g.globalAlpha=strength;
          const sun=g.createRadialGradient(w*(.76-.22*dusk),h*.45,0,w*.67,h*.5,h*.6);
          sun.addColorStop(0,'#ffb8733b');sun.addColorStop(1,'#e55f9200');
          g.fillStyle=sun;g.fillRect(0,0,w,h);
          for(let i=0;i<65;i++){
            const z=.5+.5*Math.sin(i*7.38);
            const x=w*((i*.618+dusk*(.2+.14*z))%1);
            const y=h*(.19+.35*Math.sin(i*2.12)+dusk*(.12+z*.11)) + 6*Math.sin(i+11*dusk);
            const r=.45+z*1.35;
            g.globalAlpha=strength*(.2+.48*z);
            g.fillStyle='#fff7ea';g.beginPath();g.arc(x,y,r,0,tau);g.fill();
          }
          g.restore();
        }
        return;
      }
      // Bring in the teeth before the slider reaches the top stop.
      const opacity=smooth(local/.26);
      g.save();
      transform(1,0,0,1,0,0);
      if(opacity<1){g.setTransform(1,0,0,1,0,0);g.drawImage(fabric,0,0);}
      g.globalAlpha=opacity;
      const travel=smooth(t/.985);
      const head=(-.10+1.35*travel)*h;
      const drift=scale*14*Math.sin(10*t)*Math.sin(t*Math.PI);
      const release=.6*smooth((t-.704)/.30);
      drawSide(-1,head,drift,release);
      drawSide(1,head,drift,release);
      g.save();
      transform(1,0,0,1,0,0);
      g.translate((cx+drift)*dpr,head*dpr);
      g.rotate(.042*Math.sin(11*t));
      g.scale(scale*dpr,scale*dpr);
      g.drawImage(body,-76,-42,152,160);
      g.save();
      g.translate(0,9);
      g.rotate(.19*Math.sin(t*18+.7)*Math.exp(-t*.88)-.054);
      g.scale(1,.94+Math.sin(t*16)*.056);
      g.drawImage(tab,-65,-13,130,205);
      // A travelling glint crosses the bevel once as the tab swings.
      const glint=Math.sin(Math.PI*limit((t-.23)/.43))**4;
      if(glint>.001){
        g.globalAlpha=glint;
        g.translate(-25,16+73*(t-.23));
        g.rotate(t*.8-.37);
        g.drawImage(star,-62,-62,124,124);
      }
      g.restore();
      g.drawImage(loop,-33,-42,66,96);
      g.restore();
      g.restore();
    };
  }
  function attach() {
    const host=document.getElementById('ck-still');
    const scene=host?.querySelector('#ck-still-scene');
    const field=host?.querySelector('#ck-still-input');
    if(!scene || !field || scene.hasAttribute('data-zip-ready'))return;
    scene.setAttribute('data-zip-ready','');
    const root=document.documentElement;
    const active=()=>root.classList.contains('ck-still-active');
    // The host can supply this bit for a custom editor. Never inspect field text.
    const busy=()=>host.hasAttribute('data-still-filled') ||
      (field.hasAttribute('placeholder') && !field.matches(':placeholder-shown'));
    let frame=0, layer=null, paint=null, width=0, height=0, time=0;
    let before=null, hidden=false, broken=false, lastAlpha=1;
    const cycle=24000;
    function suspend(){
      cancelAnimationFrame(frame);frame=0;before=null;
    }
    function dispose(){
      suspend();
      if(layer){layer.remove();layer.width=layer.height=0;}
      layer=paint=null;
      scene.style.removeProperty('--zip-clock');lastAlpha=1;
    }
    function tick(now) {
      frame=0;
      if(!paint)return;
      if(before!==null)time=(time+Math.max(0,now-before))%cycle;
      before=now;
      try{
        paint(time/1000);
        // Keep the clock clear of the metal slider while it crosses the upper sky.
        const local=time<14000?time%7000:time-14000;
        const alpha=1-smooth((local-120)/380)*smooth((1790-local)/450);
        if(alpha!==lastAlpha){scene.style.setProperty('--zip-clock',alpha.toFixed(2));lastAlpha=alpha;}
      }catch{broken=true;dispose();return;}
      frame=requestAnimationFrame(tick);
    }
    function sync(){
      const filled=busy();
      scene.toggleAttribute('data-zip-editing',filled);
      if(!active()){time=0;broken=false;dispose();return;}
      if(hidden||document.hidden||motion.matches||broken){dispose();return;}
      if(!night.complete||!night.naturalWidth)return;
      const w=host.clientWidth,h=host.clientHeight;
      if(w<160||h<150){dispose();return;}
      if(!layer||width!==w||height!==h){
        dispose();width=w;height=h;
        const dpr=Math.min(devicePixelRatio||1,1.5,Math.sqrt(1024000/(w*h)),1920/Math.max(w,h));
        layer=document.createElement('canvas');
        layer.setAttribute('aria-hidden','true');
        layer.className='ck-zip-layer';
        layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
        layer.width=Math.ceil(w*dpr);layer.height=Math.ceil(h*dpr);
        try{
          paint=painter(layer,w,h,dpr);
          paint(time/1000);
          scene.prepend(layer);
        }catch{broken=true;dispose();return;}
      }
      if(filled)suspend();
      else if(!frame)frame=requestAnimationFrame(tick);
    }
    function updateMotion(){
      if(!motion.matches&&!night.src){
        night.decoding='async';
        night.fetchPriority='low';
        night.src=source;
      }
      sync();
    }
    night.addEventListener('load',sync);
    if(motion.addEventListener)motion.addEventListener('change',updateMotion);
    else motion.addListener(updateMotion);
    const observer=new MutationObserver(sync);
    observer.observe(root,{attributes:true,attributeFilter:['class']});
    observer.observe(host,{attributes:true,attributeFilter:['data-still-filled']});
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('pagehide',()=>{hidden=true;sync();});
    window.addEventListener('pageshow',()=>{hidden=false;sync();});
    if('ResizeObserver' in window)new ResizeObserver(sync).observe(host);
    else window.addEventListener('resize',sync,{passive:true});
    field.addEventListener('input',sync);
    field.addEventListener('change',sync);
    updateMotion();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',attach,{once:true});
  else attach();
})();
