import * as THREE from 'three';

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.yaw = 0;
    this.pitch = 0.25;
    this.distance = 10; // 0 = 1st person, >0 = 3rd person Roblox orbit
    this.isLocked = false;
    this.raycaster = new THREE.Raycaster();

    this.onMouseMove = (e) => {
      if (!this.isLocked) return;
      this.yaw -= e.movementX * 0.0028;
      this.pitch = Math.max(-1.1, Math.min(1.2, this.pitch + e.movementY * 0.0028));
    };

    this.onWheel = (e) => {
      this.distance = Math.max(0, Math.min(18, this.distance + e.deltaY * 0.01));
    };

    this.onPointerLockChange = () => {
      this.isLocked = document.pointerLockElement === this.domElement;
    };

    document.addEventListener('mousemove', this.onMouseMove);
    domElement.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  lock() {
    if (this.domElement.requestPointerLock) {
      this.domElement.requestPointerLock();
    }
  }

  update(targetPos, isCrouching, collidableMeshes) {
    const eyeHeight = isCrouching ? 2.1 : 4.2;
    const pivot = new THREE.Vector3(targetPos.x, targetPos.y + eyeHeight, targetPos.z);

    if (this.distance < 0.6) {
      // 1st-person view
      this.camera.position.copy(pivot);
      const lookDir = new THREE.Vector3(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        -Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      this.camera.lookAt(pivot.clone().add(lookDir));
      return;
    }

    // 3rd-person orbit
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance,
      Math.sin(this.pitch) * this.distance,
      Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance
    );

    const desiredPos = pivot.clone().add(offset);
    const dir = desiredPos.clone().sub(pivot);
    const len = dir.length();

    if (len > 0.1 && collidableMeshes.length > 0) {
      this.raycaster.set(pivot, dir.normalize());
      this.raycaster.far = len;
      const hits = this.raycaster.intersectObjects(collidableMeshes, false);
      if (hits.length > 0) {
        const clampedDist = Math.max(1.2, hits[0].distance - 0.5);
        desiredPos.copy(pivot).add(dir.multiplyScalar(clampedDist));
      }
    }

    this.camera.position.copy(desiredPos);
    this.camera.lookAt(pivot);
  }

  dispose() {
    document.removeEventListener('mousemove', this.onMouseMove);
    this.domElement.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }
}
