// The planetary set: as the sun turns, the planets roll round inside the fixed ring, every one of them meshing with
// the sun and with the ring at every moment, never touching each other, the carrier turning at its exact share.
import {loadBlock, check, done, meshClosed} from './block.mjs';

const {generateMachine, machineAngle, machineBreak, partPosition, gearProfileRadius, ringProfileRadius, gearPitchR,
    gearOuterR, ringGearMeshData, carrierMeshData, GEAR_MODULE} = loadBlock('SIM');

const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let sets = 0, worstRing = -Infinity, worstSun = -Infinity;
// how far gear a's outline sinks into gear b's, sampled round a's teeth (positive is interference)
function sink(ax, ay, aAngle, aTeeth, bx, by, bAngle, bTeeth)
{
    let worst = -Infinity;
    for (let s = 0; s < 160; ++s)
    {
        const a = s*2*Math.PI/160, r = gearProfileRadius(aTeeth, a), x = ax + r*Math.cos(a + aAngle), y = ay + r*Math.sin(a + aAngle);
        worst = Math.max(worst, gearProfileRadius(bTeeth, Math.atan2(y - by, x - bx) - bAngle) - Math.hypot(x - bx, y - by));
    }
    return worst;
}
for (let seed = 1; seed <= 25; ++seed)
{
    const m = generateMachine(seed), ring = m.parts.find(p => p.kind === 'ringGear');
    if (!ring) continue;
    ++sets;
    const sun = m.parts[ring.parent], planets = m.parts.filter(p => p.kind === 'planet' && p.parent === sun.id);
    const carrier = m.parts.find(p => p.kind === 'carrier' && p.parent === sun.id);
    const Zs = sun.teeth, Zr = ring.teeth, Zp = planets[0].teeth;
    if (Zr !== Zs + 2*Zp || (Zs + Zr) % planets.length || !carrier || carrier.layer !== sun.layer + 1) fail('a set that can be built', seed);
    for (let k = 0; k < 40; ++k)
    {
        const t = k*.37;
        const sunAngle = machineAngle(m, sun.id, t), ringAngle = machineAngle(m, ring.id, t);
        if (Math.abs(ringAngle - ring.phase) > 1e-12) fail('the ring stands still', seed);
        const carrierAngle = machineAngle(m, carrier.id, t);
        if (Math.abs(carrierAngle - sunAngle*Zs/(Zs + Zr)) > 1e-9) fail('the carrier turns at Zs/(Zs + Zr) of the sun', seed);
        const centres = planets.map(p => partPosition(m, p, t));
        for (let j = 0; j < planets.length; ++j)
        {
            const p = planets[j], c = centres[j], angle = machineAngle(m, p.id, t);
            if (Math.abs(Math.hypot(c.x - sun.x, c.y - sun.y) - gearPitchR(Zs) - gearPitchR(Zp)) > 1e-9) fail('a planet orbits at pitch distance', seed);
            // against the sun, both ways round
            worstSun = Math.max(worstSun, sink(c.x, c.y, angle, Zp, sun.x, sun.y, sunAngle, Zs), sink(sun.x, sun.y, sunAngle, Zs, c.x, c.y, angle, Zp));
            // against the ring: no point of the planet beyond the ring's inner outline
            for (let s = 0; s < 160; ++s)
            {
                const a = s*2*Math.PI/160, r = gearProfileRadius(Zp, a), x = c.x + r*Math.cos(a + angle), y = c.y + r*Math.sin(a + angle);
                worstRing = Math.max(worstRing, Math.hypot(x - ring.x, y - ring.y) - ringProfileRadius(Zr, Math.atan2(y - ring.y, x - ring.x) - ringAngle));
            }
            for (let i = 0; i < j; ++i)
                if (Math.hypot(c.x - centres[i].x, c.y - centres[i].y) < 2*gearOuterR(Zp) + .02) fail('planets never touch each other', seed);
        }
    }
    // the set winds down with its sun's train, and the ring still never moves
    machineBreak(m, sun.parent, 1);
    if (Math.abs(machineAngle(m, planets[0].id, 60) - machineAngle(m, planets[0].id, 61)) > 1e-6) fail('the set stops with its train', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(sets >= 15, `planetary sets come up (${sets} of 25)`);
check(worstSun <= .02*GEAR_MODULE, `planets never pass into the sun's teeth (deepest ${(worstSun/GEAR_MODULE).toFixed(3)} modules)`);
check(worstRing <= .02*GEAR_MODULE, `planets never pass into the ring's teeth (deepest ${(worstRing/GEAR_MODULE).toFixed(3)} modules)`);
for (const [name, data] of [['ring', ringGearMeshData(44, 2.6)], ['ring piece', ringGearMeshData(44, 2.6, 1, 2.2)],
    ['carrier', carrierMeshData(3, 1.4)], ['carrier piece', carrierMeshData(4, 1.4, .3, 1.9)]])
{
    const {open, volume} = meshClosed(data);
    check(open === 0 && volume > 0, `${name}: a closed solid (${open} loose edges)`);
}

done('planet');
