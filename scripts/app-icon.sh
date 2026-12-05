#!/bin/sh
# app-icon.html'den iOS ve Android simgelerini, açılış görsellerini üretir (penceresiz Chrome + sips).
set -e
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP=$(mktemp -d)
shot() { # $1 kip, $2 kenar
  "$CHROME" --headless=new --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 \
    --virtual-time-budget=3000 --default-background-color=00000000 --window-size="$2,$2" \
    --screenshot="$TMP/$1.png" "file://$PWD/scripts/app-icon.html?$1" >/dev/null 2>&1
}
shot icon 1024
shot fg 1024
shot splash 2732

# iOS: simge saydamlık içeremez; JPEG'e gidip dönmek alfa kanalını atar.
IOS=ios/App/App/Assets.xcassets
sips -s format jpeg -s formatOptions best "$TMP/icon.png" --out "$TMP/icon.jpg" >/dev/null
sips -s format png "$TMP/icon.jpg" --out "$IOS/AppIcon.appiconset/AppIcon-512@2x.png" >/dev/null
for f in "$IOS"/Splash.imageset/*.png; do cp "$TMP/splash.png" "$f"; done

RES=android/app/src/main/res
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  n=${d%%:*} s=${d##*:}
  sips -z "$s" "$s" "$TMP/icon.png" --out "$RES/mipmap-$n/ic_launcher.png" >/dev/null
  cp "$RES/mipmap-$n/ic_launcher.png" "$RES/mipmap-$n/ic_launcher_round.png"
  sips -z $((s * 9 / 4)) $((s * 9 / 4)) "$TMP/fg.png" --out "$RES/mipmap-$n/ic_launcher_foreground.png" >/dev/null
done
sed -i '' 's/#FFFFFF/#0E4A2D/' "$RES/values/ic_launcher_background.xml"
# Açılış görselleri: kareyi uzun kenara küçült, ortadan kırp.
for f in "$RES"/drawable*/splash.png; do
  w=$(sips -g pixelWidth "$f" | awk 'END{print $2}') h=$(sips -g pixelHeight "$f" | awk 'END{print $2}')
  m=$((w > h ? w : h))
  sips -z "$m" "$m" "$TMP/splash.png" --out "$TMP/s.png" >/dev/null
  sips -c "$h" "$w" "$TMP/s.png" --out "$f" >/dev/null
done
cp "$TMP/icon.png" scripts/app-icon.png
rm -rf "$TMP"
echo "simgeler üretildi"
