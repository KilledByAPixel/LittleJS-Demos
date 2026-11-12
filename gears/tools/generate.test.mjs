// The generator: every machine it makes is a tree of real connections from one drive, with nothing touching that
// should not, built in an order in which each part could be dropped in from the front. The clearance checks here
// are written out again on purpose, not borrowed from the generator.
import {loadBlock, check, done} from './block.mjs';

const sim = loadBlock('SIM');
const {generateMachine, layerZ, gearPitchR, gearOuterR, LAYER_COUNT, LAYER_GAP, GEAR_THICK, PLATE_W, PLATE_H,
    PART_CLEARANCE, AXLE_R, DRIVE_SPEED, TOOTH_RATE_MAX, PART_TARGET, TEETH_MIN, TEETH_MAX, LAYER_TEETH_MAX} = sim;

check(LAYER_COUNT === 4 && PLATE_W === 24 && PLATE_H === 13.5, 'four layers on a 24 by 13.5 plate');
check(layerZ(1) - layerZ(0) === LAYER_GAP && LAYER_GAP > GEAR_THICK, 'layers stand apart by more than a gear is thick');

const SEEDS = 300, STYLES = ['solid', 'spokes', 'holes', 'crescent'];
const wrap = a => a - 2*Math.PI*Math.round(a/(2*Math.PI));
const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let total = 0, allLayers = 0, slowest = 0, accentTotal = 0;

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
    if (parts.filter(p => p.parent === -1).length !== 1 || parts[0].parent !== -1 || parts[0].link !== 'drive')
        fail('one drive, and it is part 0', seed);
    for (const p of parts)
    {
        if (p.id !== parts.indexOf(p) || !p.alive || p.group !== 0) fail('ids are indexes, parts start alive in group 0', seed);
        if (p.kind !== 'gear') continue;
        if (!(p.teeth >= TEETH_MIN && p.teeth <= TEETH_MAX && p.teeth % 1 === 0)) fail('whole tooth counts in range', seed);
        if (Math.abs(p.r - gearPitchR(p.teeth)) > 1e-12 || Math.abs(p.outerR - gearOuterR(p.teeth)) > 1e-12)
            fail('radii follow tooth counts', seed);
        if (!STYLES.includes(p.style)) fail('a known style', seed);
        // accents: a few wheels are engraved or filled with enamel, never the small pinions
        if (!['none', 'engraved', 'enamel'].includes(p.accent)) fail('a known accent', seed);
        if (p.accent !== 'none' && p.teeth < 28) fail('only wheels carry an accent', seed);
        if (p.accent === 'enamel' ? !(p.tone >= 0 && p.tone < 3 && p.tone % 1 === 0) : p.tone !== 0) fail('enamel comes in three tones', seed);
        if (p.accent !== 'none') ++accented;
        // the upper layers stay light, so the layers under them show through: no wide wheels, no big blank discs
        if (p.teeth > LAYER_TEETH_MAX[p.layer]) fail('wheels get smaller toward the front', seed);
        if (p.layer && p.teeth >= 22 && p.style === 'solid') fail('no big solid wheel hides the layers under it', seed);
        if (!(p.layer >= 0 && p.layer < LAYER_COUNT)) fail('a real layer', seed);
        const axle = axles[p.axle];
        if (!axle || axle.x !== p.x || axle.y !== p.y || axle.topLayer < p.layer) fail('every part stands on its axle', seed);
        if (Math.abs(p.x) + p.outerR > PLATE_W/2 || Math.abs(p.y) + p.outerR > PLATE_H/2) fail('inside the plate', seed);
        if (p.teeth*Math.abs(p.ratio)*DRIVE_SPEED/(2*Math.PI) > TOOTH_RATE_MAX + 1e-9) fail('no gear strobes', seed);
        if (Math.abs(p.ratio) < .05) fail('no gear looks stuck', seed);
        if (p.parent === -1) { if (p.ratio !== 1) fail('the drive turns at the drive speed', seed); continue; }
        const q = parts[p.parent];
        if (!(p.parent < p.id)) { fail('a parent is built before its child', seed); continue; }
        if (p.link === 'mesh')
        {
            const d = Math.hypot(p.x - q.x, p.y - q.y), alpha = Math.atan2(p.y - q.y, p.x - q.x);
            if (p.layer !== q.layer || Math.abs(d - p.r - q.r) > 1e-9) fail('meshing gears sit at pitch distance on one layer', seed);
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

    // nothing touches that should not
    for (const p of parts)
    for (const q of parts)
    {
        if (q.id >= p.id) continue;
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        const meshed = p.link === 'mesh' && p.parent === q.id;
        if (p.layer === q.layer && !meshed && d < p.outerR + q.outerR + PART_CLEARANCE - 1e-9) fail('parts on a layer keep clear', seed);
        // q was built first: if it stands in front of p, p could not have been dropped in
        if (q.layer > p.layer && d < p.outerR + q.outerR) fail('nothing is built under an earlier part', seed);
    }
    for (const a of axles)
    for (const p of parts)
        if (p.axle !== a.id && p.layer <= a.topLayer && Math.hypot(p.x - a.x, p.y - a.y) < p.outerR + AXLE_R + PART_CLEARANCE - 1e-9)
            fail('axles pass clear of every gear on their way up', seed);
    for (const a of axles)
        if (a.topLayer !== Math.max(...parts.filter(p => p.axle === a.id).map(p => p.layer))) fail('an axle ends at its top gear', seed);

    if (seed <= 3 && JSON.stringify(generateMachine(seed)) !== JSON.stringify(m)) fail('the same seed builds the same machine', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}${fails[label].length > 6 ? '...' : ''}, ${fails[label].length} in all)`);

check(JSON.stringify(generateMachine(1).parts) !== JSON.stringify(generateMachine(2).parts), 'different seeds build different machines');
check(accentTotal/SEEDS >= 4, `a machine has a handful of accented wheels (${(accentTotal/SEEDS).toFixed(1)})`);
check(total/SEEDS >= 55, `machines average at least 55 parts (${(total/SEEDS).toFixed(1)})`);
check(allLayers >= SEEDS*.9, `all four layers are used in at least 90% of machines (${allLayers}/${SEEDS})`);
check(slowest < 200, `the slowest machine took under 200 ms (${slowest} ms)`);
check(generateMachine(9, 30).parts.length <= 30, 'a smaller target gives a smaller machine');

done('generate');
