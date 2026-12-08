// Self assembly: parts are set in place one after another in the order they were built, each dropping in from the
// front, and each is already turning in step with its driver by the time it comes down among the teeth.
import {loadBlock, check, done} from './block.mjs';

const {generateMachine, assemblySchedule, machineAngle, machineSpeed, machinePick, partDropOffset,
    DISMANTLE_TIME, ASSEMBLE_TIME, DROP_TIME, SEAT_LEAD, GEAR_THICK, GEAR_BOSS} = loadBlock('SIM');

check(DISMANTLE_TIME === 1 && ASSEMBLE_TIME === 5 && DROP_TIME === .35, 'a second to clear the plate, five to build, .35 a drop');
check(SEAT_LEAD > 0 && SEAT_LEAD < DROP_TIME, 'a part starts turning a little before it lands');

const wrap = a => a - 2*Math.PI*Math.round(a/(2*Math.PI));
const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);

for (let seed = 1; seed <= 20; ++seed)
{
    const m = generateMachine(seed), start = 100, born = assemblySchedule(m, start, ASSEMBLE_TIME);
    if (born.length !== m.parts.length || born[0] !== start) fail('one time per part, the drive first at the start', seed);
    for (const p of m.parts)
    {
        if (p.id && !(born[p.id] > born[p.id - 1])) fail('parts land in the order they were built', seed);
        if (born[p.id] > start + ASSEMBLE_TIME + 1e-9) fail('all down by the end', seed);
        if (p.parent >= 0 && !(born[p.id] > born[p.parent])) fail('a part lands after what drives it', seed);
    }
    // a machine with no times is all in place already
    if (partDropOffset(m, 3, 0) !== 0 || machinePick(m, m.parts[0].x, m.parts[0].y, 50, 0, 0, -1, 0) < 0)
        fail('with no times set every part is seated', seed);

    for (const p of m.parts) p.bornAt = born[p.id];
    for (const p of m.parts)
    {
        const b = p.bornAt, turnsFrom = b - SEAT_LEAD;
        // held still while it comes in, then turning as the solver says; a fork and a balance wheel are different,
        // moved by their escape wheel all the way down, which keeps the pallets out of its teeth
        if (!['escapement', 'geneva', 'ring', 'planet', 'carrier', 'crank', 'fixed', 'pawl'].includes(p.link) && (machineAngle(m, p.id, b - DROP_TIME) !== machineAngle(m, p.id, turnsFrom) || machineSpeed(m, p.id, turnsFrom - .01) !== 0))
            fail('a part is still while it drops', seed);
        if (!['escapement', 'geneva', 'ring', 'planet', 'carrier', 'crank', 'fixed', 'pawl'].includes(p.link) && (Math.abs(machineAngle(m, p.id, b + 1) - (p.ratio*1.2*(b + 1) + p.phase)) > 1e-9 || machineSpeed(m, p.id, b) === 0))
            fail('once down it turns as it always would have', seed);
        // where it is on the way down
        if (partDropOffset(m, p.id, b) !== 0 || partDropOffset(m, p.id, b + 5) !== 0) fail('seated from its time on', seed);
        if (partDropOffset(m, p.id, b - DROP_TIME - .01) !== Infinity) fail('out of sight before its drop starts', seed);
        let falling = true, clearWhileStill = true, lastOffset = Infinity;
        for (let k = 1; k <= 60; ++k)
        {
            const t = b - DROP_TIME + DROP_TIME*k/60, offset = partDropOffset(m, p.id, t);
            if (!(offset <= lastOffset) || offset < 0) falling = false;
            lastOffset = offset;
            // while it is not yet turning in step it must still be clear above anything it will mesh with
            if (t < turnsFrom && offset < (GEAR_THICK + GEAR_BOSS)*1.5) clearWhileStill = false;
        }
        if (!falling) fail('it only ever comes down', seed);
        if (!clearWhileStill) fail('it is in step before it is down among the teeth', seed);
        if (machinePick(m, p.x, p.y, 50, 0, 0, -1, b - .01) === p.id) fail('a part still dropping can not be picked', seed);
    }
    // from the moment a part is turning, it is seated in its driver
    for (const p of m.parts)
    {
        if (p.link !== 'mesh') continue;
        const q = m.parts[p.parent];
        for (const t of [p.bornAt - SEAT_LEAD, p.bornAt, p.bornAt + 3])
            if (Math.abs(wrap((machineAngle(m, q.id, t) - p.alpha)*q.teeth + (machineAngle(m, p.id, t) - p.alpha - Math.PI)*p.teeth - Math.PI)) > 1e-6)
                fail('teeth are seated from the moment a part turns', seed);
    }
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);

done('assemble');
