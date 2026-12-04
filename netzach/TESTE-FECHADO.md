# Netzach · ambiente de teste fechado (registro de decisões)

Arquivo isolado, para depois ser conectado ao GDD do autor (*Netzach — GDD*, 17/11/2026), que não está neste repositório.
**Quando o GDD estiver à mão (no computador do autor), cada decisão abaixo passa para ele e, no que for história, para o `LORE.md`.**
Nada aqui foi inventado por Claude: só entra o que o autor decidiu. Marcas como no `LORE.md`: **[decidido]**, **[dúvida]**.

## O que é
- **[decidido]** Uma **cópia fechada** do jogo, separada do jogo de verdade e dos saves, onde o autor testa e vai decidindo mudanças.
- **[decidido]** Ela usa **toda a lógica que já existe** no Netzach (`js/sim.js`, `data/game.json`: coelho, lobo, troll, etc.).
  Não se cria lógica paralela nem placeholders inventados: o que o autor quiser mudar, ele fala, e só aí se muda.
- **[decidido]** Fluxo: o autor testa → diz o que quer mudar no combate, ou que sistema quer (por exemplo, uma árvore de habilidades,
  do jeito que ele descrever) → só então se implementa na cópia → a decisão é registrada aqui e vai para o GDD e o `LORE.md`.
- **[decidido]** Claude **pergunta antes de criar** qualquer coisa que o autor não pediu.
- **[decidido]** O controle de toque do celular **já existe** no jogo (analógico `#stick`, modo botões, `body.touch` em `js/ui.js`);
  não se recria. O teste no computador é o caminho de sempre; no celular, o que já está pronto.

## Como abrir (feito em 2/12/2026)
- **`/netzach/?mapa=teste`** abre o ambiente: chão plano e quadrado (76 × 76 m, `data/teste.json`), sem rio, casas, fazenda nem moradores
  andando; **modo desenvolvedor já ligado** (Modo livre em Novo jogo). Praça no meio com os 7 NPCs e o quadro de avisos em fila;
  lobos, escorpiões, serpentes, veados e o troll em cantos separados; coelhos perto; árvores e veios para coletar.
  Tudo com as regras, itens e missões de sempre (`game.json`). Saves à parte (`...-teste-...`), sem nuvem.
- Para ver isso no celular sem o computador, o jogo precisa estar publicado (ou num preview do Cloudflare); **não foi publicado**.
- Posições dos bichos e NPCs: só em `data/teste.json` (mude lá o que quiser mover). O que não existia no mapa de teste é só
  geometria; nenhuma regra nova foi criada.

## O que o jogo já tem e serve de base (só leitura, achado no código em 2/12/2026)
- **Saves à parte:** `?mapa=regiao` já usa chaves de save próprias (`...-regiao-...`) que **não vão para a nuvem** (`slotKey` e `nuvemPronta`,
  em `js/ui.js`). É o precedente de "teste que não mexe no progresso de verdade".
- **Modo desenvolvedor:** 5 cliques em "Netzach" no Menu; `NZ.debug.state()` no console (ver `GUIA-DO-CODIGO.md`).
- **Combate real:** `Sim.prototype.strike`/`swing`/`hitPlayer`, contas em `stats` (`js/sim.js`); números em `game.json` →
  `combat`, `weaponClasses`, `maestria`, `attributes`, `stances`, `monsters`. Descrição em palavras: `projetos/mecanicas-do-netzach.html`.
- **Testes automáticos:** `npm run testar` (71 passam hoje).

## Decisões de design (vazio: nada de combate ou árvore foi decidido ainda)
| Data | Assunto | Decisão | Passou ao GDD? | Passou ao LORE? |
|---|---|---|---|---|
| — | — | — | — | — |

## Em aberto
- **[dúvida]** A entrega ficou como `?mapa=teste` (mesmo jogo, mapa e saves de teste), escolha de Claude para poder começar; o autor confirma
  ou pede outra forma.
- **[dúvida]** Onde fica o GDD e em que formato, para ligar a este registro.
