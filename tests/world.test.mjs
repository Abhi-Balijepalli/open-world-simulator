import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn,move,grid,land,blocks,shore} from '../src/world.ts'
test('Needle anchors the grid and buildings stay inland',()=>{
  assert.deepEqual(grid(47.6205,-122.3493),{x:0,z:0})
  assert.ok(blocks().length>3000)
  for(const b of blocks())assert.ok(land(b.x-b.w/2,b.z+b.d/2))
})
test('high flight saturates at 18 km, dive stops on ground',()=>{
  const p=spawn()
  move(p,0,0,1,true,90)
  assert.equal(p.y,18000)
  move(p,0,0,-1,true,90)
  assert.equal(p.y,14)
})
test('submersion slows propulsion and a seawall stops a submerged suit',()=>{
  const p={...spawn(),x:shore(0)-10,y:-2,z:0}
  move(p,0,-1,0,true,1)
  assert.equal(p.x,shore(0)-10)
  assert.equal(p.speed,40)
  move(p,0,0,1,true,1)
  move(p,0,-1,0,true,1)
  assert.ok(land(p.x,p.z))
})
