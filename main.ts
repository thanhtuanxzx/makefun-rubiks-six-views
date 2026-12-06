import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Cube, moveName } from './vendor/two-phase/cube.mjs'
import { initTables, solve } from './vendor/two-phase/twophase.mjs'

function invert(cube) {
  const inverse = new Cube()
  for (let i = 0; i < cube.cp.length; i++) {
    inverse.cp[cube.cp[i]] = i
    inverse.co[cube.cp[i]] = (3 - cube.co[i]) % 3
  }
  for (let i = 0; i < cube.ep.length; i++) {
    inverse.ep[cube.ep[i]] = i
    inverse.eo[cube.ep[i]] = cube.eo[i]
  }
  return inverse
}

function undo(move) {
  const turn = move % 3
  return move - turn + (2 - turn)
}

const faces = 'URFDLB'
const frames = [
  [[0,1,0],[1,0,0],[0,0,1]],
  [[1,0,0],[0,0,-1],[0,-1,0]],
  [[0,0,1],[1,0,0],[0,-1,0]],
  [[0,-1,0],[1,0,0],[0,0,-1]],
  [[-1,0,0],[0,0,1],[0,-1,0]],
  [[0,0,-1],[-1,0,0],[0,-1,0]]
]
const stickers = frames.flatMap(([normal, right, down]) => Array.from({length:9}, (_, i) => [
  ...normal, ...normal.map((value, j) => value + (i % 3 - 1) * right[j] + (Math.floor(i / 3) - 1) * down[j])
]))
const lookup = new Map(stickers.map((coords, i) => [String(coords), i]))
const rotations = [
  ([x,y,z]) => [x,y,z],
  ([x,y,z]) => [y,-x,z],
  ([x,y,z]) => [x,z,-y],
  ([x,y,z]) => [x,-y,-z],
  ([x,y,z]) => [-y,x,z],
  ([x,y,z]) => [x,-z,y]
].map(rotate => {
  const squares = stickers.map(coords => lookup.get(String([...rotate(coords.slice(0,3)), ...rotate(coords.slice(3))])))
  const map = faces.split('').map((_, face) => Math.floor(squares[face * 9 + 4] / 9))
  return { squares, map }
})

function rotated(text, { squares, map }) {
  const out = []
  for (let i = 0; i < 54; i++) out[squares[i]] = faces[map[faces.indexOf(text[i])]]
  return Cube.fromFacelets(out.join(''))
}

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input'
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output'
const nodesPerView = 10_000_000

initTables()
for (const id of readdirSync(inputDir).sort()) {
  const facelets = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim()
  const cube = Cube.fromFacelets(facelets)
  if (!cube) throw new Error('Invalid facelets for ' + id)

  let best = solve(cube, { maxLength: 22, first: true }).moves
  if (!best) throw new Error('Two-phase search did not solve ' + id)

  for (const rotation of rotations) {
    const view = rotated(facelets, rotation)
    for (const inverted of [false, true]) {
      if (best.length < 2) break
      const search = solve(inverted ? invert(view) : view, {
        maxLength: best.length - 1,
        nodes: nodesPerView
      })
      if (!search.moves) continue
      const moves = inverted ? search.moves.reverse().map(undo) : search.moves
      best = moves.map(move => rotation.map.indexOf(Math.floor(move / 3)) * 3 + move % 3)
    }
  }
  if (!cube.apply(best).isSolved()) throw new Error('Invalid solution for ' + id)
  const output = join(outputDir, id)
  mkdirSync(output, {recursive:true})
  writeFileSync(join(output, 'solution.txt'), best.map(moveName).join(' ') + '\n')
}
