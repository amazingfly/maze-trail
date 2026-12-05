// Validate every published Mermaid Lagoon page against the same layout, collision,
// and route code used by the browser. Run from the repository root with Node.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BookReef } from '../site/3d/lagoon/book-reef.mjs'
import { spawn, swim } from '../site/3d/lagoon/swim.mjs'
import { LagoonTreasure } from '../site/3d/lagoon/treasure.mjs'
import { greetingApproach, greetingPosition, approachTime } from '../site/3d/lagoon/merfolk/greetings.mjs'
import { makeMerfolkRoutes, merfolkRoutePose } from '../site/3d/lagoon/merfolk/swimmers.mjs'
import { createQueenRoute, queenEntrance } from '../site/3d/lagoon/queen-route.mjs'

const pages=JSON.parse(readFileSync(new URL('../site/books/mermaid-lagoon/catalog.json',import.meta.url)))
assert.equal(pages.length,100)
for(const entry of pages) {
  const record=JSON.parse(readFileSync(new URL('../site/data/'+entry.id+'.json',import.meta.url)))
  const book=new BookReef(record)
  const swimmer=spawn(book)
  const quest=new LagoonTreasure(()=>{},book)
  const entrance=queenEntrance(book)
  assert.ok(Math.hypot(entrance.x-swimmer.x,entrance.z-swimmer.z)>.65,entry.page)
  assert.ok(book.visible(swimmer,entrance),entry.page)
  const queen=createQueenRoute(book)
  assert.equal(queen(swimmer,10,.05).following,false,entry.page)
  const target=book.chests[0]
  let companion
  for(let frame=1;frame<=1800;frame++) {
    companion=queen(target,10+frame*.05,.05)
    assert.equal(book.swimmerContact(companion.x,companion.z),null,entry.page)
    if(book.visible(companion,target) && Math.hypot(companion.x-target.x,companion.z-target.z)<1.48) break
  }
  assert.equal(companion.following,true,entry.page)
  assert.ok(book.visible(companion,target),entry.page)
  assert.ok(Math.hypot(companion.x-target.x,companion.z-target.z)<1.48,entry.page)
  for (let frame=0;frame<120;frame++) swim(swimmer,{},1/60,quest.water,book)
  assert.equal(swimmer.y,book.entry.y,entry.page)
  const items=[...book.chests,...book.gems,book.portal]
  for(const item of items) {
    assert.equal(book.contact(item.x,item.z),null,entry.page)
    const route=book.path(swimmer,item)
    assert.ok(route.length>0,entry.page)
    assert.ok(route.every((p,i)=>book.visible(route[i-1]??swimmer,p)),entry.page)
  }
  for(const actor of makeMerfolkRoutes(book)) for(let i=0;i<150;i++) {
    const point=merfolkRoutePose(actor,i*.7)
    assert.equal(book.contact(point.x,point.z),null,entry.page+' '+actor.parts.name)
  }
  const [,exit,outward]=book.layout.data.openings[1]
  const outside=[exit[0]+outward[0]*.32,exit[1]+outward[1]*.32]
  assert.ok(book.swimmerContact(...outside),entry.page)
  assert.equal(book.swimmerContact(...outside,true),null,entry.page)
  assert.equal(quest.update(book.portal,.015),false)
  quest.opened.add(1)
  assert.equal(quest.update(book.portal,.015),true)
}
const viewer={x:0,y:1.55,z:0,yaw:0,pitch:0}
const from={x:1.1,y:1.55,z:1.4}
const target=greetingApproach(from,viewer,()=>true)
assert.ok(Math.abs(target.x)<Math.abs(from.x))
assert.deepEqual(greetingApproach(from,viewer,()=>false),from)
assert.equal(greetingPosition(from,target,approachTime,4).x,target.x)
assert.equal(greetingPosition(from,target,4,4).x,from.x)
console.log('All 100 reef records, reachable treasure, portal keys, neutral buoyancy, swimmer paths, greeting approach, and Little Queen routes verified.')
