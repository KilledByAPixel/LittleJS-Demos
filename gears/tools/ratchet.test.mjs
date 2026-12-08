// The ratchet: the pawl's tip stays on the wheel's outline at its own length from its pivot, it clicks once a tooth,
// its arm never passes into the wheel, and the wheel always turns the free way, the slopes lifting the pawl.
import {loadBlock, check, done, meshClosed} from './block.mjs';

const {generateMachine, machineAngle, pawlState, ratchetProfileRadius, ratchetMeshData, pawlMeshData,
    RATCHET_TEETH, PAWL_LENGTH} = loadBlock('SIM');

const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let sets = 0, deepest = -Infinity;
for (let seed = 1; seed <= 120; ++seed)
{
    const m = generateMachine(seed), wheel = m.parts.find(p => p.kind === 'ratchet');
    if (!wheel) continue;
    ++sets;
    const pawl = m.parts.find(p => p.kind === 'pawl' && p.parent === wheel.id);
    if (!pawl || pawl.layer !== wheel.layer || pawl.setOf !== wheel.id || wheel.hand !== Math.sign(wheel.ratio)) { fail('a wheel and its pawl, side by side', seed); continue; }
    // one whole turn of the wheel, in small steps
    const period = 2*Math.PI/Math.abs(wheel.ratio*1.2), steps = 2000;
    let clicks = 0, last, lifts = 0;
    for (let k = 0; k <= steps; ++k)
    {
        const t = k*period/steps, theta = machineAngle(m, wheel.id, t), state = pawlState(wheel, pawl, theta);
        const r = Math.hypot(state.tx - wheel.x, state.ty - wheel.y), local = Math.atan2(state.ty - wheel.y, state.tx - wheel.x) - theta;
        if (Math.abs(r - ratchetProfileRadius(wheel.hand, local)) > 1e-6) fail('the tip rests on the outline', seed);
        if (Math.abs(Math.hypot(state.tx - pawl.x, state.ty - pawl.y) - PAWL_LENGTH) > 1e-9) fail('the pawl keeps its length', seed);
        if (last && state.tooth !== last.tooth) ++clicks;
        // between clicks the tip only ever rises: the slopes lift it and the steep faces drop it
        if (last && state.tooth === last.tooth && r < last.r - 1e-9) fail('the slopes lift the pawl', seed);
        if (last && state.tooth === last.tooth && r > last.r + 1e-9) ++lifts;
        // the arm, short of the tip, stays outside the wheel
        for (const f of [.2, .4, .6, .8])
        {
            const x = pawl.x + f*(state.tx - pawl.x), y = pawl.y + f*(state.ty - pawl.y);
            deepest = Math.max(deepest, ratchetProfileRadius(wheel.hand, Math.atan2(y - wheel.y, x - wheel.x) - theta) - Math.hypot(x - wheel.x, y - wheel.y));
        }
        last = {tooth: state.tooth, r};
    }
    if (clicks !== RATCHET_TEETH) fail(`a click a tooth, ${RATCHET_TEETH} a turn (${clicks})`, seed);
    if (lifts < steps/2) fail('the pawl is lifted most of the time', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(sets >= 25, `ratchets come up (${sets} of 120)`);
check(deepest < 0, `the pawl's arm never passes into the wheel (closest ${(-deepest).toFixed(3)} clear)`);
for (const [name, data] of [['wheel', ratchetMeshData(1)], ['other hand', ratchetMeshData(-1)], ['wheel piece', ratchetMeshData(1, 1, 2.4, .2)]])
{
    const {open, volume} = meshClosed(data);
    check(open === 0 && volume > 0, `${name}: a closed solid (${open} loose edges)`);
}

done('ratchet');
