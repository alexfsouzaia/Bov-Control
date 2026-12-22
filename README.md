# Bov Control

Controle do rebanho: animais, pesagens, lotes, pastos, veterinária, movimentações, reprodução e despesas, com login individual, níveis de acesso por fazenda, histórico de quem alterou o quê e uso sem internet.

Created by A.F. de Souza.

## Ambientes

| Ambiente | Endereço | Arquivos |
|----------|----------|----------|
| **Produção** (uso da fazenda) | https://alexfsouzaia.github.io/Bov-Control/ | raiz do repositório |
| **Homologação** (teste antes de liberar) | https://alexfsouzaia.github.io/Bov-Control/previa/ | pasta `previa/` |

Como funciona:
1. Toda mudança é publicada primeiro na **Homologação**.
2. Depois de conferida e aprovada, os mesmos arquivos são copiados para a **Produção** (e a `VERSAO` do `sw.js` é trocada). A data e o número que aparecem na assinatura do app ficam em `VERSAO_APP`, no começo do `app.js`; o `?v=` do `app.js` precisa ser trocado junto no `index.html` e no `sw.js`.

Os dois ambientes usam **o mesmo banco de dados e o mesmo login** (Supabase, projeto `bov-control`). O que for lançado ou alterado na Homologação vale de verdade.
A Homologação não instala o app no celular nem mexe na versão de Produção guardada nos aparelhos. Ela mostra a faixa laranja "Ambiente de Homologação".

## Onde as coisas ficam

- Tela: GitHub Pages (este repositório)
  - `index.html`: telas e estilos
  - `app.js`: todo o funcionamento do app
  - `sw.js`: guarda o app no aparelho para abrir sem internet (só na Produção)
  - `manifest.webmanifest`: permite instalar o app na tela inicial do celular
- Dados e login: Supabase (`config.js` aponta para o projeto)
- Estrutura do banco e regras de acesso: pasta `supabase/` (`01_estrutura.sql`, `02_lotes_pastos_vet_historico.sql`, `03_admin_fazendas.sql`, `04_permissoes.sql` ainda não aplicado, `05_categoria_despesas.sql`, `06_contas_e_metas.sql`)

Os dados da fazenda ficam só no Supabase, protegidos por login e pelas regras de acesso. Nada de dados fica neste repositório.
Sem internet, cada aparelho usa uma cópia dos dados das fazendas que já abriu e guarda os lançamentos numa fila, que é enviada quando a conexão volta.
