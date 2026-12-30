import { XMLParser } from 'fast-xml-parser';

const BRICK_COLOR_FALLBACK = {
  1: '#f2f3f2',
  21: '#c4281c',
  23: '#0d69ac',
  24: '#f5cd30',
  26: '#1b2a35',
  28: '#287f47',
  102: '#6e99ca',
  194: '#a3a2a5',
  199: '#635f62',
  1001: '#f8f8f8',
  1003: '#111111',
  1004: '#ff0000',
  1010: '#0000ff',
  1020: '#00ff00'
};

function toArray(val) {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function getProp(props, name) {
  if (!props) return undefined;
  for (const key of Object.keys(props)) {
    const items = toArray(props[key]);
    for (const item of items) {
      if (item && item['@_name'] === name) {
        return item;
      }
    }
  }
  return undefined;
}

function parseColor(props) {
  const colorUint8 = getProp(props, 'Color3uint8');
  if (colorUint8 !== undefined) {
    const num = Number(colorUint8['#text'] ?? colorUint8);
    if (!Number.isNaN(num)) {
      const rgb = num & 0xffffff;
      return '#' + rgb.toString(16).padStart(6, '0');
    }
  }
  const color3 = getProp(props, 'Color');
  if (color3 && color3.R !== undefined) {
    const r = Math.round(Math.min(1, Math.max(0, Number(color3.R))) * 255);
    const g = Math.round(Math.min(1, Math.max(0, Number(color3.G))) * 255);
    const b = Math.round(Math.min(1, Math.max(0, Number(color3.B))) * 255);
    return (
      '#' +
      [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
    );
  }
  const brick = getProp(props, 'BrickColor');
  if (brick !== undefined) {
    const code = Number(brick['#text'] ?? brick);
    if (BRICK_COLOR_FALLBACK[code]) return BRICK_COLOR_FALLBACK[code];
  }
  return '#7a8088';
}

function parseCFrame(cf) {
  if (!cf) return { x: 0, y: 0, z: 0, ry: 0 };
  const x = Number(cf.X ?? 0);
  const y = Number(cf.Y ?? 0);
  const z = Number(cf.Z ?? 0);
  const r00 = Number(cf.R00 ?? 1);
  const r02 = Number(cf.R02 ?? 0);
  const ry = Math.atan2(-r02, r00);
  return { x, y, z, ry };
}

function parseSize(props) {
  const vec = getProp(props, 'size') || getProp(props, 'Size');
  if (!vec) return { sx: 4, sy: 1, sz: 4 };
  return {
    sx: Number(vec.X ?? 4),
    sy: Number(vec.Y ?? 1),
    sz: Number(vec.Z ?? 4)
  };
}

/**
 * Parses a Roblox Studio .rbxlx (XML) string into normalized MapData:
 * { name, blocks, computers, pods, exits, spawns: { beast, survivors } }
 */
export function parseRbxlx(xmlString, mapName = 'Custom Roblox Map') {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_'
  });
  const doc = parser.parse(xmlString);
  const root = doc?.roblox;
  if (!root) {
    throw new Error('Invalid .rbxlx file: missing <roblox> root element.');
  }

  const blocks = [];
  const computers = [];
  const pods = [];
  const exits = [];
  const spawns = { beast: [], survivors: [] };

  let pcIdx = 1;
  let podIdx = 1;
  let exitIdx = 1;

  function visitItem(item, parentName = '') {
    if (!item || typeof item !== 'object') return;
    const cls = item['@_class'] || '';
    const props = item.Properties;
    const nameProp = getProp(props, 'Name');
    const name = String(nameProp?.['#text'] ?? nameProp ?? parentName ?? '');
    const lower = name.toLowerCase();

    const isPart =
      cls === 'Part' ||
      cls === 'WedgePart' ||
      cls === 'MeshPart' ||
      cls === 'TrussPart' ||
      cls === 'SpawnLocation';

    if (isPart && props) {
      const cf = parseCFrame(getProp(props, 'CFrame'));
      const sz = parseSize(props);
      const color = parseColor(props);
      const transProp = getProp(props, 'Transparency');
      const transparency = transProp !== undefined ? Number(transProp['#text'] ?? transProp) : 0;
      const collideProp = getProp(props, 'CanCollide');
      const canCollide = collideProp === undefined
        ? true
        : String(collideProp['#text'] ?? collideProp) !== 'false';

      // Interactive marker detection by Part/Model name
      if (lower.startsWith('computer') || lower.startsWith('pc_')) {
        computers.push({
          id: `pc_${pcIdx++}`,
          x: cf.x,
          y: cf.y - sz.sy * 0.5,
          z: cf.z,
          ry: cf.ry
        });
      } else if (lower.startsWith('freezepod') || lower.startsWith('pod_')) {
        pods.push({
          id: `pod_${podIdx++}`,
          x: cf.x,
          y: cf.y - sz.sy * 0.5,
          z: cf.z,
          ry: cf.ry
        });
      } else if (lower.startsWith('exitdoor') || lower.startsWith('exit_')) {
        exits.push({
          id: `exit_${exitIdx++}`,
          x: cf.x,
          y: cf.y - sz.sy * 0.5,
          z: cf.z,
          ry: cf.ry,
          width: Math.max(sz.sx, 6),
          height: Math.max(sz.sy, 8)
        });
      } else if (lower.startsWith('spawn_beast') || lower === 'beastspawn') {
        spawns.beast.push({ x: cf.x, y: cf.y + sz.sy * 0.5, z: cf.z });
      } else if (
        lower.startsWith('spawn_survivor') ||
        lower === 'survivorspawn' ||
        cls === 'SpawnLocation'
      ) {
        spawns.survivors.push({ x: cf.x, y: cf.y + sz.sy * 0.5, z: cf.z });
      } else if (transparency < 0.99) {
        blocks.push({
          name,
          x: cf.x,
          y: cf.y,
          z: cf.z,
          sx: sz.sx,
          sy: sz.sy,
          sz: sz.sz,
          ry: cf.ry,
          color,
          transparency,
          canCollide,
          isVent: lower.includes('vent')
        });
      } else if (canCollide) {
        // Invisible collision wall
        blocks.push({
          name,
          x: cf.x,
          y: cf.y,
          z: cf.z,
          sx: sz.sx,
          sy: sz.sy,
          sz: sz.sz,
          ry: cf.ry,
          color,
          transparency: 1,
          canCollide: true
        });
      }
    }

    // Recurse into children
    const children = toArray(item.Item);
    for (const child of children) {
      visitItem(child, cls === 'Model' ? name : parentName);
    }
  }

  // Find Workspace or traverse all top-level Items
  const topItems = toArray(root.Item);
  const workspace = topItems.find((it) => it['@_class'] === 'Workspace');
  if (workspace) {
    for (const child of toArray(workspace.Item)) {
      visitItem(child, '');
    }
  } else {
    for (const child of topItems) {
      visitItem(child, '');
    }
  }

  // Fallback defaults if map lacks interactive markers
  if (blocks.length === 0) {
    blocks.push({
      name: 'FallbackFloor',
      x: 0,
      y: -1,
      z: 0,
      sx: 120,
      sy: 2,
      sz: 120,
      ry: 0,
      color: '#343a42',
      transparency: 0,
      canCollide: true
    });
  }
  if (spawns.beast.length === 0) spawns.beast.push({ x: 0, y: 0.5, z: 0 });
  if (spawns.survivors.length === 0) {
    spawns.survivors.push(
      { x: -20, y: 0.5, z: -20 },
      { x: 20, y: 0.5, z: -20 },
      { x: -20, y: 0.5, z: 20 },
      { x: 20, y: 0.5, z: 20 }
    );
  }
  if (computers.length === 0) {
    computers.push(
      { id: 'pc_1', x: -15, y: 0, z: 0, ry: 0 },
      { id: 'pc_2', x: 15, y: 0, z: 0, ry: 0 },
      { id: 'pc_3', x: 0, y: 0, z: -15, ry: 0 }
    );
  }
  if (pods.length === 0) {
    pods.push(
      { id: 'pod_1', x: -10, y: 0, z: 10, ry: 0 },
      { id: 'pod_2', x: 10, y: 0, z: 10, ry: 0 }
    );
  }
  if (exits.length === 0) {
    exits.push({ id: 'exit_1', x: 0, y: 0, z: -55, ry: 0, width: 8, height: 10 });
  }

  return {
    name: mapName,
    source: 'rbxlx',
    blocks,
    computers,
    pods,
    exits,
    spawns
  };
}
