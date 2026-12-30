import { describe, expect, it } from 'vitest';
import { parseRbxlx } from '../src/shared/rbxlxParser.js';

const SAMPLE_RBXLX = `
<roblox version="4">
  <Item class="Workspace">
    <Item class="Part">
      <Properties>
        <string name="Name">FloorPart</string>
        <CoordinateFrame name="CFrame">
          <X>0</X><Y>-1</Y><Z>0</Z>
          <R00>1</R00><R01>0</R01><R02>0</R02>
          <R10>0</R10><R11>1</R11><R12>0</R12>
          <R20>0</R20><R21>0</R21><R22>1</R22>
        </CoordinateFrame>
        <Vector3 name="size"><X>100</X><Y>2</Y><Z>100</Z></Vector3>
        <Color3uint8 name="Color3uint8">4281545523</Color3uint8>
        <bool name="CanCollide">true</bool>
      </Properties>
    </Item>
    <Item class="Model">
      <Properties><string name="Name">FacilityProps</string></Properties>
      <Item class="Part">
        <Properties>
          <string name="Name">Computer_Lab</string>
          <CoordinateFrame name="CFrame"><X>12</X><Y>2</Y><Z>-8</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame>
          <Vector3 name="size"><X>4</X><Y>4</Y><Z>4</Z></Vector3>
        </Properties>
      </Item>
      <Item class="Part">
        <Properties>
          <string name="Name">FreezePod_1</string>
          <CoordinateFrame name="CFrame"><X>-15</X><Y>3</Y><Z>10</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame>
          <Vector3 name="size"><X>4</X><Y>6</Y><Z>4</Z></Vector3>
        </Properties>
      </Item>
      <Item class="Part">
        <Properties>
          <string name="Name">ExitDoor_Main</string>
          <CoordinateFrame name="CFrame"><X>0</X><Y>5</Y><Z>-48</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame>
          <Vector3 name="size"><X>10</X><Y>10</Y><Z>2</Z></Vector3>
        </Properties>
      </Item>
      <Item class="Part">
        <Properties>
          <string name="Name">Spawn_Beast</string>
          <CoordinateFrame name="CFrame"><X>0</X><Y>1</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame>
          <Vector3 name="size"><X>4</X><Y>1</Y><Z>4</Z></Vector3>
        </Properties>
      </Item>
    </Item>
  </Item>
</roblox>
`;

describe('rbxlxParser', () => {
  it('extracts geometry, colors, and interactive objects from .rbxlx XML', () => {
    const map = parseRbxlx(SAMPLE_RBXLX, 'TestLab');
    expect(map.name).toBe('TestLab');
    expect(map.blocks).toHaveLength(1);
    expect(map.blocks[0].sx).toBe(100);
    expect(map.blocks[0].canCollide).toBe(true);
    expect(map.computers).toHaveLength(1);
    expect(map.computers[0].x).toBe(12);
    expect(map.pods).toHaveLength(1);
    expect(map.pods[0].z).toBe(10);
    expect(map.exits).toHaveLength(1);
    expect(map.exits[0].z).toBe(-48);
    expect(map.spawns.beast[0].x).toBe(0);
  });

  it('throws on invalid XML without <roblox> root', () => {
    expect(() => parseRbxlx('<invalid></invalid>')).toThrow();
  });
});
