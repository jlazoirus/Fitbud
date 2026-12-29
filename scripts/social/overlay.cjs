// Renderiza los textos de cada escena como PNG transparentes de 1080x1920 y
// verifica que el bloque de texto quede fuera de las zonas que tapa la interfaz.
// Uso: node scripts/social/overlay.cjs escenas.json
// escenas.json: [{"out":"o1.png","k":"Plan","t":"Gym a las 7 pm.","s":"subtítulo opcional",
//                 "top":420,"size":104,"scrim":false,"logo":false}, ...]
// "out" es relativo a la carpeta del JSON. Sale con código 1 si algún bloque cae
// en zona tapada (arriba y<270, abajo y>1520, botones x>940).
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
// Título (t) en Inter; etiqueta (k) y subtítulo (s) en Manrope, cargada desde el repo.
const manrope = [['SemiBold', 600], ['Bold', 700]].map(([n, w]) => {
  const f = path.join(__dirname, '../../native/assets/fonts', `Manrope-${n}.ttf`);
  return `@font-face{font-family:'Manrope';font-weight:${w};src:url(data:font/ttf;base64,${fs.readFileSync(f, 'base64')})}`;
}).join('');
const file = process.argv[2];
const dir = path.dirname(path.resolve(file));
const scenes = JSON.parse(fs.readFileSync(file, 'utf8'));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  let bad = 0;
  for (const s of scenes) {
    const scrim = s.scrim
      ? 'linear-gradient(180deg,rgba(0,0,0,0) 0px,rgba(0,0,0,.5) 300px,rgba(0,0,0,.5) 1040px,rgba(0,0,0,0) 1300px)'
      : 'transparent';
    const html = `<html><head><style>${manrope}
    html,body{margin:0;background:${scrim};width:1080px;height:1920px;font-family:'Inter Display','Inter',sans-serif}
    .w{position:absolute;left:80px;right:180px;top:${s.top || 420}px}
    .k{display:inline-block;font-family:'Manrope',sans-serif;font-size:34px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#111;background:#D6FF3A;padding:10px 18px;border-radius:10px;margin-bottom:22px}
    .t{text-wrap:balance;font-size:${s.size || 104}px;line-height:1.08;font-weight:800;color:#fff;text-shadow:0 4px 24px rgba(0,0,0,.75),0 1px 3px rgba(0,0,0,.9)}
    .s{margin-top:22px;font-family:'Manrope',sans-serif;font-size:46px;font-weight:600;color:#fff;opacity:.95;text-shadow:0 3px 16px rgba(0,0,0,.8)}
    .logo{margin-top:40px;font-size:40px;font-weight:800;letter-spacing:.12em;color:#D6FF3A;text-shadow:0 2px 10px rgba(0,0,0,.7)}
    </style></head><body><div class="w">${s.k ? `<div class="k">${s.k}</div><br>` : ''}<div class="t">${s.t}</div>${s.s ? `<div class="s">${s.s}</div>` : ''}${s.logo ? '<div class="logo">⌃ EVOLV</div>' : ''}</div></body></html>`;
    await p.setContent(html);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(150);
    const out = path.resolve(dir, s.out);
    await p.screenshot({ path: out, omitBackground: true });
    const box = await p.evaluate(() => { const r = document.querySelector('.w').getBoundingClientRect(); return [r.top, r.bottom, r.right]; });
    const ok = box[0] > 270 && box[1] < 1520 && box[2] < 940;
    if (!ok) bad++;
    console.log(s.out, box.map(Math.round).join(','), ok ? 'ok' : 'FUERA');
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
