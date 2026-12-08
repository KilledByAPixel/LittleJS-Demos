// The plate's layout: the part the gears stand on is cut into regions that tile it exactly, each with its own finish
// and tone, with a dial ring or two and engraved markings, all settled by the seed.
import {loadBlock, check, done} from './block.mjs';

const {plateLayout, PLATE_W, PLATE_H, PLATE_FINISHES} = loadBlock('SIM');

const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
const finishesSeen = new Set;
for (let seed = 1; seed <= 200; ++seed)
{
    const layout = plateLayout(seed), {regions, rings, marks} = layout;
    if (JSON.stringify(layout) !== JSON.stringify(plateLayout(seed))) fail('the same seed lays out the same plate', seed);
    if (regions.length < 4 || regions.length > 7) fail('4 to 7 regions', seed);
    let area = 0;
    for (const r of regions)
    {
        area += (r.x1 - r.x0)*(r.y1 - r.y0);
        if (r.x0 < -PLATE_W/2 - 1e-9 || r.x1 > PLATE_W/2 + 1e-9 || r.y0 < -PLATE_H/2 - 1e-9 || r.y1 > PLATE_H/2 + 1e-9)
            fail('regions stay on the plate', seed);
        if (Math.min(r.x1 - r.x0, r.y1 - r.y0) < 3 - 1e-9) fail('no region thinner than 3', seed);
        if (!PLATE_FINISHES.includes(r.finish)) fail('a known finish', seed);
        if (!(r.tone >= 0 && r.tone < 4 && r.tone % 1 === 0)) fail('a tone index 0..3', seed);
        finishesSeen.add(r.finish);
    }
    if (Math.abs(area - PLATE_W*PLATE_H) > 1e-6) fail('regions cover the plate exactly', seed);
    for (let i = 0; i < regions.length; ++i)
    for (let j = 0; j < i; ++j)
    {
        const a = regions[i], b = regions[j];
        const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (ox > 1e-9 && oy > 1e-9) fail('regions never overlap', seed);
        // neighbours sharing an edge differ in finish, or the seam between them would vanish
        const touch = (Math.abs(ox) < 1e-9 && oy > 1e-9) || (Math.abs(oy) < 1e-9 && ox > 1e-9);
        if (touch && a.finish === b.finish && a.tone === b.tone) fail('neighbours look different', seed);
    }
    if (rings.length < 1 || rings.length > 3) fail('one to three dial rings', seed);
    for (const ring of rings)
        if (Math.abs(ring.x) + ring.r > PLATE_W/2 || Math.abs(ring.y) + ring.r > PLATE_H/2 || ring.r < 1) fail('rings on the plate', seed);
    if (marks.length < 3) fail('at least three markings', seed);
    for (const m of marks)
        if (typeof m.text !== 'string' || !m.text.length || Math.abs(m.x) > PLATE_W/2 - .5 || Math.abs(m.y) > PLATE_H/2 - .3 || !(m.size > .1))
            fail('markings are text on the plate', seed);
    if (!marks.some(m => m.text.includes('LITTLEJS'))) fail('the engine is named somewhere on the plate', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(finishesSeen.size === PLATE_FINISHES.length, `every finish comes up (${[...finishesSeen].join(' ')})`);

done('plate');
