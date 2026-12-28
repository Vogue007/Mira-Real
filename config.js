// Configuração pública da carteira (a chave "anon" do Supabase é pública por design;
// a segurança vem das regras RLS e das funções no servidor). Deixe vazio para desligar a carteira.
window.NH_CONFIG = {
  supabaseUrl: 'https://mjjnfulqokptqvxjtqus.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1qam5mdWxxb2twdHF2eGp0cXVzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NzU4NDUsImV4cCI6MjExMzE1MTg0NX0.bky8uFA9WMwQRAY0Qn5RE-1-P69h27uD4XhTIh_VjYY',
  // Desafio modo Real da arena pública. Quem entra é decidido no banco (países e contas convidadas). Apagar esta linha esconde o modo.
  arenaReal: 'wss://arena.neewhonor.com/valendo-ws',
  // Desafio privado (Arena 3D e câmera), de 1x1 a 5x5, com NC da carteira. Quem entra é decidido no banco. Apagar esta linha esconde o modo.
  salasReal: 'wss://arena.neewhonor.com/privado-ws',
  // Salas públicas automáticas (Bronze, Elite, Lendária) com créditos de teste, sem valor. Apagar esta linha esconde o modo.
  arenaFilas: 'wss://arena.neewhonor.com/filas-ws',
  // Carteira simulada das salas públicas, por conta: NC de teste, sem valor e sem cobrança, separada da carteira. Exige o servidor das salas com a carteira ligada.
  carteiraTeste: 'conta'
};
