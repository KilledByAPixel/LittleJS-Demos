// The crank and piston: as the disc turns, the rod keeps its length from the pin to the slider, the slider stays on
// its line inside its guide, and nothing else in the machine reaches into the strip the set sweeps.
import {loadBlock, check, done, meshClosed} from './block.mjs';

const {generateMachine, machineAngle, machineBreak, partPosition, inSweep, crankMeshData, segmentDistance,
    CRANK_THROW, ROD_LENGTH, SLIDER_HALF, GUIDE_HALF, AXLE_R, PART_CLEARANCE} = loadBlock('SIM');

const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let sets = 0, sampled = 0;
for (let seed = 1; seed <= 60; ++seed)
{
    const m = generateMachine(seed), disc = m.parts.find(p => p.kind === 'crank');
    if (!disc) continue;
    ++sets;
    const members = m.parts.filter(p => p.setOf === disc.id);
    const rod = members.find(p => p.kind === 'conrod'), slider = members.find(p => p.kind === 'slider'), guide = members.find(p => p.kind === 'guide');
    if (members.length !== 4 || !rod || !slider || !guide) { fail('a set is a disc, a rod, a slider and a guide', seed); continue; }
    if (disc.link !== 'axle' || m.parts[disc.parent].axle !== disc.axle || rod.layer !== disc.layer + 1 || slider.layer !== rod.layer || guide.layer !== rod.layer)
        fail('the disc rides a train axle, the rest stands a layer in front', seed);
    const ux = Math.cos(disc.alpha), uy = Math.sin(disc.alpha);
    for (let k = 0; k < 50; ++k)
    {
        const t = k*.29, theta = machineAngle(m, disc.id, t);
        const pin = {x: disc.x + CRANK_THROW*Math.cos(theta), y: disc.y + CRANK_THROW*Math.sin(theta)};
        const r = partPosition(m, rod, t), s = partPosition(m, slider, t), angle = machineAngle(m, rod.id, t);
        if (Math.hypot(r.x - pin.x, r.y - pin.y) > 1e-9) fail('the rod hangs from the pin', seed);
        if (Math.abs(Math.hypot(s.x - r.x, s.y - r.y) - ROD_LENGTH) > 1e-9) fail('the rod keeps its length', seed);
        if (Math.hypot(r.x + ROD_LENGTH*Math.cos(angle) - s.x, r.y + ROD_LENGTH*Math.sin(angle) - s.y) > 1e-9) fail('the rod points at the slider', seed);
        // on the guide's line, never past its stroke into the end bridges
        const along = (s.x - guide.x)*ux + (s.y - guide.y)*uy, across = -(s.x - guide.x)*uy + (s.y - guide.y)*ux;
        if (Math.abs(across) > 1e-9 || Math.abs(along) + SLIDER_HALF > GUIDE_HALF - .08) fail('the slider stays in its guide', seed);
        for (const point of [pin, s, {x: s.x + SLIDER_HALF*ux, y: s.y + SLIDER_HALF*uy}])
            if (!inSweep(rod.sweep, point.x, point.y)) fail('everything moving stays inside the strip', seed);
        ++sampled;
    }
    // nothing outside the set reaches into the strip on the rod's layer or in front, and nothing built later reaches
    // into it at all, so no later part lies under it; no other axle comes up through it
    for (const q of m.parts)
    {
        if (q.setOf === disc.id) continue;
        const d = segmentDistance(q.x, q.y, ...rod.sweep.slice(0, 4));
        if ((q.layer >= rod.layer || q.id > rod.id) && d < q.outerR + rod.sweep[4]) fail('the strip is kept clear', seed);
    }
    for (const a of m.axles)
        if (a.id !== disc.axle && a.id !== guide.axle && a.topLayer >= rod.layer && segmentDistance(a.x, a.y, ...rod.sweep.slice(0, 4)) < AXLE_R + rod.sweep[4])
            fail('no axle comes up through the strip', seed);
    // it stops with its train
    machineBreak(m, disc.parent, 1);
    if (Math.abs(machineAngle(m, rod.id, 60) - machineAngle(m, rod.id, 61)) > 1e-6) fail('the set stops with its train', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(sets >= 40, `crank sets come up (${sets} of 60), ${sampled} moments looked at`);
for (const [name, data] of [['disc', crankMeshData()], ['disc piece', crankMeshData(1, 2.4, .2)]])
{
    const {open, volume} = meshClosed(data);
    check(open === 0 && volume > 0, `${name}: a closed solid (${open} loose edges)`);
}

done('crank');
