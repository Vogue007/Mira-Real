// Miniaturas das seis armas (assets/equip/<arma>.webp), fotografadas dos próprios modelos da central. Uso: node miniaturas.cjs <pasta do three 0.170.0> (precisa de playwright e python3 com Pillow)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { up } = require('./jogo.cjs'), R = path.join(__dirname, '../..');
(async () => {
  const J = await up(process.argv[2]), p = await J.page(1400, 780, { arma: 'pistol' }); await p.abrir('weapon');
  for (const k of ['pistol', 'rifle', 'sniper', 'mpistol', 'smg', 'carbine']) {
    if (k !== 'pistol') { await p.click(`.geCard[data-k=${k}]`); await p.pronto(); } await p.waitForTimeout(700);
    fs.writeFileSync(`/tmp/mini-${k}.png`, Buffer.from((await p.evaluate(() => document.getElementById('nhInspectCanvas').toDataURL())).split(',')[1], 'base64'));
    execFileSync('python3', ['-I', '-c', `from PIL import Image,ImageEnhance
i=Image.open('/tmp/mini-${k}.png').convert('RGBA');i=i.crop(i.getchannel('A').point(lambda v:255*(v>20)).getbbox());i.thumbnail((360,200),1);a=i.getchannel('A');i=ImageEnhance.Brightness(i.convert('RGB')).enhance(1.35);i.putalpha(a);i.save('${R}/assets/equip/${k}.webp',quality=84,method=6);print('${k}',i.size)`], { stdio: 'inherit' });
  }
  console.log('erros', p.errs); await J.stop();
})().catch(e => { console.error(e); process.exit(1); });
