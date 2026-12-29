import type { StoredPattern } from './patternStore.ts';

export const seedPatterns: readonly StoredPattern[] = [
  {
    id: 'seed-909-bass',
    name: '909 bass',
    editedAt: Date.UTC(2026, 11, 4),
    code: `setcpm(120 / 4)

$: s("bd [~ bd] sd [bd ~]").bank('RolandTR909')
$: s("hh*8").gain(0.4)
$: note("<c2 eb2 g2 bb1>*2").s('sawtooth').lpf(sine.range(400, 2000).slow(4))
`,
  },
  {
    id: 'seed-broken-beat',
    name: 'broken beat',
    editedAt: Date.UTC(2026, 11, 3),
    code: `setcpm(132 / 4)

$: s("bd ~ ~ bd ~ ~ bd ~, ~ sd ~ [~ sd]").bank('RolandTR808')
$: s("hh*16").gain(perlin.range(0.2, 0.5)).pan(sine)
`,
  },
  {
    id: 'seed-pad-chords',
    name: 'pad chords',
    editedAt: Date.UTC(2026, 11, 2),
    code: `setcpm(90 / 4)

$: chord("<Cm9 Fm9 Bb7 Ebmaj7>").voicing().s('triangle')
  .attack(0.4).release(1.5).room(0.6).gain(0.5)
`,
  },
  {
    id: 'seed-acid-line',
    name: 'acid line',
    editedAt: Date.UTC(2026, 11, 1),
    code: `setcpm(126 / 4)

$: note("c2 c3 [c2 eb2] c2 g1 c2 [bb1 c2] c3").s('sawtooth')
  .lpf(saw.range(300, 3000).slow(8)).lpq(12).decay(0.15).sustain(0)
`,
  },
];
