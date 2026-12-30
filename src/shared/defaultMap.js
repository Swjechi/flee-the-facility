/**
 * Built-in Abandoned Research Facility map (140x140 studs).
 * Includes rooms, doorways, low-clearance vents (require crouch),
 * industrial crates, 6 computers, 4 freeze pods, and 2 exit gates.
 */
export function createDefaultFacilityMap() {
  const blocks = [];

  const addBlock = (name, x, y, z, sx, sy, sz, color = '#454c56', opts = {}) => {
    blocks.push({
      name,
      x,
      y,
      z,
      sx,
      sy,
      sz,
      ry: opts.ry || 0,
      color,
      transparency: opts.transparency ?? 0,
      canCollide: opts.canCollide ?? true,
      isVent: opts.isVent || false
    });
  };

  // Helper: wall along X or Z with optional doorway or vent opening
  // Doorway height = 10, Vent height = 3.3 (crouch height = 2.4, stand = 5.0)
  const wallH = 16;
  const wallColor = '#3a414a';
  const trimColor = '#272c33';

  // Main Floor & Ceiling (semi-open industrial ceiling beams)
  addBlock('Floor', 0, -1, 0, 144, 2, 144, '#2a2f36');
  addBlock('Roof', 0, 17, 0, 144, 2, 144, '#1b1f24', { canCollide: true });

  // Outer Perimeter Walls (North & South have 10-wide Exit Gate openings at x=0)
  addBlock('OuterNorth_W', -39, 8, -70, 66, wallH, 4, wallColor);
  addBlock('OuterNorth_E', 39, 8, -70, 66, wallH, 4, wallColor);
  addBlock('OuterNorth_Top', 0, 13.5, -70, 12, 5, 4, trimColor);

  addBlock('OuterSouth_W', -39, 8, 70, 66, wallH, 4, wallColor);
  addBlock('OuterSouth_E', 39, 8, 70, 66, wallH, 4, wallColor);
  addBlock('OuterSouth_Top', 0, 13.5, 70, 12, 5, 4, trimColor);

  addBlock('OuterWest', -70, 8, 0, 4, wallH, 144, wallColor);
  addBlock('OuterEast', 70, 8, 0, 4, wallH, 144, wallColor);

  // West Wing Wall (x = -24) with Doorway at z = 0 (width 10) and Vent at z = -30 (width 5, height 3.3)
  addBlock('WestWall_1', -24, 8, -51, 3, wallH, 38, wallColor);
  // Vent opening at z = -30 (z from -32.5 to -27.5): header above y=3.3
  addBlock('WestVent_Header', -24, 9.65, -30, 3, 12.7, 5, '#586270', { isVent: true });
  addBlock('WestWall_2', -24, 8, -16.25, 3, wallH, 22.5, wallColor);
  // Doorway at z = 0 (z from -5 to +5): header above y=10
  addBlock('WestDoor_Header', -24, 13, 0, 3, 6, 10, trimColor);
  addBlock('WestWall_3', -24, 8, 25, 3, wallH, 40, wallColor);

  // East Wing Wall (x = 24) with Doorway at z = -10 and Vent at z = 25
  addBlock('EastWall_1', 24, 8, -42.5, 3, wallH, 55, wallColor);
  addBlock('EastDoor_Header', 24, 13, -10, 3, 6, 10, trimColor);
  addBlock('EastWall_2', 24, 8, 8.75, 3, wallH, 27.5, wallColor);
  // Vent at z = 25 (width 5, height 3.3)
  addBlock('EastVent_Header', 24, 9.65, 25, 3, 12.7, 5, '#586270', { isVent: true });
  addBlock('EastWall_3', 24, 8, 37.5, 3, wallH, 20, wallColor);

  // North Divider Wall in West Wing (z = -42) with Doorway at x = -46
  addBlock('NW_Wall_1', -59.5, 8, -42, 17, wallH, 3, wallColor);
  addBlock('NW_Door_Header', -46, 13, -42, 10, 6, 3, trimColor);
  addBlock('NW_Wall_2', -32.5, 8, -42, 17, wallH, 3, wallColor);

  // North Divider Wall in East Wing (z = -42) with Vent at x = 46
  addBlock('NE_Wall_1', 33.5, 8, -42, 19, wallH, 3, wallColor);
  addBlock('NE_Vent_Header', 46, 9.65, -42, 6, 12.7, 3, '#586270', { isVent: true });
  addBlock('NE_Wall_2', 58.5, 8, -42, 19, wallH, 3, wallColor);

  // Central Generator Pillars & Looping Crates
  addBlock('GenPillar_1', -10, 4, -12, 4, 8, 4, '#525b66');
  addBlock('GenPillar_2', 10, 4, -12, 4, 8, 4, '#525b66');
  addBlock('GenPillar_3', -10, 4, 12, 4, 8, 4, '#525b66');
  addBlock('GenPillar_4', 10, 4, 12, 4, 8, 4, '#525b66');

  // Industrial Crates (cover for Survivors)
  addBlock('Crate_Center', 0, 2.5, 0, 6, 5, 6, '#7b5e3b');
  addBlock('Crate_West1', -46, 2.5, -18, 7, 5, 5, '#7b5e3b');
  addBlock('Crate_West2', -52, 2.5, 16, 6, 5, 8, '#52606d');
  addBlock('Crate_East1', 46, 2.5, -20, 6, 5, 6, '#52606d');
  addBlock('Crate_East2', 48, 2.5, 16, 8, 5, 5, '#7b5e3b');
  addBlock('Crate_South1', -12, 2.5, 48, 8, 5, 5, '#7b5e3b');
  addBlock('Crate_South2', 14, 2.5, 48, 6, 5, 6, '#52606d');

  // Vent Floor Stripes (visual indicator for vents)
  addBlock('VentMarker_W', -24, 0.05, -30, 5, 0.1, 5, '#d97706', { canCollide: false });
  addBlock('VentMarker_E', 24, 0.05, 25, 5, 0.1, 5, '#d97706', { canCollide: false });
  addBlock('VentMarker_NE', 46, 0.05, -42, 6, 0.1, 5, '#d97706', { canCollide: false });

  const computers = [
    { id: 'pc_1', x: -55, y: 0, z: -56, ry: Math.PI * 0.25 },
    { id: 'pc_2', x: -56, y: 0, z: 4, ry: Math.PI * 0.5 },
    { id: 'pc_3', x: 55, y: 0, z: -56, ry: -Math.PI * 0.25 },
    { id: 'pc_4', x: 56, y: 0, z: 4, ry: -Math.PI * 0.5 },
    { id: 'pc_5', x: 0, y: 0, z: -36, ry: 0 },
    { id: 'pc_6', x: 0, y: 0, z: 36, ry: Math.PI }
  ];

  const pods = [
    { id: 'pod_1', x: -16, y: 0, z: -18, ry: 0 },
    { id: 'pod_2', x: 16, y: 0, z: -18, ry: 0 },
    { id: 'pod_3', x: -46, y: 0, z: 38, ry: Math.PI * 0.5 },
    { id: 'pod_4', x: 46, y: 0, z: 38, ry: -Math.PI * 0.5 }
  ];

  const exits = [
    { id: 'exit_north', x: 0, y: 0, z: -70, ry: 0, width: 10, height: 10 },
    { id: 'exit_south', x: 0, y: 0, z: 70, ry: Math.PI, width: 10, height: 10 }
  ];

  const spawns = {
    beast: [{ x: 0, y: 0.5, z: 0 }],
    survivors: [
      { x: -52, y: 0.5, z: -52 },
      { x: 52, y: 0.5, z: -52 },
      { x: -52, y: 0.5, z: 46 },
      { x: 52, y: 0.5, z: 46 }
    ]
  };

  return {
    name: 'Abandoned Research Facility',
    source: 'builtin',
    blocks,
    computers,
    pods,
    exits,
    spawns
  };
}
