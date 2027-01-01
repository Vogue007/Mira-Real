# NH Store: prévia local

Precisa do Node.js 22 ou mais novo. No Windows, abra `ABRIR-NO-WINDOWS.bat`. Em outro sistema: `npm install`, depois `npm start`, e abra http://localhost:8080/previa.

A internet só é usada no `npm install`. O banco roda dentro do próprio programa (PGlite), com as migrações do site e saldos fictícios. Para voltar ao começo, feche o programa e apague a pasta `dados`.

Contas: `ana@teste.nh` (afiliada A), `bruno@teste.nh` (afiliado B), `carla@teste.nh` (compradora indicada pela Ana), `davi@teste.nh` (comprador sem indicação) e `equipe@teste.nh` (painel). O código é sempre `123456`.

Para abrir no celular, na mesma rede: `HOST=0.0.0.0 npm start` e use o endereço do computador.

Não estão no pacote: tutoriais em vídeo, Arena, partidas e servidor do Club. O botão "Ver look" do Club foi testado à parte.
