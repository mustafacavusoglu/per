#!/bin/sh
# iOS simülatörü için imzasız Debug derlemesi. Çıktı: ios/DerivedData/Build/Products/Debug-iphonesimulator/App.app
cd "$(dirname "$0")/../ios/App" && exec xcodebuild -project App.xcodeproj -scheme App -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath ../DerivedData \
  CODE_SIGNING_ALLOWED=NO -quiet build
