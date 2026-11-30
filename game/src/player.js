// The walker: a small box in the voxel grid with first-person look angles, gravity, jumping and
// one-block step-up. Movement resolves one axis at a time so a wall stops the walker without
// stealing the slide along it, and the fall check hands the "you fell" moment back to game.js,
// which ends the run there instead of dropping the walker back on the isle.
// The pose helpers are for staged screenshots and tests; normal play never calls them.
import { CRUMBLE, PLAYER } from './config.js';

const EPS = 1e-4;
const HALF = PLAYER.width / 2;
// Stop a hair short of straight up and down, so forward() never collapses to a zero-length vector.
const PITCH_LIMIT = Math.PI / 2 - 0.03;

export function createPlayer(world) {
  const body = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    onGround: false,
    yaw: 0,
    pitch: 0,
  };

  function spawn(point) {
    body.x = point.x;
    body.y = point.y;
    body.z = point.z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.onGround = false;
    body.pitch = 0;
  }

  function teleport(x, y, z) {
    body.x = x;
    body.y = y;
    body.z = z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
  }

  /** Point the camera at a world position (used to settle a repeatable staged frame). */
  function aimAt(x, y, z) {
    const dx = x - body.x;
    const dy = y - (body.y + PLAYER.eye);
    const dz = z - body.z;
    const flat = Math.hypot(dx, dz);
    body.yaw = Math.atan2(-dx, -dz);
    body.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, Math.atan2(dy, flat)));
  }

  function setPose(x, y, z, yaw, pitch) {
    teleport(x, y, z);
    body.yaw = yaw;
    body.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
  }

  /** Does the body's box overlap any solid voxel at this position? */
  function collides(x, y, z) {
    const minX = Math.floor(x - HALF + EPS);
    const maxX = Math.floor(x + HALF - EPS);
    const minY = Math.floor(y + EPS);
    const maxY = Math.floor(y + PLAYER.height - EPS);
    const minZ = Math.floor(z - HALF + EPS);
    const maxZ = Math.floor(z + HALF - EPS);
    for (let cy = minY; cy <= maxY; cy += 1) {
      for (let cz = minZ; cz <= maxZ; cz += 1) {
        for (let cx = minX; cx <= maxX; cx += 1) {
          if (world.solid(cx, cy, cz)) return true;
        }
      }
    }
    return false;
  }

  function look(dx, dy) {
    body.yaw -= dx * PLAYER.lookSpeed;
    body.pitch -= dy * PLAYER.lookSpeed;
    body.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, body.pitch));
  }

  /** A unit vector in the direction the camera is looking. */
  function forward() {
    const cosPitch = Math.cos(body.pitch);
    return {
      x: -Math.sin(body.yaw) * cosPitch,
      y: Math.sin(body.pitch),
      z: -Math.cos(body.yaw) * cosPitch,
    };
  }

  function eye() {
    return { x: body.x, y: body.y + PLAYER.eye, z: body.z };
  }

  function intersectsBlock(x, y, z) {
    const pad = 0.004;
    return (
      x + 1 > body.x - HALF + pad && x < body.x + HALF - pad &&
      y + 1 > body.y + pad && y < body.y + PLAYER.height - pad &&
      z + 1 > body.z - HALF + pad && z < body.z + HALF - pad
    );
  }

  /** Move on one horizontal axis, stepping up one block when the ground is level enough. */
  function moveAxis(axis, delta) {
    if (delta === 0) return;
    const nx = axis === 'x' ? body.x + delta : body.x;
    const nz = axis === 'z' ? body.z + delta : body.z;
    if (!collides(nx, body.y, nz)) {
      body.x = nx;
      body.z = nz;
      return;
    }
    const lifted = body.y + 1;
    if (body.onGround && !collides(nx, lifted, nz) && !collides(body.x, lifted, body.z)) {
      body.y = lifted;
      body.x = nx;
      body.z = nz;
      return;
    }
    if (axis === 'x') body.vx = 0;
    else body.vz = 0;
  }

  /**
   * One step of walking. `controls` is { forward, strafe, jump, sprint } with -1..1 axes.
   * Returns { fell } when the body has dropped past the island's rescue line.
   */
  function update(dt, controls) {
    const forwardAxis = Math.max(-1, Math.min(1, controls.forward || 0));
    const strafeAxis = Math.max(-1, Math.min(1, controls.strafe || 0));
    const length = Math.hypot(forwardAxis, strafeAxis) || 1;
    const speed = controls.sprint ? PLAYER.sprint : PLAYER.speed;
    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    const targetX = ((-sin * forwardAxis + cos * strafeAxis) / length) * speed;
    const targetZ = ((-cos * forwardAxis - sin * strafeAxis) / length) * speed;
    const grip = body.onGround ? 20 : 6;
    const blend = Math.min(1, dt * grip);
    body.vx += (targetX - body.vx) * blend;
    body.vz += (targetZ - body.vz) * blend;

    if (controls.jump && body.onGround) {
      body.vy = PLAYER.jump;
      body.onGround = false;
    }
    body.vy = Math.max(body.vy - PLAYER.gravity * dt, -40);

    moveAxis('x', body.vx * dt);
    moveAxis('z', body.vz * dt);

    body.onGround = false;
    const ny = body.y + body.vy * dt;
    if (!collides(body.x, ny, body.z)) {
      body.y = ny;
    } else {
      if (body.vy <= 0) {
        body.y = Math.floor(ny) + 1.001;
        body.onGround = true;
      } else {
        body.y = Math.floor(ny + PLAYER.height) - PLAYER.height - 0.001;
      }
      body.vy = 0;
    }

    // A block that appears inside the body (or a ledge that shifts under it) lifts it out.
    if (collides(body.x, body.y, body.z)) {
      for (let lift = 1; lift <= 3; lift += 1) {
        if (!collides(body.x, body.y + lift, body.z)) {
          body.y += lift;
          break;
        }
      }
    }

    return { fell: body.y < CRUMBLE.respawnY };
  }

  return { body, spawn, teleport, setPose, aimAt, look, forward, eye, intersectsBlock, update, collides };
}
