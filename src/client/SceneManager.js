import * as THREE from 'three';
import { createR6Character } from './CharacterMesh.js';

export class SceneManager {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090d14');
    this.scene.fog = new THREE.FogExp2('#090d14', 0.015);

    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.1,
      300
    );

    // Industrial atmospheric lighting
    const ambient = new THREE.AmbientLight('#475569', 0.85);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight('#94a3b8', 0.9);
    dirLight.position.set(30, 50, 20);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    this.scene.add(dirLight);

    this.mapGroup = new THREE.Group();
    this.scene.add(this.mapGroup);

    this.collidableMeshes = [];
    this.playerMeshes = new Map();
    this.pcVisuals = new Map();
    this.podVisuals = new Map();
    this.exitVisuals = new Map();
    this.pings = [];

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  loadMap(mapData) {
    // Clear previous map
    while (this.mapGroup.children.length > 0) {
      this.mapGroup.remove(this.mapGroup.children[0]);
    }
    this.collidableMeshes = [];
    this.pcVisuals.clear();
    this.podVisuals.clear();
    this.exitVisuals.clear();

    // Render blocks
    for (const b of mapData.blocks) {
      if (b.transparency >= 0.99) continue;
      const geo = new THREE.BoxGeometry(b.sx, b.sy, b.sz);
      const mat = new THREE.MeshStandardMaterial({
        color: b.color || '#454c56',
        roughness: 0.82,
        metalness: 0.12,
        transparent: b.transparency > 0,
        opacity: 1 - (b.transparency || 0)
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.rotation.y = b.ry || 0;
      mesh.receiveShadow = true;
      mesh.castShadow = b.sy > 1.5;
      this.mapGroup.add(mesh);
      if (b.canCollide !== false && b.name !== 'Roof') {
        this.collidableMeshes.push(mesh);
      }
    }

    // Render Computers
    for (const pc of mapData.computers) {
      const group = new THREE.Group();
      group.position.set(pc.x, pc.y, pc.z);
      group.rotation.y = pc.ry || 0;

      const desk = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 2.0, 2.0),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
      );
      desk.position.y = 1.0;

      const screenMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 1.4
      });
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 0.3), screenMat);
      monitor.position.set(0, 2.8, 0);

      const light = new THREE.PointLight('#ef4444', 2.0, 14);
      light.position.set(0, 3.5, 1.2);

      group.add(desk, monitor, light);
      this.mapGroup.add(group);
      this.pcVisuals.set(pc.id, { screenMat, light });
    }

    // Render Freeze Pods
    for (const pd of mapData.pods) {
      const group = new THREE.Group();
      group.position.set(pd.x, pd.y, pd.z);
      group.rotation.y = pd.ry || 0;

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.3, 0.6, 12),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5 })
      );
      base.position.y = 0.3;

      const glassMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.45
      });
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 5.5, 12), glassMat);
      tube.position.y = 3.2;

      const light = new THREE.PointLight('#38bdf8', 2.2, 14);
      light.position.set(0, 4.5, 0);

      group.add(base, tube, light);
      this.mapGroup.add(group);
      this.podVisuals.set(pd.id, { glassMat, light });
    }

    // Render Exit Doors
    for (const ex of mapData.exits) {
      const group = new THREE.Group();
      group.position.set(ex.x, ex.y, ex.z);
      group.rotation.y = ex.ry || 0;

      const doorMat = new THREE.MeshStandardMaterial({
        color: '#475569',
        metalness: 0.6,
        roughness: 0.4
      });
      const door = new THREE.Mesh(new THREE.BoxGeometry(ex.width || 10, ex.height || 10, 1.2), doorMat);
      door.position.y = (ex.height || 10) * 0.5;

      const statusMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 1.5
      });
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 1.6), statusMat);
      beacon.position.y = (ex.height || 10) - 0.8;

      group.add(door, beacon);
      this.mapGroup.add(group);
      this.exitVisuals.set(ex.id, { door, statusMat, baseHeight: ex.height || 10 });
    }
  }

  addPing(ping) {
    const geo = new THREE.OctahedronGeometry(0.8, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#f43f5e', wireframe: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(ping.x, ping.y, ping.z);
    this.scene.add(mesh);
    this.pings.push({ mesh, expiresAt: performance.now() + (ping.duration || 4) * 1000 });
  }

  syncSnapshot(snapshot, localPlayerId, dt) {
    const activeIds = new Set();

    for (const p of snapshot.players) {
      activeIds.add(p.id);
      let rig = this.playerMeshes.get(p.id);
      if (!rig) {
        rig = createR6Character(p);
        this.scene.add(rig.group);
        this.playerMeshes.set(p.id, rig);
      }
      rig.update(p, dt);

      // Hide local player head/body in 1st person if needed
      if (p.id === localPlayerId && this.camera.position.distanceTo(rig.group.position) < 4.5) {
        rig.group.visible = false;
      }
    }

    // Remove disconnected players
    for (const [id, rig] of this.playerMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.group);
        this.playerMeshes.delete(id);
      }
    }

    // Update Computers
    for (const pc of snapshot.computers) {
      const vis = this.pcVisuals.get(pc.id);
      if (!vis) continue;
      if (pc.hacked) {
        vis.screenMat.color.set('#22c55e');
        vis.screenMat.emissive.set('#22c55e');
        vis.light.color.set('#22c55e');
      } else if (pc.beingHacked) {
        vis.screenMat.color.set('#eab308');
        vis.screenMat.emissive.set('#eab308');
        vis.light.color.set('#eab308');
      } else {
        vis.screenMat.color.set('#ef4444');
        vis.screenMat.emissive.set('#ef4444');
        vis.light.color.set('#ef4444');
      }
    }

    // Update Freeze Pods
    for (const pd of snapshot.pods) {
      const vis = this.podVisuals.get(pd.id);
      if (!vis) continue;
      if (pd.occupantId) {
        vis.glassMat.emissiveIntensity = 1.6;
        vis.light.intensity = 4.0;
      } else {
        vis.glassMat.emissiveIntensity = 0.6;
        vis.light.intensity = 2.0;
      }
    }

    // Update Exits
    for (const ex of snapshot.exits) {
      const vis = this.exitVisuals.get(ex.id);
      if (!vis) continue;
      if (snapshot.exitsPowered) {
        vis.statusMat.color.set('#22c55e');
        vis.statusMat.emissive.set('#22c55e');
      }
      if (ex.opened) {
        vis.door.position.y = THREE.MathUtils.lerp(
          vis.door.position.y,
          vis.baseHeight * 1.45,
          dt * 4
        );
      }
    }

    // Update Alert Pings
    const now = performance.now();
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const p = this.pings[i];
      p.mesh.rotation.y += dt * 3;
      if (now >= p.expiresAt) {
        this.scene.remove(p.mesh);
        this.pings.splice(i, 1);
      }
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
