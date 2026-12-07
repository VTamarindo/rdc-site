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

## Decisões de design (ditas pelo autor em 2 e 3/12/2026; passar ao GDD)
**Pilares.** Três camadas: atributos, maestria (por uso) e árvore de habilidades. Não há classe fixa: a "classe" é o resultado da build.

| Assunto | Decisão | Estado |
|---|---|---|
| Atributos | Decidem se dá para usar um equipamento (como no Diablo) e mexem em dano, velocidade etc. **Fé** é um atributo novo: dela vêm os milagres. | decidido; a construir |
| Maestria | Por categoria de item. Começa sem saber usar a arma: ela quebra, o que leva ao ferreiro, ao ouro e ao saque de coelho. Com o nível, a arma quebra menos e crita mais. Valem os números de hoje (400 golpes para o nível 2, cada nível custa ×1,435 do anterior, 15 níveis). | decidido; já no jogo |
| Raspão | Vale **50%** do dano (era 1/3). Vale para o arco e para as magias. | **feito** (`game.json`: `fraco` do arco e de `magias`) |
| Maestria e proficiência | Viram **um conceito só: maestria**. Magia e milagre também têm maestria. Resultado da magia: cheio (100%), raspão (50%) ou falha (0%). | decidido; a construir |
| Magias na Maestria | **Revitalizar** é da magia branca e **Bola de fogo** é da magia negra (o autor chama de magia negra, não escura). Cada magia tem a sua maestria (a proficiência de hoje), mostrada no carrossel. | **feito** (`game.json`: `destino.categorias` → `magias`) |
| Famílias e osmose | Cada 3 golpes numa categoria dão 1 ponto nas categorias da mesma família (espada → espada de duas mãos e machado; arco → besta). Armas mistas (cetro, massa) repartem os pontos entre categorias. | decidido; a construir |
| Famílias | Lâminas, concussão, longa distância, magia branca (cura, suporte, fortalecimento), magia negra (arcana, demoníaca...) e fé (milagres). Magia vermelha fica de fora por enquanto. Categorias: arco, besta, massa, cetro, espada, machado, martelo. | decidido |
| Árvore | Sem classe fixa. Pontos vêm do **nível** e são ligados a um "ponto de bênção/karma" (ideia que já devia estar no Echad). Custo **proporcional**: cada ponto comprado encarece todos os próximos, e o custo só depende de quantos pontos a pessoa já tem (especializar e abrir frentes custam igual). | decidido |
| Linhagem (a árvore) | Nome: **Linhagem**. O autor não gostou do sol de 5 raios: ficou o **estilo Path of Exile**, um grafo grande de nós que se arrasta e amplia. Cinco pontos iniciais (Guerreiro, Arqueiro, Mago, Battle Mage, Monge), um por zona; as cartas têm **nomes próprios** (não são o tarô) e aparecem ao escolher o ponto inicial. **Precisa entrar na lore.** | **feito em teste** (grafo com nós de placeholder; ver abaixo) |
| Tela Personagem | Três abas: **Equipamento**, **Bolsa** e **Destino**. O boneco (palito, placeholder) aparece só na aba Equipamento, ao lado das peças equipadas; no futuro as peças se encaixam nele, para mostrar no hub e nas zonas de PvP. A **Bolsa** só gerencia itens e se divide em **Equipamento**, **Itens** e **Itens-chave** (missão), com o botão **Ordenar** (por tipo e por nome). O texto do item aparece ao tocar (celular) ou passar o mouse (PC). **Destino** se divide em **Maestria** (carrossel infinito por categoria, com "?" nas que ainda não existem), **Atributos** (somar e diminuir pontos, 5 por nível) e **Linhagem**. | **feito** (aba Destino e subabas, bolsa, boneco, dica do mouse) |
| Ciclos | A cada expansão (cerca de 6 meses) o jogo reinicia as builds. Ciclo = o que se joga; expansão = ciclo novo lançado. A partir do 2º ciclo libera a viagem à **capital**, onde **treinadores** sobem a maestria da classe escolhida até um nível (5 ou 8, de 15), para a pessoa não refazer tudo. | decidido; nível do treinador em aberto |

### Linhagem de teste (2/12/2026): tudo placeholder, mexa em `game.json` → `destino.linhagem`
- 85 nós em 4 anéis de 20 + 5 pedras-chave no centro; cada setor tem um tema de bônus (efeitos que o jogo já entende: dano, vida, defesa, crítico...).
  **Os bônus valem de verdade nos números do personagem**, para dar para testar.
- Regras usadas (provisórias, do que foi dito): o 1º nó é um ponto inicial grátis; os outros precisam encostar num nó comprado; o custo sobe
  a cada nó comprado (`custo.base` × (1 + `custo.cresce` × comprados), arredondado para cima); só se devolve um nó que não desliga o resto.
- Pontos: `pontosBase` 6 + `pontosPorNivel` 3 por nível acima do 1. **Esses números não foram decididos**; no Menu → modo desenvolvedor há
  "Ganhar 10 pontos de linhagem" para testar.
- Código: `js/sim.js` (seção "linhagem", `NZ.calc.linhagem`, e `stats()` soma os bônus) e `js/ui.js` (`renderLinhagem`).

### Atributos Magia e Fé, e os milagres (ditos pelo autor em 4/12/2026)
- **[decidido]** As magias gastam **só mana**; o tempo de espera fica só para os milagres.
- **[decidido]** **Magia**: cada ponto dá +4% no dano das magias **sobre o valor atual** (acumula: 1,04 elevado aos pontos) e +0,3% na
  recuperação de mana. (A leitura "+4% sobre o atual" é de Claude, a partir de "relativos ao atual e não ao total".)
- **[decidido]** **Fé**: os milagres começam com 5% de chance e cada ponto soma **5% da chance atual** (não do total): o primeiro
  ponto leva de 5% a 5,25%; quando estiver em 7%, o próximo soma 0,35%; em 10%, 0,5%. Acumula como a Magia. (Mudado em 4/12/2026:
  antes cada ponto somava 0,5% do total, rápido demais.)
- **[decidido]** Dois milagres: **Apagar** (extingue um inimigo da existência) e **Bênção divina** (cura qualquer alteração de estado,
  hoje só o veneno, e devolve a vida inteira). Sem meio-termo: ou acontece ou não.
- **[decidido]** Falhar um milagre não tem efeito ruim: não conta como ataque, e o inimigo nem percebe.
- **[decidido]** Milagres não têm maestria nem proficiência: só a Fé decide.
- **[decidido]** (4/12) Os milagres vêm da Linhagem: a **Bênção divina** fica no começo da zona do Monge (no lugar do Punho Sagrado)
  e o **Apagar** perto do fim (no lugar da Penitência). Sem o nó comprado, o milagre aparece com cadeado na barra e não sai.
  (A escolha de quais habilidades do Monge sair é de Claude.)
- **[decidido]** (4/12) No Apagar, a chance depende da diferença entre o nível do jogador e o da criatura: quase impossível
  5 níveis acima, relativamente grande 20 abaixo. Números provisórios em `milagres.diferenca`.
- **[decidido]** (4/12) As magias também vêm da Linhagem, as duas no começo da zona do Mago: **Revitalizar** no lugar do Dardo
  Arcano e **Bola de fogo** no lugar da Lança de Fogo. Sem o nó comprado, a magia aparece com cadeado e não sai (nem a macro usa).
  Animações: a Bola de fogo sai da mão, voa até o bicho e explode em brasas (se falha, se apaga numa fumaça no meio do caminho);
  o Revitalizar, cruzes verdes subindo (em você, um brilho verde nas bordas da tela). (Desenho de Claude, provisório.)
- **[decidido]** (4/12) Os dois milagres têm animação: a Bênção, coluna de luz dourada (em você, um brilho dourado na tela);
  o Apagar, um clarão e um anel escuro que se fecha. (O desenho das animações é de Claude, provisório.)
- **[decidido]** Cada tentativa, certa ou não, esgota e põe o milagre em espera (é um recurso extra, não algo com que se conte).
- **[dúvida]** As esperas de 60 s (Apagar) e 120 s (Bênção) e o alcance de 10 do Apagar são **provisórios, de Claude**. Os ícones também (✕ e ☼).
- Como testar: comprar os nós na Linhagem (no modo desenvolvedor, "Ganhar 10 pontos de linhagem" ajuda); as teclas 1 a 9 seguem a
  barra rápida. Para sentir a progressão, no modo desenvolvedor cada carta da Maestria tem "+1 nível (teste)".
- **[decidido]** (4/12) Não há mais "magias de teste" nem a escolha entre mana e espera: as magias gastam só mana e os milagres
  só esperam; o que libera é o nó da Linhagem.
- Código: `data/game.json` (`attributes.magia`, `attributes.fe`, `milagres`), `js/sim.js` (`stats()` com `mult`, `chanceMilagre`, `milagre`)
  e `js/ui.js` (barra de magias, `renderMaestria`).

### Finta e alcance do troll (ditos pelo autor em 5/12/2026)
- **[decidido]** Na finta (o tempo em que o bicho arma o bote, `prepara`), ele fica vermelho, além de abaixar.
- **[decidido]** O troll chega 20% mais perto antes de atacar, mas o alcance continua 2,1 (`chega` 0,8 em `fauna.troll`).
  Esses 20% são a **janela de esquiva**: durante a finta, quem sair do alcance escapa do golpe.
  Para dar tempo de reagir, a finta do troll passou de 0,18 s para 0,4 s (`prepara`). Depois, em 5/12, para 0,25 s: 0,4 s deixava fugir fácil demais. E de novo para 0,18 s (5/12).
- **[decidido]** Troll: +15% de dano (8–12 para 9,2–13,8) e +30% na recarga do ataque (3 s para 3,9 s).
  Depois, a recarga foi para **8 s**: com 3,9 s, quem fugia um pouco já levava o próximo golpe recarregado.
- **[decidido]** Troll errático (refeito em 5/12): depois de tentar um golpe, há 30% de chance de, entre 1 e 3 s depois, ele se
  afastar e ficar rondando longe, de um lado para o outro, e só voltar a engajar quando o ataque recarrega. Não é armadilha: ir atrás
  dele não dispara nada; a ideia é a imprevisibilidade e obrigar o jogador a ir atrás dele, baixando a guarda. `isca` em `monsters.troll`.
- **[decidido]** Ao rondar, o troll fica parado no mínimo 2 s entre um movimento e outro (`pausa`; de 2 a 2,4 s).
- **[dúvida]** Números de Claude: afasta-se por 1,2 a 2 s a 70% da velocidade dele; enquanto ronda longe, a perseguição não conta para desistir.
- **[decidido]** Troll, arrancada (revisto em 5/12): só quando o ataque fica pronto (o engajamento). Nos 3 primeiros segundos ele corre 30% mais rápido que o jogador, até a tentativa de golpe (acertando ou não), e aí desacelera; enquanto o ataque recarrega, só ronda.
  Sem alcançar nos 3 s, persegue mais 5 s (contados só com o jogador fugindo) e desiste.
  Encostar no jogador renova a perseguição. O jogador numa zona segura faz o troll desistir na hora (`arrancada` em `monsters.troll`).
- **[decidido]** Troll: o golpe no jogador que foge de costas (andando e de costas para ele) acerta só 30% das vezes (`costas`). Quando erra assim, nada aparece: o jogador não fica sabendo.
- **[dúvida]** Escolhas de Claude: a zona segura é o círculo da praça (`plaza.r`), porque o jogo ainda não tinha zona segura; ao desistir,
  o troll volta para casa com a vida cheia e fica 6 s sem atacar, igual a quando passa da guia (`leash`); "encostar" é estar a até
  0,5 além do alcance.

### Mapa de teste só com o troll (5/12/2026)
- **[decidido]** O mapa de teste (`data/teste.json`) ficou só com as paredes (a mata do limite) e o troll: sem moradores, quadro de avisos,
  árvores, pedras, arbustos, coelhos, pasto e os outros bichos. A praça continua existindo como zona segura e lugar de acordar.
  O mapa antigo está no histórico do git, se precisar voltar.

### Rondar ao agrar e onde o troll para ao se afastar (5/12/2026)
- **[decidido]** Qualquer bicho bravo, ao agrar, não vem mais correndo para parar do nada a uma distância: começa a rondar de onde está até o primeiro ataque.
- **[decidido]** Ao se afastar depois de um golpe (isca, 30%), o troll para: perto do jogador 20%, na distância atual 30%, mais longe 30%, entre a atual e a mais longe 20%. Parando perto ou na atual, pode se afastar de novo; mais longe (ou no meio), não.
- **[dúvida]** Números provisórios meus: "mais longe" = distância atual + 3,5 m; "perto" = 0,8 a 1,5 m além do alcance; a nova chance de se afastar usa a mesma isca (30%, 1 a 3 s depois); a parada intermediária também não se afasta de novo.

### Ícone de ataque no lugar da barra (5/12/2026)
- **[decidido]** Saiu a barra de combate do meio da tela. No lugar, um ícone circular embaixo, no centro, com uma espada de ponta, riscos de movimento saindo da lâmina: enche em preenchimento radial (como um relógio) até o próximo ataque; carregado, fica dourado, dá um lampejo e brilha pulsando.

### Dano sem cor e cone de ataque (5/12/2026)
- **[decidido]** Quem leva dano não pisca mais em vermelho: treme de um lado para o outro (0,3 s). O vermelho fica só para a finta, para não confundir quando os dois ataques saem juntos.
- **[decidido]** O jogador só ataca quem está num cone à frente dele (`combat.cone`): bicho às costas ou do lado não leva golpe.
- **[dúvida]** Números de Claude: o cone tem 60° para cada lado (120° no total); o tremor dura 0,3 s, com até 7 cm para cada lado.

- **[decidido]** Alcance do golpe do troll aumentado de 2,1 para 2,5 m (5/12); ele continua chegando 20% mais perto (2 m) antes da finta.
  **[dúvida]** O valor 2,5 (+20%) foi escolha de Claude: o usuário pediu para aumentar sem dizer quanto.

- **[decidido]** Troll passivo (só rondando) apenas na primeira interação, até a primeira tentativa de golpe. Depois, enquanto o ataque recarrega, se o jogador se afasta ele acompanha no passo do jogador, sem passar (`acompanha`).
  **[dúvida]** Escolha de Claude: ele acompanha até o anel em volta do jogador (alcance + 2,4 m); se ele mesmo tinha se afastado (isca), mantém a distância que escolheu; no meio do recuo e do afastamento, não acompanha.

### Painel de ajuste no mapa de teste (7/12/2026)
- **[decidido]** No mapa de teste há um botão "Ajustes": barras para mexer, com o jogo rodando, nos números do troll (velocidade, alcance, finta, recarga, dano, arrancada, costas, isca, onde para ao se afastar, pausa, agrar, vida), na velocidade do jogador e no cone de ataque. Os valores ficam guardados no aparelho até "Restaurar"; "Copiar valores" copia o que mudou para colar no chat e ir para o game.json. "Renascer o troll" o põe de volta em casa com a vida cheia.
- **[decidido]** No mesmo painel, qualquer equipamento com um clique: põe na bolsa e veste (arco já vem com 50 flechas). Só existe no mapa de teste.

## Em estudo (ainda não decidido)
- **[dúvida]** Profissão (fundição para consertar armas sem o ferreiro, com kits de reparo escassos): ainda pensando, não é determinante.
- **[dúvida]** Em vez de a arma quebrar de repente, a durabilidade cair muito rápido (por exemplo, 2% depois de 14 ataques) para dar tempo de reparar.
- **[dúvida]** O que o ouro faz entre um ciclo e o outro.
- **[dúvida]** Se os nós da árvore também dão atributos.
- **[dúvida]** Nome definitivo de "Destino" (provisório).
- **[dúvida]** Os nomes das cartas (O Baluarte, O Caminhante, A Chama Velada, O Fio e a Chama, O Pastor) são **sugestão de Claude**; o desenho é só um símbolo. A lore decide.
- **[dúvida]** Nenhum item do jogo é "item-chave" ainda: a aba existe vazia. Para marcar um item, é só pôr `"chave": true` nele em `game.json`.
- **[dúvida]** A osmose entre categorias da mesma família (1 ponto a cada 3 golpes) ainda não foi feita; o carrossel só mostra a família.

## Em aberto
- **[dúvida]** A entrega ficou como `?mapa=teste` (mesmo jogo, mapa e saves de teste), escolha de Claude para poder começar; o autor confirma
  ou pede outra forma.
- **[dúvida]** Onde fica o GDD e em que formato, para ligar a este registro.
