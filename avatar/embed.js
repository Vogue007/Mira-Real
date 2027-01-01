// Porta do NH Avatar Studio na City: window.nhAvatar({ char }) abre o estúdio por cima e a promessa termina quando ele fecha, com { avatar } se a pessoa trocou o visual.
// Nada é carregado antes do toque na porta.
window.nhAvatar = () => new Promise(fim => {
  const f = document.createElement('iframe'), volta = document.activeElement; f.src = new URL('./?dentro=1', import.meta.url).href; f.title = 'NH Avatar Studio'; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483000;background:#0b0d16';
  const ouve = e => { if (e.origin !== location.origin || e.source !== f.contentWindow || e.data?.nhAvatar !== 'fechar') return; removeEventListener('message', ouve); f.remove(); window.NHW?.refresh?.(); volta?.focus?.(); fim(e.data.avatar !== undefined ? { avatar: e.data.avatar } : {}); };
  addEventListener('message', ouve); document.body.append(f); f.focus();
});
