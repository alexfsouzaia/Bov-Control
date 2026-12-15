# Bov Control

Controle do rebanho: animais, pesagens, lotes, pastos, veterinária, movimentações, reprodução e despesas, com login individual, níveis de acesso por fazenda, histórico de quem alterou o quê e uso sem internet.

Criado por Alex Ferreira de Souza.

- Tela: GitHub Pages (este repositório)
  - `index.html`: telas e estilos
  - `app.js`: todo o funcionamento do app
  - `sw.js`: guarda o app no aparelho para abrir sem internet
  - `manifest.webmanifest`: permite instalar o app na tela inicial do celular
- Dados e login: Supabase (`config.js` aponta para o projeto)
- Estrutura do banco e regras de acesso: `supabase/01_estrutura.sql` e `supabase/02_lotes_pastos_vet_historico.sql`

Os dados da fazenda ficam só no Supabase, protegidos por login e pelas regras de acesso. Nada de dados fica neste repositório.
Sem internet, cada aparelho usa uma cópia dos dados das fazendas que já abriu e guarda os lançamentos numa fila, que é enviada quando a conexão volta.
