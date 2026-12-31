import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCirclePhoto,circlePhotoUrl,cropArea} from '../js/career-photo-circle.mjs';

const source='https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good,c_limit,w_1600/v1/foto_do_yago.webp',ready='https://res.cloudinary.com/demo/image/upload/v2/circulo.webp';
test('the saved address keeps the ready picture, the framing and the original photo',()=>{
 const url=circlePhotoUrl(ready,source,{x:.41237,y:.2,zoom:2.5});
 assert(url.startsWith(ready+'#circulo='));
 assert(!url.includes(','),'the Mercado splits grouped photos on commas');
 assert.deepEqual(parseCirclePhoto(url),{url:ready,source,frame:{x:.4124,y:.2,zoom:2.5}});
 assert.equal(parseCirclePhoto(source),null);assert.equal(parseCirclePhoto(''),null);
});
test('a very long original is dropped so that the public search still accepts the address',()=>{
 const url=circlePhotoUrl(ready,'https://example.com/'+'a'.repeat(600)+'.png',{x:.5,y:.5,zoom:1});
 assert(url.length<500);assert.equal(parseCirclePhoto(url).source,ready);
});
test('the crop never leaves the photo',()=>{
 assert.deepEqual(cropArea(1000,2000,{x:0,y:1,zoom:2}),{side:500,left:0,top:1500,x:.25,y:.875});
 assert.equal(cropArea(1000,2000,{x:.5,y:.5,zoom:.2}).side,1000);
});
