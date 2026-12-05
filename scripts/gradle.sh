#!/bin/sh
# Gradle'ı android/ içinde, Android Studio'nun JDK'sıyla çalıştırır (JAVA_HOME verilmediyse).
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
cd "$(dirname "$0")/../android" && exec ./gradlew --console=plain "$@"
