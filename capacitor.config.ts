import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mustafacavusoglu.per',
  appName: 'Per',
  webDir: 'dist',
  // Çuhanın koyu tonu: açılışta ve çentik çevresinde beyaz parlamasın.
  backgroundColor: '#0e4a2d',
  // Paket sınıf static bloklarını (Chrome 94+) ve tuval roundRect'i (Chrome 99+) kullanır.
  android: { minWebViewVersion: 99 },
};

export default config;
