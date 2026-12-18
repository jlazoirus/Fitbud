#!/usr/bin/env bash
# Filtro de clip crudo (regla de generación, 9 dic 2026).
# Uso: clip-gate.sh clip.mp4 carpeta_salida
# - Marca saltos bruscos entre cuadros (cortes que el modelo inventó).
# - Genera hojas de TODOS los cuadros (24 fps, 6x5) para la revisión visual obligatoria:
#   la cifra NO detecta deformaciones graduales; hay que abrir cada hoja.
set -euo pipefail
IN="$1"; OUT="$2"; mkdir -p "$OUT"
ffmpeg -loglevel error -i "$IN" -vf "fps=24,scale=270:-2,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=$OUT/diff.txt" -f null -
RC=0
python3 -I - "$OUT/diff.txt" <<'PY' || RC=$?
import sys,re,statistics
v=[float(m) for m in re.findall(r'YAVG=([\d.]+)',open(sys.argv[1]).read())]
if not v: print("sin datos"); sys.exit(0)
med=statistics.median(v); th=max(3*med, med+4)
bad=[(i+1,round(x,2)) for i,x in enumerate(v) if x>th]
print(f"cuadros={len(v)+1} mediana={med:.2f} umbral={th:.2f} saltos={bad}")
sys.exit(1 if bad else 0)
PY
ffmpeg -loglevel error -y -i "$IN" -vf "fps=24,scale=216:-2,drawtext=text='%{n}':x=4:y=4:fontsize=20:fontcolor=white:box=1:boxcolor=black,tile=6x5" "$OUT/sheet_%02d.jpg"
echo "hojas: $(ls "$OUT"/sheet_*.jpg | wc -l) en $OUT"
exit $RC
