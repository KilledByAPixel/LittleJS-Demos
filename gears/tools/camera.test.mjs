// The live camera drifts off to the side and above, and stands back just far enough that the part of the plate the
// gears stand on stays in the window, whatever the window's shape.
import {loadBlock, check, done} from './block.mjs';

const {plateFitDistance, PLATE_W, PLATE_H} = loadBlock('SIM');
const half = Math.tan(.3), targetZ = .6;

for (const [name, aspect] of [['16:9', 16/9], ['4:3', 4/3], ['portrait 9:16', 9/16], ['wide 3:1', 3], ['square', 1]])
{
    let inFrame = true, tight = true, finite = true;
    for (const yaw of [-.06, 0, .1, .26])
    for (const pitch of [.03, .1, .17])
    {
        const d = plateFitDistance(yaw, pitch, aspect, half);
        if (!(d > 0 && Number.isFinite(d))) finite = false;
        // the camera's own axes, worked out here the long way
        const back = [Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch)];
        const rl = Math.hypot(back[2], back[0]), right = [back[2]/rl, 0, -back[0]/rl];
        const up = [back[1]*right[2] - back[2]*right[1], back[2]*right[0] - back[0]*right[2], back[0]*right[1] - back[1]*right[0]];
        let most = 0;
        for (const sx of [-1, 1])
        for (const sy of [-1, 1])
        {
            const v = [sx*PLATE_W/2, sy*PLATE_H/2, -targetZ], dot = a => v[0]*a[0] + v[1]*a[1] + v[2]*a[2];
            const depth = d - dot(back);
            most = Math.max(most, Math.abs(dot(right))/(half*aspect*depth), Math.abs(dot(up))/(half*depth));
            if (depth <= 0) inFrame = false;
        }
        if (most > 1 + 1e-9) inFrame = false;
        if (most < .999) tight = false;
    }
    check(finite && inFrame, `${name}: every corner of the plate is in the window all through the drift`);
    check(tight, `${name}: and it stands no further back than it needs to`);
}

done('camera');
