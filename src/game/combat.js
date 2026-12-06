// Hit resolution. Aiming is a yaw plus one of three vertical states; every target
// decides which of its body zones that combination can reach at that distance.
import * as THREE from 'three';
import { angleDiff, lerp, clamp } from '../core/util.js';

export function targetsOf(game) {
  const list = game.enemies.filter((e) => e.targetable);
  if (game.boss?.targetable) list.push(game.boss);
  return list;
}

function candidates(game, p, aim, def) {
  const out = [];
  for (const e of targetsOf(game)) {
    const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
    const ang = angleDiff(p.yaw, Math.atan2(dx, dz));
    if (def.melee) {
      if (d > def.range + e.radius || (Math.abs(ang) > def.arc && d > e.radius + 0.25)) continue;
    } else {
      if (d > def.range + e.radius) continue;
      if (def.spread) { if (Math.abs(ang) > def.spread + Math.atan2(e.radius * 0.7, Math.max(d, 0.5))) continue; }
      else if (Math.cos(ang) <= 0 || Math.abs(Math.sin(ang) * d) > e.radius + 0.15) continue;
    }
    if (d > 0.9 && !e.fixed && !game.room.collision.sightClear(p.x, p.z, e.x, e.z)) continue;
    const zone = e.hitTest(aim, d, def);
    if (zone) out.push({ e, d, ang, zone });
  }
  return out.sort((a, b) => a.d - b.d);
}

function apply(game, p, q, dmg, weapon, headKill = false) {
  const dir = new THREE.Vector3(q.e.x - p.x, 0, q.e.z - p.z).normalize();
  q.e.takeHit({ dmg, zone: q.zone, dir, dist: q.d, weapon, headKill, from: p });
}

export function fireGun(game, p, def, aim) {
  const list = candidates(game, p, aim, def);
  const weapon = game.state.equipped;
  if (!list.length) {
    // the round goes somewhere: kick up the floor, or the far wall
    const dist = aim < 0 ? 1.9 : 6;
    const x = p.x + Math.sin(p.yaw) * dist, z = p.z + Math.cos(p.yaw) * dist;
    if (aim < 0 && !game.room.collision.blocked(x, z, 0.05)) { game.fx.sparks(new THREE.Vector3(x, p.y + 0.04, z), 7); game.fx.smoke(new THREE.Vector3(x, p.y + 0.06, z), 2, { size: 0.09 }); }
    return false;
  }
  game.state.stats.hits++;
  const hits = def.spread ? list.slice(0, 4) : list.slice(0, def.pierce || 1);
  hits.forEach((q, i) => {
    let dmg = def.dmg * q.zone.mult;
    if (def.spread) dmg *= lerp(1, 0.3, clamp((q.d - 2.4) / (def.range - 2.4)));
    else if (def.pierce) dmg *= 1 - i * 0.28;
    let headKill = false;
    if (q.zone.head && q.e.canBeBeheaded) {
      if (weapon === 'magnum') headKill = true;
      else if (def.spread) headKill = q.d < 2.8;
      else if (weapon === 'pistol') headKill = q.d < 2.2 && Math.random() < 0.16;
    }
    apply(game, p, q, dmg, weapon, headKill);
  });
  return true;
}

export function swingMelee(game, p, def, aim) {
  const list = candidates(game, p, aim, def);
  if (!list.length) return false;
  apply(game, p, list[0], def.dmg * list[0].zone.mult, 'knife');
  return true;
}
