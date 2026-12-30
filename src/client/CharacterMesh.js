import * as THREE from 'three';
import { PLAYER_STATUS, ROLES } from '../shared/protocol.js';

export function createR6Character(player) {
  const isBeast = player.role === ROLES.BEAST;
  const group = new THREE.Group();
  const scale = isBeast ? 1.12 : 1.0;
  group.scale.set(scale, scale, scale);

  const skinMat = new THREE.MeshStandardMaterial({
    color: isBeast ? '#27272a' : '#f3c69f',
    roughness: 0.7
  });
  const torsoMat = new THREE.MeshStandardMaterial({
    color: isBeast ? '#18181b' : (player.color || '#3b82f6'),
    roughness: 0.6
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: isBeast ? '#111113' : '#1e293b',
    roughness: 0.75
  });

  // Body pivot for crouching / downed rotation
  const body = new THREE.Group();
  group.add(body);

  // Torso (center at y=3.0)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 1.0), torsoMat);
  torso.position.y = 3.0;
  torso.castShadow = true;
  body.add(torso);

  // Head (center at y=4.65)
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 1.25), skinMat);
  head.position.y = 4.65;
  head.castShadow = true;
  body.add(head);

  if (isBeast) {
    // Glowing red Beast visor/eyes
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#ff1e1e',
      emissive: '#ff0000',
      emissiveIntensity: 2.5
    });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.28, 0.15), visorMat);
    visor.position.set(0, 0.08, -0.62);
    head.add(visor);

    const beastLight = new THREE.PointLight('#ff2222', 3.5, 22);
    beastLight.position.set(0, 4.0, -1.0);
    body.add(beastLight);
  } else {
    // Simple Roblox-style eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#111827' });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.06), eyeMat);
    eyeL.position.set(-0.24, 0.1, -0.63);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.24;
    head.add(eyeL, eyeR);
  }

  // Arms (pivoted at shoulder y=4.0)
  const armGeo = new THREE.BoxGeometry(0.95, 2.0, 0.95);
  armGeo.translate(0, -0.85, 0);

  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-1.5, 3.85, 0);
  leftArm.castShadow = true;

  const rightArm = new THREE.Mesh(armGeo, skinMat);
  rightArm.position.set(1.5, 3.85, 0);
  rightArm.castShadow = true;
  body.add(leftArm, rightArm);

  if (isBeast) {
    // Beast Hammer attached to right arm
    const hammerGroup = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 4.2, 8),
      new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6, roughness: 0.4 })
    );
    handle.rotation.x = Math.PI * 0.5;
    handle.position.set(0, -1.7, -1.5);

    const headMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.1, 2.0),
      new THREE.MeshStandardMaterial({
        color: '#991b1b',
        emissive: '#7f1d1d',
        emissiveIntensity: 0.8,
        metalness: 0.5,
        roughness: 0.3
      })
    );
    headMesh.position.set(0, -1.7, -3.2);
    hammerGroup.add(handle, headMesh);
    rightArm.add(hammerGroup);
  }

  // Legs (pivoted at hip y=2.0)
  const legGeo = new THREE.BoxGeometry(0.95, 2.0, 0.95);
  legGeo.translate(0, -1.0, 0);

  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.set(-0.5, 2.0, 0);
  leftLeg.castShadow = true;

  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.set(0.5, 2.0, 0);
  rightLeg.castShadow = true;
  body.add(leftLeg, rightLeg);

  let prevX = player.x;
  let prevZ = player.z;
  let walkPhase = 0;

  return {
    group,
    update(state, dt) {
      group.position.lerp(new THREE.Vector3(state.x, state.y, state.z), Math.min(1, dt * 18));
      group.rotation.y = state.yaw || 0;

      const moved = Math.hypot(state.x - prevX, state.z - prevZ);
      prevX = state.x;
      prevZ = state.z;

      const isMoving = moved > 0.02;
      if (isMoving) {
        walkPhase += dt * (state.runnerActive ? 16 : 11);
      } else {
        walkPhase = 0;
      }

      const swing = isMoving ? Math.sin(walkPhase) * 0.65 : 0;

      if (state.status === PLAYER_STATUS.DOWNED) {
        body.rotation.x = -Math.PI * 0.45;
        body.position.y = 0.6;
        leftArm.rotation.x = -0.4;
        rightArm.rotation.x = -0.4;
        leftLeg.rotation.x = 0;
        rightLeg.rotation.x = 0;
      } else {
        body.rotation.x = 0;
        body.position.y = state.crouching ? -1.4 : 0;
        leftLeg.rotation.x = state.crouching ? -0.6 + swing * 0.4 : swing;
        rightLeg.rotation.x = state.crouching ? -0.6 - swing * 0.4 : -swing;
        leftArm.rotation.x = -swing * 0.8;

        if (state.swinging) {
          rightArm.rotation.x = -1.9;
        } else if (state.carryingId) {
          rightArm.rotation.x = -1.5;
          leftArm.rotation.x = -1.5;
        } else {
          rightArm.rotation.x = swing * 0.8;
        }
      }

      group.visible =
        state.status !== PLAYER_STATUS.ESCAPED && state.status !== PLAYER_STATUS.DEAD;
    }
  };
}
