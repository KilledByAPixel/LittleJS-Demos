// Test helper: pulls one marked block out of the demo's inline script, // NAME BEGIN to // NAME END, and runs it in
// a sandbox, so the plain math parts of the page are tested in node without the engine.
//   const {cameraPathAt} = loadBlock('CAMERA', {vec3})
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function loadBlock(name, globals = {})
{
    const html = fs.readFileSync(path.join(here, '../index.html'), 'utf8');
    const a = html.indexOf(`// ${name} BEGIN`), b = html.indexOf(`// ${name} END`);
    if (a < 0 || b < a) throw new Error(`block ${name} not found`);
    const sandbox = {Math, Float32Array, Uint32Array, ...globals};
    vm.createContext(sandbox);
    // top level let/const stay in the script's scope, so the block hands back what it declared through a getter
    const block = html.slice(a, b);
    const names = [...block.matchAll(/^(?:function|class)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
    // every name a top level const or let declares, its declarators split on the commas outside brackets
    for (const m of block.matchAll(/^(?:const|let)\s+([^;]*)/gm))
    {
        const text = m[1];
        let depth = 0, start = 0;
        for (let i = 0; i <= text.length; ++i)
        {
            const c = text[i];
            if (c === '(' || c === '[' || c === '{') ++depth;
            else if (c === ')' || c === ']' || c === '}') --depth;
            else if (i === text.length || c === ',' && !depth)
            {
                const name = text.slice(start, i).match(/^\s*([A-Za-z_$][\w$]*)\s*(=|$)/);
                name && names.push(name[1]);
                start = i + 1;
            }
        }
    }
    vm.runInContext(block + `\n;globalThis.__block = {${[...new Set(names)].join(',')}};`, sandbox);
    return sandbox.__block;
}

// tiny assertion helpers that name what failed
let failures = 0;
export function check(ok, label)
{
    if (ok) return;
    ++failures;
    console.error('FAIL: ' + label);
}
export function done(name)
{
    if (failures) { console.error(`${name}: ${failures} failed`); process.exit(1); }
    console.log(`${name}: ok`);
}

// Is a mesh from the sim a closed solid? Welds its corners by position and walks every edge: each must be walked
// exactly once each way. Gives the count of edges that are not, the volume enclosed, which comes out positive when
// the faces point outward, and how high and wide the mesh stands.
export function meshClosed(data)
{
    const {positions, indices} = data, ids = new Map, edges = new Map;
    const weld = i =>
    {
        const k = [0, 1, 2].map(j => Math.round(positions[i*3+j]*1e6)).join();
        ids.has(k) || ids.set(k, ids.size);
        return ids.get(k);
    };
    let volume = 0, zMax = 0, rMax = 0;
    for (let i = 0; i < positions.length; i += 3)
        zMax = Math.max(zMax, positions[i+2]), rMax = Math.max(rMax, Math.hypot(positions[i], positions[i+1]));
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
        volume += (p[0][0]*(u[1]*v[2]-u[2]*v[1]) + p[0][1]*(u[2]*v[0]-u[0]*v[2]) + p[0][2]*(u[0]*v[1]-u[1]*v[0]))/6;
    }
    let open = 0;
    for (const [e, n] of edges)
    {
        const [a, b] = e.split('>');
        if (n !== 1 || edges.get(b + '>' + a) !== 1) ++open;
    }
    return {open, volume, zMax, rMax};
}
