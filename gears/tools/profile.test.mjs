// The tooth shape and the meshing rule: two gears set at pitch distance and phased by meshPhase turn through each
// other's teeth without either outline ever entering the other.
import {loadBlock, check, done} from './block.mjs';

const {GEAR_MODULE, TEETH_MIN, TEETH_MAX, gearPitchR, gearOuterR, gearRootR, gearProfileRadius, meshPhase, simRandom}
    = loadBlock('SIM');

check(TEETH_MIN === 12 && TEETH_MAX === 72, 'tooth counts run from 12 to 72');
check(Math.abs(gearPitchR(40) - 40*GEAR_MODULE/2) < 1e-12, 'pitch radius is teeth times module over two');
check(Math.abs(gearOuterR(40) - gearPitchR(40) - GEAR_MODULE) < 1e-12, 'the tip stands one module over the pitch circle');
check(Math.abs(gearRootR(40) - gearPitchR(40) + 1.25*GEAR_MODULE) < 1e-12, 'the root sits 1.25 modules under it');

// the outline itself
for (const n of [12, 17, 40, 72])
{
    let inRange = true, periodic = true, peak = true;
    const top = gearProfileRadius(n, 0);
    for (let k = 0; k < 2000; ++k)
    {
        const a = k/2000*2*Math.PI, r = gearProfileRadius(n, a);
        if (!(r >= gearRootR(n) - 1e-9 && r <= gearOuterR(n) + 1e-9)) inRange = false;
        if (Math.abs(r - gearProfileRadius(n, a + 2*Math.PI/n)) > 1e-9) periodic = false;
        if (Math.abs(r - gearProfileRadius(n, -a)) > 1e-9) periodic = false;
        if (r > top + 1e-9) peak = false;
    }
    check(inRange, `${n} teeth: the outline stays between root and tip`);
    check(periodic, `${n} teeth: the outline repeats every tooth and is symmetric`);
    check(peak && top > gearPitchR(n), `${n} teeth: a tooth is centred on angle 0`);
    check(gearProfileRadius(n, Math.PI/n) < gearPitchR(n), `${n} teeth: a gap is centred half a pitch on`);
}

// points along one gear's outline near the contact, in world space; the outline jumps at a flank under the base
// circle, so each step between samples is filled in with a straight run of points
function outlinePoints(teeth, cx, cy, angle, toward)
{
    const points = [], span = 2*2*Math.PI/teeth, steps = 4*30;
    let last;
    for (let k = 0; k <= steps; ++k)
    {
        const a = toward - angle - span + 2*span*k/steps, r = gearProfileRadius(teeth, a);
        const p = [cx + r*Math.cos(a + angle), cy + r*Math.sin(a + angle)];
        if (last)
            for (let j = 1; j < 4; ++j)
                points.push([last[0] + (p[0] - last[0])*j/4, last[1] + (p[1] - last[1])*j/4]);
        points.push(last = p);
    }
    return points;
}

// how far any of those points sinks into the other gear's outline
function deepest(points, teeth, cx, cy, angle)
{
    let worst = 0;
    for (const [x, y] of points)
    {
        const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx) - angle;
        worst = Math.max(worst, gearProfileRadius(teeth, a) - d);
    }
    return worst;
}

for (const [a, b] of [[12, 12], [12, 72], [13, 30], [17, 23], [40, 72], [72, 12]])
for (const alpha of [0, 1, 2.5])
{
    const d = gearPitchR(a) + gearPitchR(b), bx = d*Math.cos(alpha), by = d*Math.sin(alpha);
    const phaseB = meshPhase(0, a, b, alpha);
    let worst = 0;
    for (let k = 0; k < 100; ++k)
    {
        const angleA = k/100*2*(2*Math.PI/a), angleB = phaseB - angleA*a/b;
        worst = Math.max(worst,
            deepest(outlinePoints(b, bx, by, angleB, alpha + Math.PI), a, 0, 0, angleA),
            deepest(outlinePoints(a, 0, 0, angleA, alpha), b, bx, by, angleB));
    }
    check(worst <= .02*GEAR_MODULE,
        `teeth of ${a}/${b} at ${alpha} never pass through each other (deepest ${(worst/GEAR_MODULE).toFixed(3)} modules)`);
    // and they do reach into each other: a tip of one is inside the other's tip circle
    check(gearOuterR(a) + gearOuterR(b) > d + GEAR_MODULE, `teeth of ${a}/${b} overlap in depth`);
}

// the seeded random stream
const r1 = simRandom(5), r2 = simRandom(5), r3 = simRandom(6);
let same = true, differs = false, unit = true;
for (let k = 0; k < 100; ++k)
{
    const v = r1();
    if (v !== r2()) same = false;
    if (v !== r3()) differs = true;
    if (!(v >= 0 && v < 1)) unit = false;
}
check(same && differs && unit, 'simRandom is repeatable for a seed, differs between seeds, and stays in [0,1)');

done('profile');
