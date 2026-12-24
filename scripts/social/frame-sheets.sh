#!/usr/bin/env bash
# Revisión cuadro por cuadro de una pieza final (regla obligatoria, 9 dic 2026).
# Uso: frame-sheets.sh final.mp4 carpeta_salida
# Extrae TODOS los cuadros (30 fps) con las zonas que tapa la interfaz sombreadas en rojo
# (1080x1920: arriba y<270, abajo y>1520, botones derechos x>940 entre y 1000 y 1700)
# y arma hojas de 8x5. Se abren todas, más al menos un cuadro a 1:1 (full_XXXX.png).
set -euo pipefail
IN="$1"; OUT="$2"; mkdir -p "$OUT"
Z="drawbox=x=0:y=0:w=1080:h=270:color=red@0.35:t=fill,drawbox=x=0:y=1520:w=1080:h=400:color=red@0.35:t=fill,drawbox=x=940:y=1000:w=140:h=700:color=red@0.35:t=fill"
ffmpeg -loglevel error -y -i "$IN" -vf "fps=30,scale=1080:1920,$Z,scale=180:-2,drawtext=text='%{n}':x=3:y=3:fontsize=16:fontcolor=white:box=1:boxcolor=black,tile=8x5" "$OUT/sheet_%02d.jpg"
echo "hojas: $(ls "$OUT"/sheet_*.jpg | wc -l) en $OUT"
