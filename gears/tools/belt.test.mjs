// Belts: the path a band takes round two pulleys, and the pulleys' own meshes.
import {loadBlock, check, done} from './block.mjs';

const {beltPath, beltAt, pulleyMeshData, generateMachine, segmentDistance, GEAR_THICK, GEAR_BOSS, AXLE_R, PULLEY_LIP} = loadBlock('SIM');

// three paths worked out by hand: two arcs and two straight runs
const TWO_PI = 2*Math.PI;
for (const [r1, r2, d, expected] of [[1, 1, 4, TWO_PI + 8], [2, 1, 5, 19.625453], [1, 2, 5, 19.625453]])
{
    const path = beltPath(r1, r2, 1, 2, 1 + d*Math.cos(.7), 2 + d*Math.sin(.7));
    check(Math.abs(path.length - expected) < 1e-5, `a belt round ${r1} and ${r2}, ${d} apart, is ${expected} long (${path.length.toFixed(6)})`);
    const beta = Math.acos((r1 - r2)/d);
    check(Math.abs(path.length - (2*Math.sqrt(d*d - (r1 - r2)**2) + r1*(TWO_PI - 2*beta) + r2*2*beta)) < 1e-9, 'which is two runs and two arcs');

    // walking the path: it closes, it moves at one unit per unit, and every point is on a pulley or a straight run
    let steady = true, onPath = true, turns = true, on1 = 0, on2 = 0;
    const cx2 = 1 + d*Math.cos(.7), cy2 = 2 + d*Math.sin(.7), steps = 4000;
    for (let k = 0; k < steps; ++k)
    {
        const s = path.length*k/steps, [x, y, heading] = beltAt(path, s), [nx, ny] = beltAt(path, s + path.length/steps);
        if (Math.abs(Math.hypot(nx - x, ny - y) - path.length/steps) > 1e-4) steady = false;
        const d1 = Math.hypot(x - 1, y - 2), d2 = Math.hypot(x - cx2, y - cy2);
        if (Math.abs(d1 - r1) < 1e-9) ++on1; else if (Math.abs(d2 - r2) < 1e-9) ++on2;
        if (d1 < r1 - 1e-9 || d2 < r2 - 1e-9) onPath = false;
        // the heading is the way it is going
        if (Math.abs(Math.cos(heading)*(nx - x) + Math.sin(heading)*(ny - y) - path.length/steps) > 1e-3) turns = false;
    }
    check(steady, 'the band moves evenly along its path, and the path closes');
    check(onPath && on1 > 100 && on2 > 100, 'it wraps both pulleys and never cuts inside one');
    check(turns, 'its heading is its direction of travel');
    const [x0, y0] = beltAt(path, 0), [x1, y1] = beltAt(path, path.length), [xm, ym] = beltAt(path, -path.length/3), [xp, yp] = beltAt(path, path.length*2/3);
    check(Math.hypot(x1 - x0, y1 - y0) < 1e-9 && Math.hypot(xm - xp, ym - yp) < 1e-9, 'the path wraps round, backwards too');
    // counter clockwise round the first pulley, as a pulley turning counter clockwise carries it
    const [ax, ay] = beltAt(path, .01);
    check((x0 - 1)*(ay - 2) - (y0 - 2)*(ax - 1) > 0, 'it runs counter clockwise round the driver');
    check(path.points.length > 12 && path.points.every(p => p.length === 3 && p.every(Number.isFinite)), 'points to draw the band through');
}

// a pulley's mesh: a closed solid like a gear's, with a flange at the back and the belt's seat in front of it
function closed(data)
{
    const {positions, indices} = data, ids = new Map, edges = new Map;
    const weld = i => { const k = [0, 1, 2].map(j => Math.round(positions[i*3+j]*1e6)).join(); ids.has(k) || ids.set(k, ids.size); return ids.get(k); };
    let volume = 0;
    for (let t = 0; t < indices.length; t += 3)
    {
        const tri = [indices[t], indices[t+1], indices[t+2]], w = tri.map(weld);
        if (w[0] === w[1] || w[1] === w[2] || w[2] === w[0]) continue;
        for (let k = 0; k < 3; ++k) edges.set(w[k] + '>' + w[(k+1)%3], (edges.get(w[k] + '>' + w[(k+1)%3]) || 0) + 1);
        const p = tri.map(i => [positions[i*3], positions[i*3+1], positions[i*3+2]]);
        const u = [p[1][0]-p[0][0], p[1][1]-p[0][1], p[1][2]-p[0][2]], v = [p[2][0]-p[0][0], p[2][1]-p[0][1], p[2][2]-p[0][2]];
        volume += (p[0][0]*(u[1]*v[2]-u[2]*v[1]) + p[0][1]*(u[2]*v[0]-u[0]*v[2]) + p[0][2]*(u[0]*v[1]-u[1]*v[0]))/6;
    }
    let open = 0;
    for (const [e, n] of edges)
    {
        const [a, b] = e.split('>');
        if (n !== 1 || edges.get(b + '>' + a) !== 1) ++open;
    }
    return {open, volume};
}
for (const r of [.3, .55, 1.1])
for (const [a0, a1] of [[0, TWO_PI], [1, 2.4]])
{
    const data = pulleyMeshData(r, a0, a1), {open, volume} = closed(data), {positions} = data;
    let inside = true, seat = 0, flange = 0;
    for (let i = 0; i < positions.length; i += 3)
    {
        const radius = Math.hypot(positions[i], positions[i+1]), z = positions[i+2];
        if (radius > r + PULLEY_LIP + 1e-9 || radius < AXLE_R - 1e-9 || z < -1e-9 || z > GEAR_THICK + GEAR_BOSS + 1e-9) inside = false;
        if (Math.abs(radius - r) < 1e-9 && Math.abs(z - GEAR_THICK) < 1e-9) ++seat;
        if (Math.abs(radius - r - PULLEY_LIP) < 1e-9) ++flange;
        // nothing stands out past the seat in front of the flange: the belt can be slid on from the front
        if (radius > r + 1e-9 && z > GEAR_THICK*.5) inside = false;
    }
    check(open === 0 && volume > 0, `pulley ${r} ${a1 - a0 > 6 ? 'whole' : 'sector'}: a closed solid (${open} loose edges)`);
    check(inside && seat > 8 && flange > 8, `pulley ${r}: a seat for the belt with a flange behind it and nothing in front`);
}

// no band runs through the circle a Geneva pin sweeps on its layer (seeds 2354 and 2695 once had one)
let crossings = [], pairs = 0;
for (let seed = 1; seed <= 3000; ++seed)
{
    const m = generateMachine(seed);
    for (const q of m.parts) if (q.reach) for (const b of m.belts)
        if (b.layer === q.reach.layer && ++pairs && segmentDistance(q.x, q.y, b.x1, b.y1, b.x2, b.y2) < q.reach.r + b.reach) crossings.push(seed);
}
check(!crossings.length && pairs > 50, `no band crosses a Geneva pin's sweep (${pairs} on one layer, crossings in seeds ${crossings.slice(0, 6).join(', ') || 'none'})`);

done('belt');
