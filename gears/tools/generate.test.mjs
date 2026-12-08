// The generator: every machine it makes is a tree of real connections from one drive, with nothing touching that
// should not, built in an order in which each part could be dropped in from the front. The clearance checks here
// are written out again on purpose, not borrowed from the generator.
import {loadBlock, check, done} from './block.mjs';

const sim = loadBlock('SIM');
const {generateMachine, layerZ, gearPitchR, gearOuterR, LAYER_COUNT, LAYER_GAP, GEAR_THICK, PLATE_W, PLATE_H,
    PART_CLEARANCE, AXLE_R, DRIVE_SPEED, TOOTH_RATE_MAX, PART_TARGET, TEETH_MIN, TEETH_MAX, LAYER_TEETH_MAX, PULLEY_LIP} = sim;

check(LAYER_COUNT === 4 && PLATE_W === 24 && PLATE_H === 13.5, 'four layers on a 24 by 13.5 plate');
check(layerZ(1) - layerZ(0) === LAYER_GAP && LAYER_GAP > GEAR_THICK, 'layers stand apart by more than a gear is thick');

const SEEDS = 300, STYLES = ['solid', 'spokes', 'holes', 'crescent', 'barrel', 'petals', 'arches', 'ringholes', 'windows', 'comets'];
const wrap = a => a - 2*Math.PI*Math.round(a/(2*Math.PI));
const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let total = 0, allLayers = 0, slowest = 0, accentTotal = 0, belted = 0, beltTotal = 0, idleBelts = 0;

for (let seed = 1; seed <= SEEDS; ++seed)
{
    const start = Date.now();
    const m = generateMachine(seed);
    slowest = Math.max(slowest, Date.now() - start);
    const {parts, axles} = m;
    total += parts.length;
    if (parts.length < 25) fail('at least 25 parts', seed);
    if (parts.length > PART_TARGET) fail('no more than the target', seed);
    if (m.seed !== seed || !m.belts || m.groups.length !== 1) fail('the machine carries its seed, belts and one group', seed);

    let accented = 0;
    const layers = new Set(parts.map(p => p.layer));
    if (layers.size === LAYER_COUNT) ++allLayers;

    // the tree
    // two to four motors, built first, each the root of its own section; every part is in its parent's section,
    // so no mesh, axle or belt ever joins two sections
    const motors = parts.filter(p => p.parent === -1);
    if (motors.length < 2 || motors.length > 4 || motors.some((p, i) => p.id !== i || p.link !== 'drive' || !p.motor || p.section !== i))
        fail('two to four motors, parts 0 up, one a section', seed);
    if (m.sections?.length !== motors.length) fail('a section for every motor', seed);
    for (const p of parts)
        if (p.parent >= 0 && p.section !== parts[p.parent].section) fail('every part is in its parent section', seed);
    for (const p of parts)
    {
        if (p.id !== parts.indexOf(p) || !p.alive || p.group !== 0) fail('ids are indexes, parts start alive in group 0', seed);
        const axle = axles[p.axle];
        // a planet travels round its sun, so it stands on no axle of its own
        if (p.kind !== 'planet' && p.kind !== 'conrod' && (!axle || axle.x !== p.x || axle.y !== p.y || axle.topLayer < p.layer)) fail('every part stands on its axle', seed);
        if (Math.abs(p.x) + p.outerR > PLATE_W/2 || Math.abs(p.y) + p.outerR > PLATE_H/2) fail('inside the plate', seed);
        if (!(p.layer >= 0 && p.layer < LAYER_COUNT)) fail('a real layer', seed);
        if (Math.abs(p.ratio) < .05 || Math.abs(p.ratio) > 12) fail('no part looks stuck or spins wildly', seed);
        if (p.parent >= p.id) fail('a parent is built before its child', seed);
        if (p.kind === 'pulley')
        {
            // a pulley: a smooth wheel, on a gear's axle to take the drive off it, or at the far end of a belt
            const q = parts[p.parent];
            if (p.teeth !== 0 || !(p.r > .2) || Math.abs(p.outerR - p.r - PULLEY_LIP) > 1e-12) fail('a pulley has a seat and a lip', seed);
            if (p.link === 'axle' ? p.axle !== q.axle || p.ratio !== q.ratio :
                p.link !== 'belt' || q.kind !== 'pulley' || q.layer !== p.layer || Math.abs(p.ratio - q.ratio*q.r/p.r) > 1e-9)
                fail('a belt turns its pulleys the same way, in the ratio of their sizes', seed);
            continue;
        }
        if (['escape', 'fork', 'balance', 'genevaDriver', 'genevaStar', 'ringGear', 'planet', 'carrier', 'crank', 'conrod', 'slider', 'guide', 'ratchet', 'pawl', 'fly'].includes(p.kind)) continue; // their own tests look at these
        if (p.kind !== 'gear') { fail('a known kind', seed); continue; }
        if (!(p.teeth >= TEETH_MIN && p.teeth <= TEETH_MAX && p.teeth % 1 === 0)) fail('whole tooth counts in range', seed);
        if (p.k !== (p.setOf >= 0 ? 1 : m.sections[p.section].k)) fail('a gear has the tooth size of its section', seed);
        if (Math.abs(p.r - gearPitchR(p.teeth)*p.k) > 1e-12 || Math.abs(p.outerR - gearOuterR(p.teeth)*p.k) > 1e-12)
            fail('radii follow tooth counts and size', seed);
        if (!STYLES.includes(p.style)) fail('a known style', seed);
        // accents: a few wheels are engraved or filled with enamel, never the small pinions
        if (!['none', 'engraved', 'enamel'].includes(p.accent)) fail('a known accent', seed);
        if (p.accent !== 'none' && p.teeth < 28) fail('only wheels carry an accent', seed);
        if (p.accent === 'enamel' ? !(p.tone >= 0 && p.tone < 3 && p.tone % 1 === 0) : p.tone !== 0) fail('enamel comes in three tones', seed);
        if (p.accent !== 'none') ++accented;
        // the upper layers stay light, so the layers under them show through: no wide wheels, no big blank discs
        if (p.teeth*p.k > LAYER_TEETH_MAX[p.layer] + 1e-9 || p.teeth > TEETH_MAX) fail('wheels get smaller toward the front', seed);
        if (p.layer && p.teeth >= 22 && p.style === 'solid') fail('no big solid wheel hides the layers under it', seed);
        if (p.teeth*Math.abs(p.ratio)*DRIVE_SPEED/(2*Math.PI) > TOOTH_RATE_MAX + 1e-9) fail('no gear strobes', seed);
        if (p.parent === -1)
        {
            if (Math.abs(p.ratio) < .6 || Math.abs(p.ratio) > 1.3 || p.ratio !== m.sections[p.section].speed) fail('a motor turns at its section speed', seed);
            continue;
        }
        const q = parts[p.parent];
        if (p.link === 'mesh')
        {
            const d = Math.hypot(p.x - q.x, p.y - q.y), alpha = Math.atan2(p.y - q.y, p.x - q.x);
            if (p.layer !== q.layer || Math.abs(d - p.r - q.r) > 1e-9) fail('meshing gears sit at pitch distance on one layer', seed);
            if (p.k !== q.k) fail('meshing gears have teeth of one size', seed);
            if (Math.abs(wrap(alpha - p.alpha)) > 1e-9) fail('alpha points from parent to child', seed);
            if (Math.abs(p.ratio + q.ratio*q.teeth/p.teeth) > 1e-9) fail('mesh ratio is minus the tooth ratio', seed);
            if (Math.abs(wrap((q.phase - alpha)*q.teeth + (p.phase - alpha - Math.PI)*p.teeth - Math.PI)) > 1e-6)
                fail('meshing teeth are seated in gaps', seed);
        }
        else if (p.link === 'axle')
        {
            if (p.axle !== q.axle || p.x !== q.x || p.y !== q.y || p.layer === q.layer) fail('axle mates share an axle', seed);
            if (p.ratio !== q.ratio) fail('axle mates turn together', seed);
        }
        else fail('a known link', seed);
    }

    if (accented > parts.length*.3) fail('accents stay under 30% of a machine', seed);
    accentTotal += accented;

    // nothing touches that should not. The three parts of an escapement are one assembly: the fork reaches in among
    // the escape wheel's teeth and passes under the balance wheel, so they are let off each other's circles
    const assembly = p => p.setOf >= 0 ? p.setOf : p.kind === 'escape' ? p.id : p.link === 'escapement' ? p.parent : -1 - p.id;
    for (const p of parts)
    for (const q of parts)
    {
        if (q.id >= p.id || assembly(p) === assembly(q)) continue;
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        const meshed = p.link === 'mesh' && p.parent === q.id;
        if (p.layer === q.layer && !meshed && d < p.outerR + q.outerR + PART_CLEARANCE - 1e-9) fail('parts on a layer keep clear', seed);
        // q was built first: if it stands in front of p, p could not have been dropped in
        if (q.layer > p.layer && d < p.outerR + q.outerR) fail('nothing is built under an earlier part', seed);
    }
    for (const a of axles)
    for (const p of parts)
        if (p.axle !== a.id && p.layer <= a.topLayer && Math.hypot(p.x - a.x, p.y - a.y) < p.outerR + AXLE_R + PART_CLEARANCE - 1e-9 &&
            assembly(p) !== assembly(parts.find(q => q.axle === a.id && q.layer === a.topLayer)))
            fail('axles pass clear of every gear on their way up', seed);
    for (const a of axles)
        if (a.topLayer !== Math.max(...parts.filter(p => p.axle === a.id).map(p => p.layer))) fail('an axle ends at its top gear', seed);

    // belts: each joins two living pulleys on one layer, and nothing stands in the band's way. The band's region is
    // the hull of the two pulleys; a point is inside it when it is nearer the line between their centres than the
    // hull is wide there.
    for (const b of m.belts)
    {
        const p1 = parts[b.from], p2 = parts[b.to];
        if (!p1 || !p2 || p1.kind !== 'pulley' || p2.kind !== 'pulley' || p2.parent !== p1.id || p2.link !== 'belt' || p1.layer !== p2.layer || b.layer !== p1.layer)
            { fail('a belt joins a driving pulley to the one it drives', seed); continue; }
        ++beltTotal;
        const dx = p2.x - p1.x, dy = p2.y - p1.y, lengthSq = dx*dx + dy*dy;
        if (Math.sqrt(lengthSq) < p1.outerR + p2.outerR) fail('belted pulleys stand apart', seed);
        const reach = (x, y) => // how far a point is outside the hull, negative inside
        {
            const t = Math.min(Math.max(((x - p1.x)*dx + (y - p1.y)*dy)/lengthSq, 0), 1);
            return Math.hypot(x - p1.x - dx*t, y - p1.y - dy*t) - (p1.outerR + (p2.outerR - p1.outerR)*t);
        };
        for (const q of parts)
        {
            if (q.id === p1.id || q.id === p2.id) continue;
            if (q.layer === b.layer && reach(q.x, q.y) < q.outerR) fail('nothing on the layer of a belt touches the band', seed);
            if (q.layer > b.layer && q.id < p2.id && reach(q.x, q.y) < q.outerR) fail('a belt is not put on under an earlier part', seed);
        }
        for (const a of axles)
            if (a.id !== p1.axle && a.id !== p2.axle && a.topLayer >= b.layer && reach(a.x, a.y) < AXLE_R) fail('no axle passes through a band', seed);
        if (!parts.some(q => q.parent === p2.id)) ++idleBelts;
    }
    if (m.belts.length) ++belted;
    if (m.belts.length > 2) fail('two belts at most', seed);

    if (seed <= 3 && JSON.stringify(generateMachine(seed)) !== JSON.stringify(m)) fail('the same seed builds the same machine', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}${fails[label].length > 6 ? '...' : ''}, ${fails[label].length} in all)`);

check(JSON.stringify(generateMachine(1).parts) !== JSON.stringify(generateMachine(2).parts), 'different seeds build different machines');
check(accentTotal/SEEDS >= 3, `a machine has a handful of accented wheels (${(accentTotal/SEEDS).toFixed(1)})`);
check(belted >= SEEDS/2, `at least half the machines have a belt (${belted}/${SEEDS})`);
check(idleBelts <= beltTotal*.25, `most belts drive something on (${beltTotal - idleBelts}/${beltTotal})`);
check(total/SEEDS >= 55, `machines average at least 55 parts (${(total/SEEDS).toFixed(1)})`);
check(allLayers >= SEEDS*.9, `all four layers are used in at least 90% of machines (${allLayers}/${SEEDS})`);
check(slowest < 200, `the slowest machine took under 200 ms (${slowest} ms)`);
check(generateMachine(9, 30).parts.length <= 30, 'a smaller target gives a smaller machine');

done('generate');
