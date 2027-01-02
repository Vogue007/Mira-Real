// Configuração pública da carteira (a chave "anon" do Supabase é pública por design;
// a segurança vem das regras RLS e das funções no servidor). Deixe vazio para desligar a carteira.
window.NH_CONFIG = {
  supabaseUrl: 'https://mjjnfulqokptqvxjtqus.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1qam5mdWxxb2twdHF2eGp0cXVzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NzU4NDUsImV4cCI6MjExMzE1MTg0NX0.bky8uFA9WMwQRAY0Qn5RE-1-P69h27uD4XhTIh_VjYY',
  // Arenas públicas (Bronze 10, Elite 20, Lendária 50) valendo NC da carteira, sem taxa na partida. Quem entra é decidido no banco. Apagar esta linha esconde o modo.
  arenasValendo: 'wss://arena.neewhonor.com/arenas-ws',
  // Desafio privado (Arena 3D e câmera), de 1x1 a 5x5, com NC da carteira. Quem entra é decidido no banco. Apagar esta linha esconde o modo.
  salasReal: 'wss://arena.neewhonor.com/privado-ws',
  // Club 18+: sala 3D com conversa e voz. O servidor só aceita conta com verificação 18+ aprovada. Apagar esta linha esconde o botão.
  club: 'wss://arena.neewhonor.com/club-ws',
  // NH Store: loja de roupas em /loja/. Abertura, compras e comissão ficam no banco (painel > NH Store). Apagar esta linha esconde a loja.
  loja: true,
  // Lojas dos jogadores: criar peça, vender e comprar tocando na roupa no Club. Chaves no banco (painel > NH Store > Lojas dos jogadores). Apagar esta linha esconde.
  criador: true,
  // Personagens prontos: aba "Personagens" na Central de equipamento. Catálogo, preços e venda ficam no banco (tools/personagens/LEIA-ME.md). Apagar esta linha esconde a aba.
  personagens: true,
  // NeewHonor City: bairro 3D para passear. true mostra o botão "Explorar cidade" no lobby e false esconde tudo.
  city: true,
  // NH Avatar Studio: avatar 3D a partir de uma foto, em /avatar/. true abre para todos; 'teste' esconde o botão, mas /avatar/ funciona. Preço e limites ficam no banco (avatar_config). Apagar esta linha fecha o estúdio.
  avatar: 'teste',
  // Indique e ganhe: comissões por indicado. Regras, saldos e saques ficam no banco (aff_config). Apagar esta linha volta para "Em breve".
  afiliados: true
};
