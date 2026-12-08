// The solver: every part's angle is a plain function of time, meshing teeth stay seated at any time, and a broken
// part cuts loose exactly what it drove, which winds down still in step with itself.
import {loadBlock, check, done} from './block.mjs';

const {generateMachine, machineAngle, machineSpeed, machineSubtree, machineBreak, groupAngle, DRIVE_SPEED, WIND_DOWN}
    = loadBlock('SIM');

const wrap = a => a - 2*Math.PI*Math.round(a/(2*Math.PI));
const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);

// are the teeth of every living mesh pair seated at this time?
function seated(m, t)
{
    for (const p of m.parts)
    {
        if (p.link !== 'mesh' || !p.alive || !m.parts[p.parent].alive) continue;
        const q = m.parts[p.parent];
        const sum = (machineAngle(m, q.id, t) - p.alpha)*q.teeth + (machineAngle(m, p.id, t) - p.alpha - Math.PI)*p.teeth;
        if (Math.abs(wrap(sum - Math.PI)) > 1e-6) return false;
    }
    return true;
}
// what the test itself says a part drives: everything whose chain of parents passes through it
function drivenBy(m, id)
{
    const out = [];
    for (const p of m.parts)
        for (let q = p; q.parent !== -1; q = m.parts[q.parent])
            if (q.parent === id) { p.alive && out.push(p.id); break; }
    return out;
}

check(WIND_DOWN === 1.2, 'a cut branch winds down with a 1.2 second time constant');

for (let seed = 1; seed <= 20; ++seed)
{
    const m = generateMachine(seed);
    if (Math.abs(groupAngle(m, 0, 2) - 2*DRIVE_SPEED) > 1e-12) fail('the live group turns at the drive speed', seed);
    for (const t of [0, 3.7, 100])
    {
        if (!seated(m, t)) fail('teeth are seated at any time', seed);
        for (const p of m.parts)
        {
            const numeric = (machineAngle(m, p.id, t + 1e-4) - machineAngle(m, p.id, t - 1e-4))/2e-4;
            // a fork and a balance swing, with no steady speed of their own
            if (['escapement', 'geneva', 'ring', 'planet', 'carrier', 'crank', 'fixed', 'pawl'].includes(p.link)) continue;
            if (Math.abs(numeric - machineSpeed(m, p.id, t)) > 1e-5) fail('speed is the slope of angle', seed);
            if (Math.abs(machineSpeed(m, p.id, t) - p.ratio*DRIVE_SPEED) > 1e-9) fail('speed is ratio times drive speed', seed);
        }
    }

    // break the part that drives the most without being the drive
    let target = 1, most = 0;
    for (const p of m.parts)
    {
        const n = p.id ? drivenBy(m, p.id).length : 0;
        if (n > most) most = n, target = p.id;
    }
    const expected = drivenBy(m, target).sort((a, b) => a - b);
    if (machineSubtree(m, target).slice().sort((a, b) => a - b).join() !== expected.join()) fail('subtree is what the part drives', seed);
    const before = m.parts.map(p => machineAngle(m, p.id, 5)), speedBefore = m.parts.map(p => machineSpeed(m, p.id, 5));
    const cut = machineBreak(m, target, 5);
    if (cut.slice().sort((a, b) => a - b).join() !== expected.join()) fail('breaking returns what lost its drive', seed);
    if (m.parts[target].alive) fail('a broken part is dead', seed);
    for (const p of m.parts)
    {
        if (p.id === target) continue;
        if (Math.abs(machineAngle(m, p.id, 5) - before[p.id]) > 1e-9) fail('angles do not jump at the break', seed);
        const inCut = expected.includes(p.id);
        if (inCut && !['escapement', 'geneva', 'ring', 'planet', 'carrier', 'crank', 'fixed', 'pawl'].includes(p.link) && Math.abs(machineSpeed(m, p.id, 5) - speedBefore[p.id]) > 1e-9) fail('a cut part starts at the speed it had', seed);
        if (inCut && Math.abs(machineSpeed(m, p.id, 5 + 10*WIND_DOWN)) > (['escapement', 'geneva', 'ring', 'planet', 'carrier', 'crank', 'fixed', 'pawl'].includes(p.link) ? .05 : 1e-3)) fail('a cut part comes to rest', seed);
        if (!inCut && !['escapement', 'geneva', 'ring', 'planet', 'carrier', 'crank', 'fixed', 'pawl'].includes(p.link) && Math.abs(machineSpeed(m, p.id, 9) - speedBefore[p.id]) > 1e-9) fail('the rest keeps its speed', seed);
    }
    if (!seated(m, 5.5) || !seated(m, 40)) fail('teeth stay seated while a branch winds down and after', seed);
    if (machineBreak(m, target, 6).length || machineBreak(m, -1, 6).length || machineBreak(m, 1e6, 6).length)
        fail('breaking a dead or unknown part does nothing', seed);

    // breaking inside a branch that is already winding down keeps it winding down as one
    if (expected.length > 2)
    {
        const inner = expected.find(id => drivenBy(m, id).length) ?? expected[0];
        const angles = m.parts.map(p => machineAngle(m, p.id, 5.5));
        machineBreak(m, inner, 5.5);
        for (const p of m.parts)
            if (p.alive && Math.abs(machineAngle(m, p.id, 5.5) - angles[p.id]) > 1e-9) fail('a second break jumps nothing', seed);
        if (!seated(m, 6)) fail('teeth stay seated after a second break', seed);
    }

    // a motor: its own section winds down, every other section runs on exactly as it was
    const d = generateMachine(seed), speeds = d.parts.map(p => machineSpeed(d, p.id, 30));
    const section = d.parts.filter(p => p.section === 0 && p.id).length;
    if (machineBreak(d, 0, 2).length !== section) fail('breaking a motor cuts loose its section', seed);
    for (const p of d.parts)
    {
        if (!p.id) continue;
        if (p.section === 0 && Math.abs(machineSpeed(d, p.id, 30)) > (['escapement', 'geneva', 'ring', 'planet', 'carrier', 'crank', 'fixed', 'pawl'].includes(p.link) ? 1e-2 : 1e-3)) fail('breaking a motor stops its section', seed);
        if (p.section !== 0 && !['escapement', 'geneva', 'ring', 'planet', 'carrier', 'crank', 'fixed', 'pawl'].includes(p.link) && machineSpeed(d, p.id, 30) !== speeds[p.id]) fail('other sections run on', seed);
    }

    // every part, one at a time, in both orders
    for (const reverse of [false, true])
    {
        const all = generateMachine(seed), ids = all.parts.map(p => p.id);
        if (reverse) ids.reverse();
        let t = 1, ok = true;
        for (const id of ids)
        {
            machineBreak(all, id, t += .3);
            for (const p of all.parts)
                if (!Number.isFinite(machineAngle(all, p.id, t + .1)) || !Number.isFinite(machineSpeed(all, p.id, t + .1))) ok = false;
        }
        if (!ok || all.parts.some(p => p.alive)) fail('every part can be broken, in any order, with no NaN', seed);
    }
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);

done('solve');
