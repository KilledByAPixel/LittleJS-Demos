// Picking a gear with a ray, and the plan for how it shatters: only pieces with nothing in front of them fly.
import {loadBlock, check, done} from './block.mjs';

const {segmentDistance, inSweep, generateMachine, machinePick, machineCoveredAt, machineBreak, shatterPlan, gearRootR, layerZ, AXLE_R, GEAR_THICK}
    = loadBlock('SIM');

const covers = (q, x, y) => q.kind !== 'slider' && q.kind !== 'guide' && (q.sweep ? inSweep(q.sweep, x, y) : Math.hypot(q.x - x, q.y - y) < q.outerR);
const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let coveredSeen = 0, cutSeen = 0, dustSeen = 0, bigSeen = 0, bandsSeen = 0;

for (let seed = 1; seed <= 20; ++seed)
{
    const m = generateMachine(seed), {parts} = m;
    for (const p of parts)
    {
        // a planetary set is clicked as a whole, its planets never: they do not stay where they were
        if (p.setOf >= 0) continue;
        // straight down the axle from in front
        const hit = machinePick(m, p.x, p.y, 50, 0, 0, -1);
        const covered = machineCoveredAt(m, p.x, p.y, p.layer);
        // written out again: is any living part on a higher layer over this point?
        const over = parts.some(q => q.alive && q.layer > p.layer && covers(q, p.x, p.y));
        const band = m.belts.some(b => b.layer > p.layer && segmentDistance(p.x, p.y, b.x1, b.y1, b.x2, b.y2) < b.reach);
        if (covered !== (over || band)) fail('covered means a higher part or a band is over the point', seed);
        if (over ? !(hit >= 0 && parts[hit].layer > p.layer) : hit !== p.id) fail('a ray down an axle hits the frontmost gear there', seed);
        if (covered) ++coveredSeen;
        // just inside the rim, from an angle
        const x = p.x + p.outerR*.9, front = layerZ(p.layer) + GEAR_THICK;
        const hitRim = machinePick(m, x + .1*(30 - front), p.y, 30, -.1, 0, -1);
        if (hitRim < 0 || parts[hitRim].layer < p.layer) fail('a slanted ray onto a rim hits it or something in front', seed);
    }
    if (machinePick(m, 40, 0, 50, 0, 0, -1) !== -1) fail('a ray past the plate hits nothing', seed);
    if (machinePick(m, 0, 0, 5, 1, 0, 0) !== -1) fail('a ray along the plate hits nothing', seed);
    if (machinePick(m, 0, 0, 5, 0, 0, 1) !== -1) fail('a ray pointing away hits nothing', seed);
    if (machinePick(m, 0, 0, -5, 0, 0, -1) !== -1) fail('a ray from behind the plate hits nothing', seed);

    // a band counts as something in front, for as long as both its pulleys stand
    for (const b of m.belts)
    {
        const mx = (b.x1 + b.x2)/2, my = (b.y1 + b.y2)/2;
        if (!machineCoveredAt(m, mx, my, b.layer - 1)) fail('a band covers what is under it', seed);
        ++bandsSeen;
    }
    const underBand = (x, y, layer) => m.belts.some(b => b.layer > layer && parts[b.from].alive && parts[b.to].alive &&
        segmentDistance(x, y, b.x1, b.y1, b.x2, b.y2) < b.reach);

    // the plan
    for (const p of parts)
    {
        const plan = shatterPlan(m, p.id, 7, 1.3), again = shatterPlan(m, p.id, 7, 1.3);
        if (JSON.stringify(plan) !== JSON.stringify(again)) fail('the plan is the same for the same seed', seed);
        if (plan.length !== 6) fail('six sectors', seed);
        let at = plan[0].a0, whole = true;
        for (const s of plan)
        {
            if (Math.abs(s.a0 - at) > 1e-12 || !(s.a1 - s.a0 > .3)) whole = false;
            at = s.a1;
            if (s.big)
            {
                ++bigSeen;
                if (!(s.vz > 0)) fail('a flying piece leaves toward the camera', seed);
                if (!(s.rMin >= 0 && s.rMin < (p.kind === 'gear' ? gearRootR(p.teeth)*p.k : p.r))) fail('a flying piece has metal left', seed);
                if (s.rMin) ++cutSeen;
                // nothing stands in front of it anywhere it was sampled: checked here the plain way
                for (const r of [Math.max(s.rMin, AXLE_R*1.5), p.outerR*.5, p.outerR])
                for (const a of [s.a0, (s.a0 + s.a1)/2, s.a1])
                {
                    if (r < s.rMin) continue;
                    const x = p.x + r*Math.cos(a + 1.3), y = p.y + r*Math.sin(a + 1.3);
                    if (parts.some(q => q.alive && q.layer > p.layer && q.axle !== p.axle && covers(q, x, y)))
                        fail('a flying piece has nothing in front of it', seed);
                    if (underBand(x, y, p.layer)) fail('a flying piece is not under a band', seed);
                }
            }
            else ++dustSeen;
        }
        if (!whole || Math.abs(at - plan[0].a0 - 2*Math.PI) > 1e-9) fail('the sectors make one whole turn', seed);
        // a gear with another on its axle in front: its pieces are cut back to clear it, or are dust
        const above = parts.filter(q => q.axle === p.axle && q.layer > p.layer);
        if (above.length && plan.some(s => s.big && s.rMin < Math.max(...above.map(q => q.outerR))))
            fail('pieces are cut back clear of a gear in front on the same axle', seed);
        if (!above.length && plan.some(s => s.big && s.rMin)) fail('pieces are whole when nothing shares the axle in front', seed);
    }

    // a snapped band covers nothing
    for (const b of m.belts)
    {
        const snapped = generateMachine(seed), mx = (b.x1 + b.x2)/2, my = (b.y1 + b.y2)/2;
        const before = snapped.parts.some(q => q.layer > b.layer - 1 && Math.hypot(q.x - mx, q.y - my) < q.outerR);
        machineBreak(snapped, b.to, 1);
        if (!before && machineCoveredAt(snapped, mx, my, b.layer - 1)) fail('a snapped band covers nothing', seed);
    }

    // a broken part can not be picked again
    const target = parts.find(p => machinePick(m, p.x, p.y, 50, 0, 0, -1) === p.id);
    machineBreak(m, target.id, 1);
    if (machinePick(m, target.x, target.y, 50, 0, 0, -1) === target.id) fail('a broken part is not picked', seed);
    if (shatterPlan(m, target.id, 7, 0).length !== 6) fail('a plan can still be made for the part just broken', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(bandsSeen > 10, `bands come up (${bandsSeen})`);
check(coveredSeen > 50 && bigSeen > 500 && cutSeen > 50 && dustSeen > 200,
    `the cases all come up: covered ${coveredSeen}, flying ${bigSeen}, cut back ${cutSeen}, dust ${dustSeen}`);

done('pick');
