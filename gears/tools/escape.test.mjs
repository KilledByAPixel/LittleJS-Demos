// The escapement: an escape wheel that turns smoothly with the train, a pallet fork that rocks once for each of its
// teeth without ever touching one, and a balance wheel that swings in time with the fork.
import {loadBlock, check, done, meshClosed} from './block.mjs';

const sim = loadBlock('SIM');
const {generateMachine, machineAngle, machineBreak, escapeProfileRadius, forkAngle, balanceAngle, forkPalletPoints,
    escapeMeshData, balanceMeshData, forkMeshData, ESCAPE_TEETH, ESCAPE_TIP, ESCAPE_ROOT, FORK_SWING, BALANCE_SWING,
    FORK_DIST, FORK_THICK, BALANCE_LIFT, BALANCE_R, GEAR_THICK, AXLE_R} = sim;

const pitch = 2*Math.PI/ESCAPE_TEETH;
check(ESCAPE_TEETH === 15 && FORK_SWING === .18 && BALANCE_SWING === 1.6, '15 teeth, a fork swing of .18 and a balance swing of 1.6 radians');

// the wheel's outline
let inRange = true, periodic = true;
for (let k = 0; k < 3000; ++k)
{
    const a = k/3000*2*Math.PI + 1e-4, r = escapeProfileRadius(a); // just off the sheer face of a tooth
    if (!(r >= ESCAPE_ROOT - 1e-9 && r <= ESCAPE_TIP + 1e-9)) inRange = false;
    if (Math.abs(r - escapeProfileRadius(a + pitch)) > 1e-9) periodic = false;
}
check(inRange && periodic, 'the escape wheel has 15 like teeth between its root and its tips');

// the fork rocks once a tooth, snapping from side to side with a dwell; the balance swings once a tooth too
let forkPeriodic = true, balancePeriodic = true, bounded = true, dwell = 0;
for (let k = 0; k < 2000; ++k)
{
    const a = k/2000*pitch, f = forkAngle(a), b = balanceAngle(a);
    if (Math.abs(f - forkAngle(a + pitch)) > 1e-9) forkPeriodic = false;
    if (Math.abs(b - balanceAngle(a + pitch)) > 1e-9) balancePeriodic = false;
    if (Math.abs(f) > FORK_SWING + 1e-9 || Math.abs(b) > BALANCE_SWING + 1e-9) bounded = false;
    if (Math.abs(f) > FORK_SWING*.9) ++dwell;
}
check(forkPeriodic && balancePeriodic && bounded, 'fork and balance repeat with every tooth and stay within their swings');
check(dwell > 2000*.6, `the fork dwells at the ends of its swing and snaps across (${(dwell/20).toFixed(0)}% of the time at an end)`);
// the fork crosses over as the balance passes through its middle
let together = true;
for (let k = 0; k < 2000; ++k)
{
    const a = k/2000*pitch;
    if (Math.abs(forkAngle(a)) < FORK_SWING*.2 && Math.abs(balanceAngle(a)) > BALANCE_SWING*.3) together = false;
}
check(together, 'the fork snaps across as the balance passes through its middle');

// The pallets never enter a tooth. The escape wheel sits at the origin, the fork's pivot FORK_DIST along +X;
// forkPalletPoints gives points all over the ends of both arms for a fork angle, and each must be outside the
// wheel's outline as the wheel turns through a whole turn.
let deepest = Infinity, reachIn = [Infinity, Infinity];
for (let k = 0; k < 3000; ++k)
{
    const theta = k/3000*2*Math.PI, points = forkPalletPoints(forkAngle(theta));
    for (let i = 0; i < points.length; ++i)
    {
        const [x, y, side] = points[i], d = Math.hypot(x, y);
        deepest = Math.min(deepest, d - escapeProfileRadius(Math.atan2(y, x) - theta));
        reachIn[side] = Math.min(reachIn[side], d);
    }
}
check(deepest > .005, `no pallet ever touches a tooth (nearest ${deepest.toFixed(4)})`);
check(reachIn[0] < ESCAPE_TIP - .04 && reachIn[1] < ESCAPE_TIP - .04,
    `both pallets reach in among the teeth (to ${reachIn.map(r => r.toFixed(3)).join(' and ')} of a tip radius of ${ESCAPE_TIP})`);

// the three meshes are closed solids, and the fork is thin enough to pass under the balance
for (const [name, data, top] of [['escape wheel', escapeMeshData(), GEAR_THICK], ['escape sector', escapeMeshData(1, 2.5), GEAR_THICK],
    ['balance', balanceMeshData(), GEAR_THICK], ['fork', forkMeshData(), FORK_THICK]])
{
    const {open, volume, zMax, rMax} = meshClosed(data);
    check(open === 0 && volume > 0, `${name}: a closed solid (${open} loose edges)`);
    check(zMax <= top + .04, `${name}: no taller than ${top} (${zMax.toFixed(3)})`);
}
check(FORK_THICK + .02 < BALANCE_LIFT, 'the fork passes under the balance wheel');
check(BALANCE_LIFT + meshClosed(balanceMeshData()).zMax < GEAR_THICK + .12, 'the balance stays within its layer');

// in a machine
const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let withEscapement = 0;
for (let seed = 1; seed <= 100; ++seed)
{
    const m = generateMachine(seed), {parts} = m;
    const wheels = parts.filter(p => p.kind === 'escape');
    if (wheels.length > 1) fail('one escapement at most', seed);
    if (!wheels.length) continue;
    ++withEscapement;
    const e = wheels[0], fork = parts.find(p => p.kind === 'fork'), balance = parts.find(p => p.kind === 'balance');
    if (!fork || !balance || fork.parent !== e.id || balance.parent !== e.id || fork.link !== 'escapement' || balance.link !== 'escapement')
        { fail('an escape wheel has its fork and balance', seed); continue; }
    const q = parts[e.parent];
    if (e.link !== 'axle' || e.axle !== q.axle || e.ratio !== q.ratio) fail('the escape wheel rides the axle of a train gear', seed);
    if (fork.layer !== e.layer || balance.layer !== e.layer) fail('all three on one layer', seed);
    // in a line: wheel, fork pivot, balance
    const d = Math.hypot(fork.x - e.x, fork.y - e.y), ux = (fork.x - e.x)/d, uy = (fork.y - e.y)/d;
    if (Math.abs(d - FORK_DIST) > 1e-9) fail('the fork pivots at the right distance from the wheel', seed);
    if (Math.abs((balance.x - fork.x)*uy - (balance.y - fork.y)*ux) > 1e-9 || (balance.x - fork.x)*ux + (balance.y - fork.y)*uy <= 0)
        fail('the balance stands in line beyond the fork', seed);
    if (Math.hypot(balance.x - e.x, balance.y - e.y) < BALANCE_R + ESCAPE_TIP) fail('the balance clears the escape wheel', seed);
    if (parts.some(p => p.parent === fork.id || p.parent === balance.id)) fail('nothing is driven from the fork or the balance', seed);
    // nothing stands in front of it, so the heartbeat shows
    for (const p of parts)
        for (const part of [e, fork, balance])
            if (p.layer > part.layer && Math.hypot(p.x - part.x, p.y - part.y) < p.outerR + part.outerR) fail('nothing covers the escapement', seed);
    // its angles follow the wheel's
    for (const t of [0, 1.234, 50])
    {
        const theta = machineAngle(m, e.id, t);
        if (Math.abs(machineAngle(m, fork.id, t) - fork.phase - forkAngle(theta)) > 1e-9) fail('the fork follows the escape wheel', seed);
        if (Math.abs(machineAngle(m, balance.id, t) - balance.phase - balanceAngle(theta)) > 1e-9) fail('the balance follows the escape wheel', seed);
    }
    // the fork points at the wheel when level
    if (Math.abs(Math.cos(fork.phase)*ux + Math.sin(fork.phase)*uy - 1) > 1e-9) fail('the fork lies along the line from the wheel', seed);
    // break the escape wheel itself and the fork and balance, with nothing left to move them, come to rest
    const own = generateMachine(seed), ownWheel = own.parts.find(p => p.kind === 'escape');
    machineBreak(own, ownWheel.id, 3);
    for (const p of own.parts)
        if (p.parent === ownWheel.id && Math.abs(machineAngle(own, p.id, 40) - machineAngle(own, p.id, 41)) > 1e-5)
            fail('fork and balance stop when their escape wheel is broken', seed);
    // stop the train under it and it comes to rest
    machineBreak(m, e.parent, 3);
    if (Math.abs(machineAngle(m, fork.id, 40) - machineAngle(m, fork.id, 41)) > 1e-6 ||
        Math.abs(machineAngle(m, balance.id, 40) - machineAngle(m, balance.id, 41)) > 1e-5) fail('it comes to rest when its train stops', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(withEscapement >= 80, `at least 80% of machines have an escapement (${withEscapement}/100)`);

done('escape');
