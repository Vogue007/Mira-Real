// Porta da NH Store dentro da City: window.nhLoja({ char }) abre a loja por cima do jogo e a promessa termina quando ela fecha.
// A City define a pausa; aqui só se cria e se remove a janela. Nada é carregado antes do toque na porta.
window.nhLoja = () => new Promise(fim => {
  const f = document.createElement('iframe'), volta = document.activeElement; f.src = new URL('./?dentro=1', import.meta.url).href; f.title = 'NH Store'; f.allow = 'clipboard-write; web-share'; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483000;background:#0b0a09';
  const fecha = e => { if (e.origin !== location.origin || e.source !== f.contentWindow || e.data?.nhLoja !== 'fechar') return; removeEventListener('message', fecha); f.remove(); window.NHW?.refresh?.(); volta?.focus?.(); fim({}); };
  addEventListener('message', fecha); document.body.append(f); f.focus();
});
