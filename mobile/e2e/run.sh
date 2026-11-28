#!/usr/bin/env bash
# Runs inside the Android emulator job. Phone ⇄ real website, end to end.
set -u
cd "$(dirname "$0")"
source ./adb-ui.sh
PKG=app.discord2.istrike
mkdir -p shots

adb install -r -g ../../discord-2.0-emulador.apk
adb logcat -c
(node web-peer.cjs > web-peer.log 2>&1 &)

adb shell am start -n $PKG/.MainActivity
wait_for 'Começar|Discord 2.0' 90; shot shots/1-abriu.png
tap 'EditText' && typetext 'Robo' && sleep 1 && tap 'Começar'
wait_for 'Criar grupo' 30; shot shots/2-inicio.png

for _ in $(seq 1 60); do [ -f e2e-invite.txt ] && break; sleep 2; done
adb shell am start -a android.intent.action.VIEW -d "$(cat e2e-invite.txt)" $PKG
wait_for 'Canais de voz|CANAIS DE VOZ' 60; sleep 20; shot shots/3-grupo.png

tap '^geral$' && wait_for 'Conversar em' 30
tap 'EditText' && typetext 'oi_do_android' && sleep 1 && tap 'Enviar'
if wait_for 'resposta_do_site' 180; then echo ok > e2e-chatback.txt; else echo fail > e2e-chatback.txt; fi
shot shots/4-chat.png
adb shell input keyevent KEYCODE_BACK; sleep 2; adb shell input keyevent KEYCODE_BACK; sleep 2

tap '^Geral$' && sleep 2 && tap 'Entrar na voz' && sleep 25; shot shots/5-chamada.png

# the site shares its screen: stage, full screen, landscape
if wait_for 'AO VIVO' 240; then echo ok > e2e-screen.txt; else echo fail > e2e-screen.txt; fi
sleep 4; shot shots/6-palco.png
tap 'Tela cheia' 3 && sleep 4 && shot shots/7-tela-cheia.png
adb shell input keyevent KEYCODE_BACK; sleep 3; shot shots/8-saiu-tela-cheia.png
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 5; shot shots/9-paisagem.png
adb shell settings put system user_rotation 0; sleep 3

# picture-in-picture: leaving the app while watching a screen
adb shell input keyevent KEYCODE_HOME; sleep 5; shot shots/10-pip.png
adb shell dumpsys activity activities > shots/activities.txt
# the app's task must be in the "pinned" (picture-in-picture) windowing mode
if grep -B2 -A6 "A=.*app.discord2.istrike" shots/activities.txt | grep -q "pinned"; then echo ok > e2e-pip.txt; else echo fail > e2e-pip.txt; fi
echo "pip: $(cat e2e-pip.txt)"
adb shell am start -n $PKG/.MainActivity; sleep 3
echo 1 > e2e-phone-done.txt
for _ in $(seq 1 300); do [ -f e2e-done.txt ] && break; sleep 2; done
shot shots/6-fim.png
adb logcat -d > shots/logcat.txt
adb logcat -d -s ReactNativeJS | grep -v 'rn-webrtc:pc' > shots/app-log.txt

cat web-peer.log
fail=0
for k in online chat chatback voice screen pip; do
  r=$(cat e2e-$k.txt 2>/dev/null || echo fail); echo "$k: $r"; [ "$r" = ok ] || fail=1
done
adb shell pidof $PKG >/dev/null || { echo "O app fechou sozinho"; fail=1; }
grep -q "FATAL EXCEPTION" shots/logcat.txt && { grep -A25 "FATAL EXCEPTION" shots/logcat.txt; fail=1; }
exit $fail
