// The gear meshes: each one a closed solid cut from one piece, whole or as a sector of itself for the shatter.
import {loadBlock, check, done} from './block.mjs';

const {gearMeshData, gearOuterR, gearRootR, gearProfileRadius, GEAR_THICK, GEAR_BOSS, AXLE_R} = loadBlock('SIM');

function inspect(data, teeth, label, a0, a1)
{
    const {positions, normals, uvs, indices} = data, count = positions.length/3;
    check(count > 0 && indices.length > 0 && indices.length % 3 === 0, `${label}: triangles`);
    check(normals.length === count*3 && uvs.length === count*2, `${label}: a normal and a uv for every vertex`);
    check(count < 40000, `${label}: under 40,000 vertices (${count})`);
    let finite = true, inside = true, unit = true, inRange = true;
    for (const v of positions) if (!Number.isFinite(v)) finite = false;
    for (const v of uvs) if (!(v >= -1e-6 && v <= 1 + 1e-6)) finite = false;
    for (const i of indices) if (!(i >= 0 && i < count && i % 1 === 0)) inRange = false;
    for (let i = 0; i < count; ++i)
    {
        const x = positions[i*3], y = positions[i*3+1], z = positions[i*3+2];
        if (Math.hypot(x, y) > gearOuterR(teeth) + 1e-6 || Math.hypot(x, y) < AXLE_R - 1e-6 || z < -1e-9 || z > GEAR_THICK + GEAR_BOSS + 1e-9) inside = false;
        if (Math.abs(Math.hypot(normals[i*3], normals[i*3+1], normals[i*3+2]) - 1) > 1e-6) unit = false;
    }
    check(finite, `${label}: no NaN, uvs in the unit square`);
    check(inRange, `${label}: indices in range`);
    check(inside, `${label}: between the axle hole and the tips, as thick as a gear`);
    check(unit, `${label}: unit normals`);

    // closed: weld by position, then every edge is walked exactly once each way; and the faces point outward, so
    // the volume they enclose comes out positive
    const ids = new Map, key = i => [0, 1, 2].map(k => Math.round(positions[i*3+k]*1e6)).join();
    const weld = i => { const k = key(i); ids.has(k) || ids.set(k, ids.size); return ids.get(k); };
    const edges = new Map;
    let volume = 0, facing = true;
    for (let t = 0; t < indices.length; t += 3)
    {
        const tri = [indices[t], indices[t+1], indices[t+2]], w = tri.map(weld);
        if (w[0] === w[1] || w[1] === w[2] || w[2] === w[0]) continue;
        for (let k = 0; k < 3; ++k)
        {
            const e = w[k] + '>' + w[(k+1)%3];
            edges.set(e, (edges.get(e) || 0) + 1);
        }
        const p = tri.map(i => [positions[i*3], positions[i*3+1], positions[i*3+2]]);
        const u = [p[1][0]-p[0][0], p[1][1]-p[0][1], p[1][2]-p[0][2]], v = [p[2][0]-p[0][0], p[2][1]-p[0][1], p[2][2]-p[0][2]];
        const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
        volume += (p[0][0]*n[0] + p[0][1]*n[1] + p[0][2]*n[2])/6;
        // the stored normal agrees with the way the triangle is wound
        const i = tri[0];
        if (n[0]*normals[i*3] + n[1]*normals[i*3+1] + n[2]*normals[i*3+2] < -1e-12) facing = false;
    }
    let open = 0;
    for (const [e, n] of edges)
    {
        const [a, b] = e.split('>');
        if (n !== 1 || edges.get(b + '>' + a) !== 1) ++open;
    }
    check(open === 0, `${label}: a closed solid (${open} loose edges of ${edges.size})`);
    check(facing, `${label}: normals agree with the winding`);
    check(volume > 0, `${label}: faces point outward`);
    // no more metal than a full disc of the sector's angle, and a fair share of it
    const disc = (a1 - a0)/2*gearOuterR(teeth)**2*(GEAR_THICK + GEAR_BOSS);
    check(volume < disc && volume > disc*.2, `${label}: a believable amount of metal (${(volume/disc).toFixed(2)} of its disc)`);
    return volume;
}

for (const teeth of [12, 24, 72])
{
    const volumes = {};
    for (const style of ['solid', 'spokes', 'holes', 'crescent', 'barrel', 'petals', 'arches', 'ringholes', 'windows', 'comets'])
    {
        volumes[style] = inspect(gearMeshData(teeth, style), teeth, `${teeth} ${style}`, 0, 2*Math.PI);
        const sector = inspect(gearMeshData(teeth, style, 1, 2), teeth, `${teeth} ${style} sector`, 1, 2);
        // the pieces of a gear add up to the gear
        const rest = inspect(gearMeshData(teeth, style, 2, 1 + 2*Math.PI), teeth, `${teeth} ${style} rest`, 2, 1 + 2*Math.PI);
        check(Math.abs(sector + rest - volumes[style]) < volumes[style]*1e-3, `${teeth} ${style}: two sectors make the whole`);
    }
    if (teeth >= 24)
        check(volumes.spokes < volumes.solid*.9 && volumes.holes < volumes.solid*.97 && volumes.crescent < volumes.solid*.97,
            `${teeth}: the cut out styles have metal missing`);
    if (teeth >= 24)
        for (const style of ['petals', 'arches', 'ringholes', 'windows', 'comets'])
            check(volumes[style] < volumes.solid*.985, `${teeth} ${style}: metal is missing (${(volumes[style]/volumes.solid).toFixed(2)})`);
}

// relief: a hub stands proud of the rim, and on a wheel with room for it the web between them is sunk
check(GEAR_BOSS > 0 && GEAR_BOSS < .1, 'the hub boss is a small step');
for (const [teeth, style] of [[40, 'solid'], [40, 'spokes'], [72, 'holes']])
{
    const {positions} = gearMeshData(teeth, style);
    const levels = new Set;
    for (let i = 2; i < positions.length; i += 3) levels.add(Math.round(positions[i]*1e6)/1e6);
    check(levels.size >= 4 && levels.has(0) && levels.has(GEAR_THICK) && Math.max(...levels) > GEAR_THICK,
        `${teeth} ${style}: back, sunk web, rim, beveled lip and raised hub (${[...levels].sort().join(' ')})`);
}

// the teeth of the mesh are the teeth of the profile
const data = gearMeshData(30, 'solid');
let onProfile = true, tips = 0;
for (let i = 0; i < data.positions.length/3; ++i)
{
    const x = data.positions[i*3], y = data.positions[i*3+1], r = Math.hypot(x, y);
    if (r > gearRootR(30) - 1e-9 && r > gearProfileRadius(30, Math.atan2(y, x)) + 1e-6) onProfile = false;
    if (r > gearOuterR(30) - 1e-6) ++tips;
}
check(onProfile, 'no vertex stands outside the tooth profile');
check(tips >= 30*4, 'every tooth has its tip');

done('mesh');
