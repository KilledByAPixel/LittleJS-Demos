// The cinematic: a camera path with no jumps that stays in front of the plate, a break that takes a fair share of
// the machine with it, and a script that plays out the same way every time.
import {loadBlock, check, done} from './block.mjs';

const sim = loadBlock('SIM');
const {cinematicChain, generateMachine, cinematicBreakTarget, machineSubtree, machineCoveredAt, machineBreak, machineAngle, assemblySchedule,
    layerZ, LAYER_COUNT, DISMANTLE_TIME, DROP_TIME} = sim;
const {cineCameraAt, cineAnchors, CINE_LENGTH, CINE_SEED_A, CINE_SEED_B, CINE_BREAK_AT, CINE_CHAIN, CINE_REROLL_AT, CINE_ASSEMBLE, CINE_END_CARD,
    CINE_THEME_A, CINE_THEME_B}
    = loadBlock('CINE', sim);

check(CINE_LENGTH === 30 && CINE_BREAK_AT < CINE_CHAIN[0] && CINE_CHAIN[2] < CINE_REROLL_AT && CINE_ASSEMBLE === 6, '30 seconds: a break, a chain of three, then a new machine built over 6');
check(CINE_THEME_A !== CINE_THEME_B, 'the two machines are in two different themes');
check(CINE_REROLL_AT + DISMANTLE_TIME + DROP_TIME + CINE_ASSEMBLE < CINE_END_CARD, 'the new machine is whole before the end card');

const a = generateMachine(CINE_SEED_A), b = generateMachine(CINE_SEED_B);
const target = cinematicBreakTarget(a), part = a.parts[target];
check(a.parts.some(p => p.kind === 'ringGear'), 'the film opens on a planetary set');
check(part && part.motor, 'the film breaks a motor');
const chain = cinematicChain(a, target);
check(chain.length === 3 && chain.every(id => machineSubtree(a, target).includes(id) && !machineCoveredAt(a, a.parts[id].x, a.parts[id].y, a.parts[id].layer)),
    'three gears the motor drove, with nothing in front of them, burst after it');
check(a.belts.length > 0 || b.belts.length > 0, 'a belt is in the film');

// the break
check(part && part.alive && part.kind === 'gear', 'the break target is a gear');
const share = (machineSubtree(a, target).length + 1)/a.parts.length;
check(share >= .25 && share <= .55, `breaking it stops between a quarter and 55% of the machine (${(share*100).toFixed(0)}%)`);
check(!machineCoveredAt(a, part.x, part.y, part.layer), 'nothing stands in front of it');
check(cinematicBreakTarget(generateMachine(CINE_SEED_A)) === target, 'the same target every time');
// and on any machine it gives a living gear
let always = true;
for (let seed = 1; seed <= 60; ++seed)
{
    const m = generateMachine(seed), p = m.parts[cinematicBreakTarget(m)];
    if (!p || p.kind !== 'gear') always = false;
}
check(always, 'every machine has something to break');

// the camera
const anchors = cineAnchors(a, b, 21.2);
let smooth = true, inFront = true, finite = true, worst = 0, looksAtPlate = true;
let last = cineCameraAt(0, anchors);
for (let frame = 1; frame <= CINE_LENGTH*60; ++frame)
{
    const c = cineCameraAt(frame/60, anchors);
    for (const v of [c.x, c.y, c.z, c.tx, c.ty, c.tz]) if (!Number.isFinite(v)) finite = false;
    const step = Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z), turn = Math.hypot(c.tx - last.tx, c.ty - last.ty, c.tz - last.tz);
    worst = Math.max(worst, step, turn);
    if (step > .5 || turn > .5) smooth = false;
    if (c.z < layerZ(LAYER_COUNT) + 2) inFront = false;
    if (Math.abs(c.tx) > 13 || Math.abs(c.ty) > 8 || Math.abs(c.tz) > 2) looksAtPlate = false;
    last = c;
}
check(finite && smooth, `the camera never jumps (most it moves in a frame: ${worst.toFixed(3)})`);
check(inFront, 'it stays well in front of the gears');
check(looksAtPlate, 'it is always looking at the plate');
const end = cineCameraAt(CINE_LENGTH, anchors);
check(end.z > 19, 'it ends pulled back to the whole machine');
// at the break it is looking at what breaks
const atBreak = cineCameraAt(CINE_BREAK_AT, anchors);
check(Math.hypot(atBreak.tx - part.x, atBreak.ty - part.y) < 1.5, 'at the break it is looking at the gear that breaks');

// the script plays out the same way twice
function play()
{
    const first = generateMachine(CINE_SEED_A);
    machineBreak(first, cinematicBreakTarget(first), CINE_BREAK_AT);
    const at16 = first.parts.map(p => machineAngle(first, p.id, 16));
    const second = generateMachine(CINE_SEED_B);
    const born = assemblySchedule(second, CINE_REROLL_AT + DISMANTLE_TIME + DROP_TIME, CINE_ASSEMBLE);
    for (const p of second.parts) p.bornAt = born[p.id];
    return JSON.stringify([at16, second.parts.map(p => machineAngle(second, p.id, 29))]);
}
check(play() === play(), 'two runs of the script give the same angles at 16 and 29 seconds');

done('cine');
