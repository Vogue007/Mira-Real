// Verificação 18+ automática, feita na página da Didit: documento e selfie. Aqui só se abre a verificação e se mostra o estado; quem decide é o servidor.
const TEXT = { review: 'Sua verificação está em análise. Isso pode levar algumas horas.', declined: 'A verificação não foi aprovada.', expired: 'A verificação ficou pela metade. Comece de novo.' };
// Devolve { on, status, note }: pergunta o resultado quando há uma verificação sem resposta.
export async function state(W) {
  const now = i => ({ on: !!i?.on, status: i?.last?.status || null, note: i?.last?.note || null }), i = now(await W.kycAuto().catch(() => null)); if (!i.on || !['pending', 'review'].includes(i.status)) return i;
  try { await W.kycCheck(); return now(await W.kycAuto()); } catch (e) { return { ...i, error: e.message }; }
}
export function card(W, s, { el, fail }) {
  const wait = s.status === 'review', f = el(`<form novalidate><p class="note" id="aMsg"></p>${wait ? '' : `<p class="note">Tenha o documento em mãos. A verificação usa a câmera, leva cerca de 2 minutos e é feita uma vez só.</p><label class="chk"><input type="checkbox" id="aOk"><span>Tenho 18 anos ou mais e autorizo a Didit, empresa que faz a verificação, a conferir meu documento e meu rosto.</span></label>`}<button class="gold" type="submit"></button></form>`), b = f.querySelector('button');
  f.querySelector('#aMsg').textContent = TEXT[s.status] || 'Para jogar valendo NC ou sacar, confirme sua idade com seu documento e uma selfie.'; if (s.note) { const p = el('<p class="note"></p>'); p.textContent = s.note[0].toUpperCase() + s.note.slice(1) + '.'; f.querySelector('#aMsg').after(p); }
  b.textContent = wait ? 'Conferir de novo' : s.status === 'pending' ? 'Continuar verificação' : 'Verificar agora';
  f.onsubmit = async e => {
    e.preventDefault(); b.disabled = true; fail('');
    try {
      if (wait) return void dispatchEvent(new Event('nhkyc')); if (!W.contact) throw new Error('Preencha antes seu país, cidade e telefone, em "Editar meus dados".');
      if (!f.querySelector('#aOk').checked) throw new Error('Marque que tem 18 anos ou mais e autoriza a verificação.');
      b.textContent = 'Abrindo…'; location.href = await W.kycStart(window.NHI18N?.lang);
    } catch (err) { fail(err.message); b.textContent = 'Verificar agora'; b.disabled = false; }
  };
  return f;
}
