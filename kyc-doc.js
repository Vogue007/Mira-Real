// Verificação 18+ de quem não tem CPF: documento, foto do documento e foto da pessoa segurando o documento.
// As fotos são refeitas aqui (menores e sem localização) e vão para um depósito privado, que só a equipe abre.
const MAX = 1600, TYPES = [['passport', 'Passaporte'], ['id_card', 'Documento de identidade'], ['driver', 'Carteira de motorista'], ['residence', 'Autorização de residência']];
export async function clean(file) { // a imagem redesenhada perde os dados escondidos do arquivo, como o local da foto
  let img; try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { throw new Error('Não consegui abrir essa foto. Tire outra ou escolha um arquivo JPG ou PNG.'); }
  const k = Math.min(1, MAX / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  if (Math.min(img.width, img.height) < 400) throw new Error('Essa foto é pequena demais para ler o documento. Tire outra mais de perto.');
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); img.close?.();
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Não consegui preparar essa foto. Tente outra.')), 'image/jpeg', .86));
}
const pick = (id, label, hint, need) => `<div class="kfoto"><label for="${id}">${label}</label><input type="file" id="${id}" accept="image/*"${need ? ' required' : ''}><small>${hint}</small></div>`;
// W: carteira; el, fld: ajudantes da página; done: chamado depois de enviar; cpf: volta para o formulário com CPF; só existe para quem é do Brasil
export function form(W, { el, fld, done, cpf, fail }) {
  const lang = window.NHI18N?.locale || 'pt-BR', home = W.contact?.country;
  const f = el(`<form novalidate><p class="note">${cpf ? 'Para jogar valendo NC ou sacar sem CPF, envie um documento com foto.' : 'Para jogar valendo NC ou sacar, envie um documento com foto.'} O saque é em USDT (TRC20).</p>${
    fld('dName', 'Nome completo (como no documento, em letras latinas)', 'autocomplete="name" maxlength="120"')
    }<div><label for="dType">Tipo de documento</label><div class="field"><select id="dType">${TYPES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div></div>
    <div><label for="dPais">País que emitiu o documento</label><div class="field"><select id="dPais"></select></div></div>${
    fld('dNum', 'Número do documento', 'autocomplete="off" maxlength="40"')}${fld('dBirth', 'Data de nascimento', 'type="date" autocomplete="bday"')}${
    pick('dF1', 'Foto do documento', 'Com o nome, a foto e a data de nascimento legíveis.', true)}${pick('dF2', 'Verso do documento', 'Só se o documento tiver verso.', false)}${
    pick('dF3', 'Sua foto segurando o documento', 'O rosto e o documento precisam aparecer.', true)
    }<p class="note" id="dSafe">Só a equipe NEEWHONOR vê as fotos, e elas são apagadas depois da decisão.</p><label class="chk"><input type="checkbox" id="dOk"><span>Tenho 18 anos ou mais e os dados são meus.</span></label><button class="gold" type="submit">Enviar para verificação</button>${cpf ? '<button type="button" class="link" id="dCpf">Tenho CPF</button>' : ''}</form>`);
  const q = s => f.querySelector(s); q('#dPais').append(...NHPAIS.list(lang).map(([k, n]) => new Option(n, k))); q('#dPais').value = home || NHPAIS.guess(); const back = q('#dCpf') || {}; back.onclick = cpf;
  f.onsubmit = async e => {
    e.preventDefault(); const b = q('button[type=submit]'), text = b.textContent; b.disabled = back.disabled = true; fail(''); let sent = [];
    try {
      if (!W.contact) throw new Error('Preencha antes seu país, cidade e telefone, em "Editar meus dados".');
      if (!q('#dName').value.trim() || !q('#dNum').value.trim() || !q('#dBirth').value) throw new Error('Preencha o nome, o número do documento e a data de nascimento.');
      const files = ['#dF1', '#dF2', '#dF3'].map(i => q(i).files[0]); if (!files[0] || !files[2]) throw new Error('Envie a foto do documento e a sua foto segurando o documento.');
      if (!q('#dOk').checked) throw new Error('Confirme que tem 18 anos ou mais.');
      b.textContent = 'Enviando as fotos…'; const ready = []; for (const x of files) if (x) ready.push(await clean(x)); for (const x of ready) sent.push(await W.kycPhoto(x));
      await W.kycDoc({ name: q('#dName').value, type: q('#dType').value, number: q('#dNum').value, country: q('#dPais').value, birth: q('#dBirth').value, files: sent }); sent = []; done();
    } catch (err) { if (sent.length) W.kycPhotoDrop(sent).catch(() => {}); fail(err.message); } finally { b.disabled = back.disabled = false; b.textContent = text; }
  };
  return f;
}
