// The fan fly: on top of a fast axle, its vanes standing out no further than the gap to the next layer, and nothing
// built in front of it, so it whirls in the open and leaves toward the camera whole.
import {loadBlock, check, done, meshClosed} from './block.mjs';

const {generateMachine, flyMeshData, FLY_R, FLY_HEIGHT, LAYER_GAP} = loadBlock('SIM');

const fails = {};
const fail = (label, seed) => (fails[label] ||= []).push(seed);
let flies = 0;
for (let seed = 1; seed <= 60; ++seed)
{
    const m = generateMachine(seed), fly = m.parts.find(p => p.kind === 'fly');
    if (!fly) continue;
    ++flies;
    const q = m.parts[fly.parent];
    if (fly.link !== 'axle' || fly.axle !== q.axle || fly.ratio !== q.ratio || m.axles[fly.axle].topLayer !== fly.layer) fail('it rides the top of its gear\'s axle', seed);
    if (Math.abs(fly.ratio) < 1.4) fail('it turns fast', seed);
    for (const p of m.parts)
        if (p.layer > fly.layer && Math.hypot(p.x - fly.x, p.y - fly.y) < p.outerR + FLY_R) fail('nothing stands in front of it', seed);
}
for (const label in fails)
    check(false, `${label} (seeds ${fails[label].slice(0, 6).join(', ')}, ${fails[label].length} in all)`);
check(flies >= 40, `fan flies come up (${flies} of 60)`);
check(FLY_HEIGHT + .03 < LAYER_GAP, 'its vanes stand out less than the gap to the next layer');
const {open, volume} = meshClosed(flyMeshData());
check(open === 0 && volume > 0, `the fly is closed solids (${open} loose edges)`);

done('fly');
