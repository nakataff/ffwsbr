const test=require('node:test'),assert=require('node:assert/strict'),L=require('../js/studio-layers.js');
const state=()=>({w:100,h:100,layers:[L.layer('a',{width:100,height:100},'Base',100,100,true),L.layer('b',{width:100,height:50},'PIP',100,100)],selected:'b'});
test('duplicate and history preserve independent layer settings',()=>{const s=state(),old=L.clone(s),l=L.duplicate(s,'b','c');l.x=10;l.edge=true;assert.equal(s.layers.length,3);assert.equal(s.layers[1].edge,false);assert.equal(old.layers.length,2);assert.equal(s.selected,'c')});
test('order, visibility and rotated hit selection',()=>{const s=state();assert.equal(L.pick(s,50,50).id,'b');L.reorder(s,'b',-1);assert.equal(L.pick(s,50,50).id,'a');s.layers[1].visible=false;s.layers[0].angle=90;assert.equal(L.pick(s,50,65).id,'b');assert.equal(L.pick(s,65,50),null)});
test('resize retains aspect and validates document limits',()=>{const s=state(),l=s.layers[1];L.resize(l,200,0,true,'w');assert.equal(l.h,100);L.center(l,s);assert.equal(l.x,50);assert.throws(()=>L.dimensions(8192,8192));assert.deepEqual(L.dimensions(1080,1920),{w:1080,h:1920})});
test('export does not draw selection outline and skips hidden layers',()=>{const s=state();s.layers[0].visible=false;let strokes=0,draws=0;const make=(w,h)=>({width:w,height:h,getContext:()=>({drawImage(){draws++},save(){},restore(){},translate(){},rotate(){},scale(){},setLineDash(){},strokeRect(){strokes++},fillRect(){}})}),edges={render:c=>c};L.render(s,make,edges,false,false);assert.equal(strokes,0);assert.equal(draws,2);L.render(s,make,edges,false,true);assert.equal(strokes,1)});

test('preview uses cached layer raster while position changes',()=>{const s=state();s.layers[0].visible=false;let calls=0;const make=(w,h)=>({width:w,height:h,getContext:()=>({drawImage(){},save(){},restore(){},translate(){},rotate(){},scale(){}})}),edges={render:c=>{calls++;return c}};L.render(s,make,edges,true,false);s.layers[1].x+=10;L.render(s,make,edges,true,false);assert.equal(calls,1);s.layers[1].edge=true;L.render(s,make,edges,true,false);assert.equal(calls,2)});

test('empty canvas has a fixed transparent resolution and no image dependency',()=>{
  const s=L.documentState(1080,1350);
  assert.deepEqual(s,{w:1080,h:1350,background:false,color:'#ffffff',layers:[],selected:null});
  let draws=0, fills=0;
  const make=(w,h)=>({width:w,height:h,getContext:()=>({drawImage(){draws++},fillRect(){fills++}})});
  assert.equal(L.render(s,make,{},false,false).width,1080);
  assert.equal(draws,0);assert.equal(fills,0);
  s.background=true;
  assert.equal(L.render(s,make,{},false,false).height,1350);assert.equal(fills,1);
});
test('canvas-only resize preserves layer sizes, adjusts positions about center and does not mutate original',()=>{
  const s=state(),before=L.clone(s),next=L.resizeDocument(s,200,100);
  assert.equal(next.w,200);assert.equal(next.h,100);
  assert.equal(next.layers[1].w,s.layers[1].w);
  assert.equal(next.layers[1].x,100);assert.equal(next.layers[1].y,50);
  assert.deepEqual(s,before);
});
test('proportional canvas resize scales the composition, preserving aspect ratio, effects and layer ordering',()=>{
  const s=state();s.layers[1].x=25;s.layers[1].edgeWidth=4;
  const next=L.resizeDocument(s,300,200,'scale');
  assert.equal(next.layers[1].w,s.layers[1].w*2);
  assert.equal(next.layers[1].h,s.layers[1].h*2);
  assert.equal(next.layers[1].x,100);
  assert.equal(next.layers[1].edgeWidth,8);
  assert.equal(next.layers[1].id,'b');assert.equal(next.selected,'b');
  assert.throws(()=>L.resizeDocument(s,'',100));
  assert.throws(()=>L.resizeDocument(s,'NaN',100));
  assert.throws(()=>L.resizeDocument(s,1.3,100));
});
test('alignment accounts for rotated dimensions and moving to front/back preserves selection',()=>{
  const s=state(),l=s.layers[1];l.w=40;l.h=20;l.angle=90;
  L.align(l,s,'right');assert.ok(Math.abs(l.x-90)<1e-6);
  L.align(l,s,'top');assert.ok(Math.abs(l.y-20)<1e-6);
  L.align(l,s,'hcenter');assert.equal(l.x,50);
  L.moveToEdge(s,'b',false);assert.equal(s.layers[0].id,'b');
  L.moveToEdge(s,'b',true);assert.equal(s.layers[1].id,'b');assert.equal(s.selected,'b');
});
test('drop above and below with reversed display order',()=>{
 const s=state();L.duplicate(s,'b','c');L.moveLayer(s,'a','c',true);
 assert.deepEqual(s.layers.map(l=>l.id),['b','c','a']);
 L.moveLayer(s,'a','b',false);assert.deepEqual(s.layers.map(l=>l.id),['a','b','c']);
});

test('clicks cycle through three overlapping visible layers; dragging retains current selection',()=>{
  const s=state();const c=L.duplicate(s,'b','c');c.x=50;c.y=50;
  const hits=L.hitLayers(s,50,50);
  assert.deepEqual(hits.map(l=>l.id),['c','b','a']);
  assert.equal(L.selectHit(hits,'x').id,'c');
  assert.equal(L.selectHit(hits,'c',true).id,'b');
  assert.equal(L.selectHit(hits,'b').id,'b');
  assert.equal(L.selectHit(hits,'b',true).id,'a');
  assert.equal(L.selectHit(hits,'a',true).id,'c');
  c.visible=false;s.layers[0].opacity=0;
  assert.deepEqual(L.hitLayers(s,50,50).map(l=>l.id),['b']);
  assert.equal(L.selectHit([],null),null);
});
test('transparent pixels do not block selection; hit tests account for mirror and rotation',()=>{
  const s=state();const img={width:100,height:50};
  const l=L.layer('alpha',img,'Alpha',100,100,true);s.layers.push(l);
  // A synthetic alpha raster with an opaque right half simulates a cut-out.
  const make=(w,h)=>({width:w,height:h,getContext:()=>({
    drawImage(){},getImageData(){const data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=Math.ceil(w/2);x<w;x++)data[(y*w+x)*4+3]=255;return {data}}
  })});
  assert.equal(L.pixelHit(l,25,50,make),false);
  assert.equal(L.pixelHit(l,75,50,make),true);
  l.flipX=true;
  assert.equal(L.pixelHit(l,25,50,make),true);
  assert.equal(L.pixelHit(l,75,50,make),false);
  l.flipX=false;l.angle=90;
  assert.equal(L.pixelHit(l,50,25,make),false);
  assert.equal(L.pixelHit(l,50,75,make),true);
});
test('rotation is relative to start angle and can snap to 15 degrees',()=>{
  assert.equal(L.dragAngle(10,0,Math.PI/6),40);
  assert.equal(L.dragAngle(10,0,Math.PI/6,true),45);
  assert.equal(L.dragAngle(170,0,Math.PI/6),-160);
  const l={x:100,y:50,angle:90};
  const p=L.layerPoint(l,20,0);
  assert.ok(Math.abs(p.x-100)<1e-6&&Math.abs(p.y-70)<1e-6);
  const q=L.layerLocal(l,p.x,p.y);assert.ok(Math.abs(q.x-20)<1e-6&&Math.abs(q.y)<1e-6);
});
