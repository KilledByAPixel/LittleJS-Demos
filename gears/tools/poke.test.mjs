// Everything answers a click: parts, the pegs (axles) left standing once their gears are gone, belt bands, and the
// bare plate. And everything an escapement is made of can be broken.
import {loadBlock, check, done} from './block.mjs';

const {machineCoveredAt, segmentDistance, generateMachine, machinePickAny, machineBreak, machineAngle, axleTop, layerZ, GEAR_THICK} = loadBlock('SIM');

const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let pegs = 0, bands = 0, escapes = 0, snapped = 0;
for (let seed = 1; seed <= 30; ++seed)
{
    const m = generateMachine(seed);
    // the bare plate: a ray straight down where nothing stands
    let bare = null;
    for (let x = -11; x <= 11 && !bare; x += .37)
    for (let y = -6; y <= 6 && !bare; y += .37)
    {
        const hit = machinePickAny(m, x, y, 50, 0, 0, -1);
        if (hit.kind === 'plate') bare = hit;
        else if (!hit.kind) fail('a ray onto the plate always hits something', seed);
    }
    if (!bare || Math.abs(bare.z) > 1e-9) fail('the bare plate is hit at its face', seed);
    if (machinePickAny(m, 0, 0, 50, 0, 0, 1).kind) fail('a ray pointing away hits nothing', seed);
    // a part is still the part
    const p = m.parts.find(q => machinePickAny(m, q.x, q.y, 50, 0, 0, -1).id === q.id && machinePickAny(m, q.x, q.y, 50, 0, 0, -1).kind === 'part');
    if (!p) fail('parts are still picked', seed);

    // break every part on one axle: its peg is left, and can be picked
    const axle = m.axles.find(a => m.parts.filter(q => q.axle === a.id).every(q => !m.parts.some(o => o.layer > q.layer && Math.hypot(o.x - a.x, o.y - a.y) < o.outerR + .2)) &&
        !m.belts.some(b => segmentDistance(a.x, a.y, b.x1, b.y1, b.x2, b.y2) < b.reach + .2));
    if (axle)
    {
        for (const q of m.parts) if (q.axle === axle.id) machineBreak(m, q.id, 1);
        const hit = machinePickAny(m, axle.x, axle.y, 50, 0, 0, -1);
        if (hit.kind !== 'peg' || hit.id !== axle.id) fail('a bare peg is picked', seed);
        if (!(axleTop(axle) > layerZ(axle.topLayer))) fail('a peg stands out from its layer', seed);
        ++pegs;
        axle.popped = true;
        if (machinePickAny(m, axle.x, axle.y, 50, 0, 0, -1).kind === 'peg') fail('a popped peg is gone', seed);
    }

    // a band: a ray onto the middle of its run, where no part stands in front
    for (const b of m.belts)
    {
        const mx = (b.x1 + b.x2)/2, my = (b.y1 + b.y2)/2;
        const front = m.parts.some(q => q.alive && q.layer >= b.layer && Math.hypot(q.x - mx, q.y - my) < q.outerR);
        const hit = machinePickAny(m, mx, my, 50, 0, 0, -1);
        if (!front) { ++bands; if (hit.kind !== 'band') fail('a band is picked where nothing is in front of it', seed); }
    }

    // a snapped band is gone: it no longer stands in front of anything or answers a click
    for (const b of m.belts)
    {
        const mx = (b.x1 + b.x2)/2, my = (b.y1 + b.y2)/2;
        if (machinePickAny(m, mx, my, 50, 0, 0, -1).kind !== 'band') continue;
        b.snapped = true;
        if (machinePickAny(m, mx, my, 50, 0, 0, -1).kind === 'band') fail('a snapped band is not picked', seed);
        if (machineCoveredAt(m, mx, my, b.layer - 1) && !m.parts.some(q => q.alive && q.layer >= b.layer && Math.hypot(q.x - mx, q.y - my) < q.outerR))
            fail('a snapped band covers nothing', seed);
        ++snapped;
    }

    // while a machine assembles, what has not arrived answers no click: no band, and no peg for an axle whose
    // gears are still on their way
    {
        const late = generateMachine(seed);
        for (const p of late.parts) p.bornAt = 100 + p.id;
        for (const b of late.belts)
            if (machinePickAny(late, (b.x1 + b.x2)/2, (b.y1 + b.y2)/2, 50, 0, 0, -1, 99).kind === 'band') fail('an unborn band is not picked', seed);
        for (const a of late.axles)
            if (machinePickAny(late, a.x, a.y, 50, 0, 0, -1, 99).kind === 'peg') fail('an axle whose parts are still coming is no peg', seed);
    }

    // the escapement: fork and balance break; with the fork gone the balance comes to rest
    const fork = m.parts.find(q => q.kind === 'fork'), balance = m.parts.find(q => q.kind === 'balance');
    if (fork)
    {
        ++escapes;
        if (!machineBreak(m, fork.id, 4) || fork.alive) fail('the fork breaks', seed);
        if (Math.abs(machineAngle(m, balance.id, 20) - machineAngle(m, balance.id, 21)) > 1e-9) fail('the balance stops with no fork', seed);
        machineBreak(m, balance.id, 5);
        if (balance.alive) fail('the balance breaks', seed);
    }
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(snapped > 5, `bands snapped (${snapped})`);
check(pegs > 10 && bands > 5 && escapes > 20, `the cases come up: pegs ${pegs}, bands ${bands}, escapements ${escapes}`);

done('poke');
