# Per

Okey taşlarıyla oynanan, puan çarpanlı bir roguelike. Istakandaki taşlardan seri ve küme açarsın, masana oturan müdavimlerle çarpanını büyütürsün, sekiz kahvehaneyi geçmeye çalışırsın.

*A score-multiplier roguelike played with okey (rummy) tiles. TypeScript, three.js, Capacitor. The game has Turkish and English text.*

<p>
  <img src="docs/ios-menu.png" width="260" alt="Ana menü: Yeni tur, Günlük masa ve bugünün görevleri" />
  <img src="docs/ios-oyun.png" width="260" alt="Oyun ekranı: ıstakada taşlar, masada 9-10-11 serisi" />
  <img src="docs/ios-odul.png" width="260" alt="Masa geçildi ekranı: fiş ödülü ve açılan yeni müdavim" />
</p>

## Nasıl oynanır

**Taşlar.** 4 renk × 1–13 × 2 kopya + 2 sahte okey = 106 taş. Her masada bir gösterge taşı açılır; onun bir üstü o masanın okeyidir (joker).

**Bir masa.** Istakaya 14 taş gelir. 4 el ve 3 değiştirme hakkın var. Her elde bir per açarsın:

| Per | Kural |
|---|---|
| Tek | 1 taş |
| Çift | Aynı renk ve sayıda 2 taş |
| Küme | Aynı sayı, farklı renk, 3–4 taş |
| Seri | Aynı renk, ardışık, 3–5 taş. 12-13-1 olur, 13-1-2 olmaz |

Puan = (per tabanı + taş değerleri + ekler) × çarpan. Hedef puanı geçersen masayı kazanır ve fiş alırsın. Ellerin biterse tur biter.

**Bir tur.** 8 kahvehane × 3 masa: küçük masa, büyük masa, usta masası. Usta masasında bir kural değişir (örneğin bir renk puan vermez ya da ıstaka 11 taşa iner).

**Dükkân.** Masalar arasında fişlerinle alışveriş yaparsın:

- **Müdavimler** (31 tane) masana oturur ve puanlamayı değiştirir. En çok 5 sandalye var. Örnek: Çaycı her elde +5 çarpan verir.
- **Çaylar** bir per türünün seviyesini o tur için yükseltir; her seviye 1 fiş pahalanır.
- **İkram** yalnız sıradaki masa için ek el ya da ek değiştirme verir.

Bir tur 10–20 dakika sürer. Oyun her hamleden sonra kaydedilir; kapatıp kaldığın yerden sürdürebilirsin. İnternet gerekmez, reklam yoktur.

## Çalıştırma

Node.js 22 ya da üstü gerekir.

```bash
npm install
npm run dev
```

Tarayıcıda açılan adres telefon boyutunda bir pencerede en iyi görünür.

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusunu başlatır |
| `npm run build` | Tip denetimi yapar ve `dist/` klasörünü üretir |
| `npm test` | Birim testlerini çalıştırır |
| `npm run sim` | Bot oynatarak oyun dengesini ölçer |
| `npm run oyna` | Oyunu terminalde metinle, hamle hamle oynatır |
| `npm run android:build` | Android için debug APK derler (Android Studio gerekir) |
| `npm run ios:build` | iOS simülatörü için imzasız derleme yapar (Xcode gerekir) |

## Klasör yapısı

```
src/game/   oyun mantığı (taş, per, puan, tur, müdavim, usta); arayüzden bağımsız, testli
src/meta/   kayıt, açılım, günlük masa, seri, görev, katalog, mağaza
src/ui/     3B masa, ekranlar, ses, titreşim, efekt
src/i18n/   Türkçe ve İngilizce metinler
scripts/    denge simülasyonu, ikon üretimi, derleme betikleri
android/    Capacitor Android kabuğu
ios/        Capacitor iOS kabuğu
e2e/        Android emülatöründe uçtan uca deneme
```

Denge sayılarının tamamı `src/game/config.ts` ve `src/game/mudavimler.ts` içindedir.

## Kullanılan açık kaynaklar

- [three.js](https://threejs.org) (MIT): 3B masa ve taşlar
- [Capacitor](https://capacitorjs.com) (MIT): Android ve iOS kabukları
- [Rubik](https://fonts.google.com/specimen/Rubik) (SIL OFL 1.1): yazı tipi
- [Phosphor Icons](https://phosphoricons.com) (MIT): simgeler

Sesler dosyadan gelmez; WebAudio ile kodda üretilir. Taş dokuları ve uygulama simgesi de kodla çizilir.

## Lisans

[MIT](LICENSE)
