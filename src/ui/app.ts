// Uygulama bağlamı: ekranların paylaştığı sahne, masa, efekt, profil.
import type { Billing } from '../meta/store.ts';
import type { MetaRun, Profile } from '../meta/save.ts';
import type { createFx } from './fx.ts';
import type { Scene } from './scene.ts';
import type { Table } from './table.ts';
import type { TileKit } from './tiles3d.ts';

export interface App {
  ui: HTMLElement;
  scene: Scene;
  kit: TileKit;
  table: Table;
  fx: ReturnType<typeof createFx>;
  profile: Profile;
  /** Gerçek mağaza bağlanana kadar yalnız geliştirme derlemesinde dolu. */
  billing: Billing | null;
  saveProfile(): void;
  /** Kuşanılı taş takımı ve örtüyü sahneye uygular; ses, titreşim ve dil ayarını yansıtır. */
  applySettings(): void;
  showMenu(): void;
  startRun(kind: 'yeni' | 'devam' | 'gunluk' | 'sureli'): void;
  openHowTo(): void;
  /** Seçme/sürükleme geri çağrıları (oyun ekranı bağlar). */
  onSelect: (slots: number[]) => void;
  onRack: () => void;
  run: MetaRun | null;
}
