// The Geneva drive: a pin on a driver disc turns a slotted star a share of a turn each time it comes round, and
// holds it still between. The pin never touches the star's metal, and the star never moves without the pin in it.
import {loadBlock, check, done, meshClosed} from './block.mjs';

const {genevaStarAngle, genevaDims, genevaRadii, generateMachine, machineAngle, machineBreak, machineCoveredAt,
    GENEVA_C, GENEVA_PIN, genevaStarMeshData, genevaDriverMeshData} = loadBlock('SIM');

const wrap = a => a - 2*Math.PI*Math.round(a/(2*Math.PI));
for (const n of [4, 5, 6])
{
    const {R, So, Sb} = genevaDims(n), radii = genevaRadii(n), beta = Math.PI/2 - Math.PI/n;
    // a point in the star's own frame is metal when it lies on the solid part of its radius at that angle
    const metal = (r, a) => { const [, , inner, outer, , outline] = radii(a); return r <= inner + 1e-9 || (r >= outer - 1e-9 && r <= outline); };
    let continuous = true, dwells = true, turns = true, clear = true, inSlot = true, deepest = Infinity, reach = Infinity;
    let last = genevaStarAngle(-Math.PI, n);
    for (let k = 1; k <= 4000; ++k)
    {
        const phi = -Math.PI + 2*Math.PI*k/4000, star = genevaStarAngle(phi, n);
        if (Math.abs(star - last) > .02) continuous = false;
        const moving = Math.abs(star - last) > 1e-12;
        if (moving && Math.abs(phi) > beta + 2*Math.PI/4000) dwells = false;
        last = star;
        // the pin, in the star's frame: the driver sits GENEVA_C along -x from the star's middle
        const px = -GENEVA_C + R*Math.cos(phi), py = R*Math.sin(phi);
        for (let j = 0; j < 16; ++j)
        {
            const x = px + GENEVA_PIN*Math.cos(j*Math.PI/8), y = py + GENEVA_PIN*Math.sin(j*Math.PI/8);
            const r = Math.hypot(x, y), a = Math.atan2(y, x) - star;
            if (metal(r, a)) clear = false;
            deepest = Math.min(deepest, r);
        }
        reach = Math.min(reach, Math.hypot(px, py));
        if (moving && Math.hypot(px, py) > So + GENEVA_PIN) inSlot = false;
    }
    check(continuous, `${n} slots: the star never jumps`);
    check(dwells, `${n} slots: the star is still while the pin is away`);
    check(Math.abs(genevaStarAngle(3*Math.PI, n) - genevaStarAngle(Math.PI, n) + 2*Math.PI/n) < 1e-9, `${n} slots: a turn of the driver turns the star one slot`);
    check(clear, `${n} slots: the pin never touches the star's metal (it comes to ${deepest.toFixed(3)} of the middle)`);
    check(inSlot, `${n} slots: the star only moves with the pin in a slot`);
    check(reach < Sb + GENEVA_PIN + .1 && reach > Sb, `${n} slots: the pin reaches down near the slot's bottom (${reach.toFixed(3)}, bottom ${Sb.toFixed(3)})`);
}

// the meshes are closed solids, whole and as shatter pieces
for (const n of [4, 5, 6])
for (const [name, data] of [['star', genevaStarMeshData(n)], ['star piece', genevaStarMeshData(n, 1, 2.3)],
    ['driver', genevaDriverMeshData(n)], ['driver piece', genevaDriverMeshData(n, .5, 2)]])
{
    const {open, volume} = meshClosed(data);
    check(open === 0 && volume > 0, `${n} slots, ${name}: a closed solid (${open} loose edges)`);
}

// in machines
const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let seen = 0;
for (let seed = 1; seed <= 100; ++seed)
{
    const m = generateMachine(seed), star = m.parts.find(p => p.kind === 'genevaStar');
    if (!star) continue;
    ++seen;
    const driver = m.parts[star.parent];
    if (driver.kind !== 'genevaDriver' || driver.link !== 'axle' || star.link !== 'geneva') fail('a star hangs off its driver, which rides a train axle', seed);
    if (star.layer !== driver.layer + 1) fail('the star is a layer in front of its driver', seed);
    if (Math.abs(Math.hypot(star.x - driver.x, star.y - driver.y) - GENEVA_C) > 1e-9) fail('the star stands GENEVA_C from its driver', seed);
    if (Math.abs(Math.atan2(star.y - driver.y, star.x - driver.x) - star.alpha) > 1e-9 && Math.abs(Math.abs(Math.atan2(star.y - driver.y, star.x - driver.x) - star.alpha) - 2*Math.PI) > 1e-9)
        fail('alpha points from driver to star', seed);
    for (const t of [0, 1.7, 33])
        if (Math.abs(wrap(machineAngle(m, star.id, t) - star.alpha - genevaStarAngle(machineAngle(m, driver.id, t) - star.alpha, star.slots))) > 1e-9)
            fail('the star follows its driver', seed);
    if (machineCoveredAt(m, star.x, star.y, star.layer) || machineCoveredAt(m, driver.x, driver.y, driver.layer + 1)) fail('nothing covers the Geneva drive', seed);
    // nothing else on the star's layer comes into the pin's sweep or the star's circle
    for (const q of m.parts)
        if (q.layer === star.layer && q.id !== star.id &&
            (Math.hypot(q.x - driver.x, q.y - driver.y) < q.outerR + genevaDims(star.slots).R + GENEVA_PIN || Math.hypot(q.x - star.x, q.y - star.y) < q.outerR + star.outerR))
            fail('the star and the pin have their layer to themselves', seed);
    // break the driver and the star comes to rest with it
    machineBreak(m, driver.id, 2);
    if (Math.abs(machineAngle(m, star.id, 40) - machineAngle(m, star.id, 41)) > 1e-6) fail('the star stops with its driver', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(seen >= 40, `a Geneva drive in at least 40 of 100 machines (${seen})`);

// the star's arms run out past where the pin comes in, on both sides of every slot, so the pin is at the metal
// the moment the star starts to turn and is seen to push it
for (const n of [4, 5, 6])
{
    const radii = genevaRadii(n), engage = GENEVA_C*Math.cos(Math.PI/n), side = Math.asin(.16/engage);
    const reach = Math.min(...[1, -1].map(k => radii(Math.PI + k*side)[5]));
    check(reach > engage + .03, `${n} slots: the arms reach past where the pin comes in (${reach.toFixed(3)} against ${engage.toFixed(3)})`);
}

done('geneva');
