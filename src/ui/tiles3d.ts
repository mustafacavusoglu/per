// Taşların 3B ağları. Gövde ortak geometri + matcap; yüz, atlastan kesilen şeffaf bir levha.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Okey, Tile } from '../game/tiles.ts';
import { isWild } from '../game/tiles.ts';
import { ATLAS_COLS, ATLAS_ROWS, CELL, cellOf, faceAtlas, matcapTexture, shadowTexture, SKINS } from './textures.ts';

export const TILE_W = 1;
export const TILE_H = 1.36;
export const TILE_T = 0.3;

/** Bir taşın canlandırılan durumu; her karede ağa uygulanır. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  s: number;
  /** Yüzün görünürlüğü (ölü renkte kısılır). */
  a: number;
}

export interface TileObj {
  pose: Pose;
  group: THREE.Group;
  shadow: THREE.Mesh;
  face: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  frame: THREE.Mesh;
  apply(): void;
}

export interface TileKit {
  make(tile: Tile | number): TileObj;
  /** Taşın yüzünü masadaki okeye göre günceller (okey çerçevesi). */
  mark(obj: TileObj, tile: Tile, okey: Okey): void;
  remove(obj: TileObj): void;
  setSkin(id: string): void;
}

function cellGeometry(cell: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(TILE_W * 0.94, TILE_H * 0.94);
  const u0 = (cell % ATLAS_COLS) / ATLAS_COLS;
  const v1 = 1 - Math.floor(cell / ATLAS_COLS) / ATLAS_ROWS;
  const u1 = u0 + 1 / ATLAS_COLS;
  const v0 = v1 - 1 / ATLAS_ROWS;
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
  return g;
}

export function createTileKit(three: THREE.Scene, skinId: string): TileKit {
  const body = new RoundedBoxGeometry(TILE_W, TILE_H, TILE_T, 4, 0.085);
  const bodyMat = new THREE.MeshMatcapMaterial();
  const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(TILE_W * 1.7, TILE_H * 1.55);
  const frameGeo = cellGeometry(CELL.frame);
  const geos = new Map<number, THREE.PlaneGeometry>();
  const faces: THREE.MeshBasicMaterial[] = [];

  const setSkin = (id: string): void => {
    const skin = SKINS[id] ?? SKINS['tas.fildisi']!;
    bodyMat.matcap?.dispose();
    bodyMat.matcap = matcapTexture(skin);
    bodyMat.needsUpdate = true;
    const old = faceMat.map;
    const atlas = faceAtlas(skin);
    faceMat.map = atlas;
    faceMat.needsUpdate = true;
    for (const m of faces) {
      m.map = atlas;
      m.needsUpdate = true;
    }
    old?.dispose();
  };
  setSkin(skinId);

  return {
    setSkin,
    make(tile) {
      const cell = typeof tile === 'number' ? tile : tile.fake ? CELL.fake : cellOf(tile.c, tile.n);
      let geo = geos.get(cell);
      if (!geo) geos.set(cell, (geo = cellGeometry(cell)));
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(body, bodyMat);
      mesh.position.z = TILE_T / 2;
      // Her taşın kendi yüz malzemesi: ölü renkte ayrı ayrı kısılabilsin.
      const mat = faceMat.clone();
      mat.map = faceMat.map;
      faces.push(mat);
      const face = new THREE.Mesh(geo, mat);
      face.position.z = TILE_T + 0.004;
      const frame = new THREE.Mesh(frameGeo, faceMat);
      frame.position.z = TILE_T + 0.006;
      frame.visible = false;
      // Şeffaf katman sırası: ıstaka (1) → taş gölgesi (2) → yüz (3) → okey çerçevesi (4).
      face.renderOrder = 3;
      frame.renderOrder = 4;
      group.add(mesh, face, frame);
      const shadow = new THREE.Mesh(shadowGeo, shadowMat.clone());
      shadow.renderOrder = 2;
      three.add(shadow, group);
      const pose: Pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, a: 1 };
      const obj: TileObj = {
        pose,
        group,
        shadow,
        face,
        frame,
        apply() {
          group.position.set(pose.x, pose.y, pose.z);
          group.rotation.set(pose.rx, pose.ry, pose.rz);
          group.scale.setScalar(pose.s);
          mat.opacity = pose.a;
          // Taş yükseldikçe gölge uzaklaşır, büyür ve solar: dokunma hissinin yarısı bu.
          shadow.position.set(pose.x + 0.05 + pose.z * 0.12, pose.y - 0.09 - pose.z * 0.3, 0.008);
          shadow.scale.setScalar(pose.s * (1 + pose.z * 0.22));
          (shadow.material as THREE.MeshBasicMaterial).opacity = 0.5 / (1 + pose.z * 1.1);
        },
      };
      return obj;
    },
    mark(obj, tile, okey) {
      obj.frame.visible = isWild(tile, okey);
    },
    remove(obj) {
      three.remove(obj.group, obj.shadow);
      const i = faces.indexOf(obj.face.material);
      if (i >= 0) faces.splice(i, 1);
      obj.face.material.dispose();
      (obj.shadow.material as THREE.Material).dispose();
    },
  };
}
