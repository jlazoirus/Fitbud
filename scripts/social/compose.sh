#!/usr/bin/env bash
# Arma el reel final: clips en orden (cortes limpios, sin fundidos), un texto por escena y música.
# Uso: compose.sh salida.mp4 musica.mp3 duracion "c1.mp4,c2.mp4" "o1.png@0-2.9,o2.png@2.9-5.85,..."
# - Los clips se escalan a 1080x1920 30 fps y se recortan a la duración total (no para
#   esconder errores: un clip con errores se regenera, regla de generación).
# - Cada texto entra con un corte limpio en su ventana de tiempo; las ventanas no se pisan.
# Después corre SIEMPRE frame-sheets.sh sobre la salida y revisa todas las hojas.
set -euo pipefail
OUT="$1"; MUS="$2"; DUR="$3"; IFS=',' read -ra CLIPS <<< "$4"; IFS=',' read -ra OVS <<< "$5"
ARGS=(); F=""; n=0
for c in "${CLIPS[@]}"; do
  ARGS+=(-i "$c")
  F+="[$n:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1[c$n];"
  n=$((n+1))
done
for i in $(seq 0 $((n-1))); do F+="[c$i]"; done
F+="concat=n=$n:v=1:a=0,trim=0:$DUR,setpts=PTS-STARTPTS[b0];"
last=b0; k=0
for o in "${OVS[@]}"; do
  img="${o%@*}"; win="${o#*@}"; a="${win%-*}"; z="${win#*-}"
  ARGS+=(-loop 1 -t "$DUR" -i "$img")
  F+="[$last][$((n+k)):v]overlay=0:0:enable='gte(t,$a)*lt(t,$z)'[b$((k+1))];"
  last="b$((k+1))"; k=$((k+1))
done
ARGS+=(-i "$MUS"); ai=$((n+k))
F+="[$ai:a]atrim=0:$DUR,afade=t=out:st=$(python3 -c "print(max(0,$DUR-1))"):d=1,volume=-2dB[ao]"
ffmpeg -loglevel error -y "${ARGS[@]}" -filter_complex "$F" -map "[$last]" -map "[ao]" \
  -t "$DUR" -r 30 -c:v libx264 -pix_fmt yuv420p -crf 18 -c:a aac -b:a 160k -movflags +faststart "$OUT"
ffprobe -v error -show_entries stream=width,height,r_frame_rate:format=duration -of csv=p=0 "$OUT"
