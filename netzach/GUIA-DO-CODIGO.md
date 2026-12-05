# Netzach · guia do código

Onde está cada coisa, para mexer sem precisar de ajuda. O jogo é JavaScript puro (ES5, sem compilação): editou, salvou,
recarregou o navegador. Textos e comentários em português.

## Regras de ouro
1. **O dia a dia vai no ramo `dev`**; a `main` é o que está no site. Commit e push no `dev` não mudam o site.
2. **Publicar** (só quando o dono do jogo pedir): rode os testes (abaixo), escreva a notícia em `noticias/fonte.mjs` (na raiz do site) a partir
   de `MUDANCAS.md`, rode `node netzach/tools/montar_noticias.mjs` (monta uma página por notícia e o carrossel), zere o `MUDANCAS.md`, commite no `dev` e rode
   `powershell -ExecutionPolicy Bypass -File netzach\tools\publicar.ps1` na pasta do site (com `-Testar` ele só mostra o que iria).
   Ele troca a versão, junta o `dev` na `main` e envia. Espere uns 2 minutos e confira a versão no Menu do jogo.
3. **Toda publicação troca a versão** (o `publicar.ps1` já faz, com `tools/versao.ps1`), senão quem já jogou fica com arquivos
   velhos (o Cloudflare guarda js e css por 4 h). Se mexeu na arte (`art/`), troque também o `?a=` em `js/view.js`.
4. **Save:** mudou o jeito de guardar algo no save? Aumente `FORMATO_SAVE` em `js/sim.js` e escreva a conversão em
   `MIGRACOES` (está explicado lá); ninguém perde o progresso. **Não mexa em `SAVE_VER`** (`js/ui.js`): com
   `settings.resetSaveOnNewVersion` ligado, mudar apaga os saves de todo mundo (fica só para emergência; hoje está desligado).
5. Os arquivos do site são públicos: nunca coloque senha ou chave secreta no código. A única exceção é a chave **publishable** (ou "anon") do Supabase em `js/conta.js` e `js/erros.js`, que é feita para ficar à vista; a `secret`/`service_role` nunca.

## Testar no seu computador
Abra o PowerShell na pasta do site e rode:
```
powershell -ExecutionPolicy Bypass -File netzach\tools\servidor.ps1 -Root . -Port 8080
```
Depois abra `http://localhost:8080/netzach/`. Para parar, feche a janela do PowerShell (ou Ctrl+C).
No console do navegador (F12), `NZ.debug.state()` mostra o estado do jogo (ex.: `NZ.debug.state().player.inv.moeda = 500`
para testar lojas) e `NZ.debug.view()` a cena. O Menu tem um modo de testes escondido: clique 5 vezes seguidas na palavra
"Netzach" no topo do Menu. O mesmo atalho no "Netzach" do menu inicial mostra o botão "Modo livre" em Criar personagem (o menu inicial só oferece a campanha).

**Testes automáticos:** com o servidor ligado, abra `http://localhost:8080/netzach/testes/`. Em segundos eles conferem os dados
(todo item, missão, conversa, figura e cena citados existem) e a simulação (jogo novo, save que abre igual, save antigo que
converte, 20 minutos jogando sozinho, compra, venda, missão, nível, poção). Verde = pode publicar. Teste novo: `testes/testes.js`.
Sem navegador, na pasta `netzach` (precisa do Node; `npm install` na primeira vez):
- `npm run testar`: os mesmos testes, em 2 segundos;
- `npm run verificar`: o verificador de código (ESLint, regras em `eslint.config.js`) procura erro de digitação, variável que
  não existe e código que nunca roda.
O `publicar.ps1` roda os dois e não publica se algum falhar. As ferramentas de Python (`tools/*.py`) rodam com o Python 3.13
instalado em 10/11 (com Pillow, numpy e scipy).

**Erros dos jogadores:** `js/erros.js` manda cada erro de código que acontece no jogo de alguém para a tabela `erros` do
Supabase (painel → Table Editor → erros), com versão, aparelho e onde foi. A tabela é criada por `supabase/erros.sql`.

## As páginas do site
- **Notícias:** o texto fica só em `noticias/fonte.mjs` (os campos estão explicados no topo): seções, tabelas, antes e agora,
  pontos em aberto e o que mudou depois. `node netzach/tools/montar_noticias.mjs` gera `noticias/<slug>.html`,
  `noticias/index.html` e `noticias.js`; não edite esses à mão. Figuras do topo: `noticias/img/` (recortes do atlas).
- **Feedback e Quem somos:** `feedback.html` e `quem-somos.html`. O envio (`feedback.js`) vai para a tabela `feedback` do
  Supabase; o que vem de uma notícia começa com `[Notícia: título]`. Estilo em `noticia.css`, junto de `portal.css`.

## Os arquivos
| Arquivo | O que tem |
|---|---|
| `index.html` | Estrutura da tela: HUD, janelas (mapa, personagem, conversa, menu, tela inicial), textos do tutorial no Menu. |
| `css/netzach.css` | Aparência: pergaminho (o grão do papel é `css/grao.png`, gravado por `tools/gerar_grao.mjs`), botões, janelas, ajustes de celular (`body.touch`) e de controle (`body.pad`). |
| `data/game.json` | **Regras e números do jogo** (o mais fácil de mexer). Detalhes abaixo. |
| `data/vila.json` | **Planta do mundo**: posições de tudo. Detalhes abaixo. |
| `js/sim.js` | A simulação: combate, coleta, macro, missões, lojas, equipamento, atributos, conversão de saves antigos. Não desenha nada. |
| `js/view.js` | O desenho 3D: construções, chão, plantações, figuras, céu, espada na mão, clique nas coisas. O jogo tem de rodar sem placa de vídeo (o navegador desenha pelo processador): no `Renderer`, peças de perto para longe e o céu por último, conta de luz no vértice, três programas. Se o contexto WebGL cai, `monta` refaz tudo. |
| `js/ui.js` | Interface: tela inicial e saves, laço do jogo, HUD, mapa, janelas, lojas, teclado, mouse e toque. |
| `js/controle.js` | Controle (Xbox/gamepad): botões, foco nas janelas, cursor do mapa, câmera invertida. |
| `js/campanha.js` | **Campanha** (modo história): lê `data/campanha.json`, mostra falas e escolhas, aplica os efeitos e conduz o que cada cena faz no mundo (tabela `ROTEIRO`, pelo id da cena). |
| `js/som.js` | **Sons feitos por código** (provisórios): as trilhas em `TRILHAS` — `menu`, a da tela inicial, medieval e épica (~94 s; a forma em `FORMA` e os acordes em `AC`, o tema em `TEMA`, o que toca em cada parte em `compassoMenu`; a teoria por trás está no comentário de lá), e `campo`, a calma do começo da campanha (24 s, tabela `CICLO`); `NZ.som.musica('menu' / 'campo' / false)` troca, o vento e o trigo farfalhando perto do campo (`campo`, números em `AMB`; quem calcula distância e lado é `ambiente` em `js/ui.js`), as crianças rindo, o toque de missão completada e os sons de navegação nos menus. Volume em `VOL`. A tela de Configurações (botão no menu inicial) liga e desliga o som e acerta o volume da música e dos efeitos (`NZ.som.volume`), guardados no navegador. As trilhas não tocam nota por nota: ao abrir, cada uma é gravada em pedaços (`OfflineAudioContext`, seção "trilhas gravadas"), com as mesmas notas e efeitos, e o jogo só toca as gravações (ao vivo, o processador fraco não dava conta e o som chiava). Mudou uma trilha? Nada a fazer: ela é gravada de novo a cada abertura. No celular o áudio usa um buffer maior e eco mais curto, destrava no fim do toque e para quando a aba some. |
| `data/campanha.json` | As cenas do roteirizador num arquivo só. **Não edite**: é gerado por `tools/montar_campanha.ps1` (ver "Campanha" abaixo). |
| `js/conta.js` | Conta do site (Supabase): entrar, criar conta, sair, trocar senha e gravar/ler os saves na nuvem. Também a vez do aparelho (`sessao`: um aparelho por vez, tabela criada por `supabase/sessoes.sql`; a lógica fica em `js/ui.js`, seção "um aparelho por vez"). Usado também pelo portal. O endereço e a chave do projeto ficam no topo. A tabela é criada por `supabase/conta.sql` (na raiz do site). |
| `js/ceu.js` | Céu: cores de cada hora, sol, lua, estrelas, nuvens e montanhas. |
| `sw.js`, `manifest.webmanifest`, `icons/` | App instalável no celular e abertura sem internet. |
| `art/` | Imagens que o jogo carrega: `sprites.png` (figuras), `walls.png` (texturas), `atlas.json` (onde cada figura está e as animações), montadas por `tools/montar_atlas.py`. Fontes: `art/fonte/*.aseprite` (desenho à mão) e `art/gerado/` (arte provisória feita por código). Ver "Arte". |
| `tools/` | Ferramentas: `gerar_arte.py` (desenha a arte provisória), `montar_atlas.py` (monta o atlas com a arte do Aseprite; `aseprite/` tem o script do Aseprite que ele usa), `verificar_trilhas.py` (confere os caminhos dos moradores), `gerar_icones.py` (ícones do app), `gerar_grao.mjs` (o grão do papel, `css/grao.png`), `servidor.ps1` (servidor de teste), `versao.ps1` (troca a versão em todos os lugares), `publicar.ps1` (junta o `dev` na `main`). |
| `js/erros.js` | Registro de erros dos jogadores (ver "Testar no seu computador"). Carrega antes de todos. |
| `testes/` | Testes automáticos dos dados e da simulação (abra pelo servidor de teste). |
| `PENDENCIAS.md` | O que falta fazer. |
| `PLANO.md` | O plano para frente: mundo grande, arte animada, eventos, regiões, raid e boas práticas. |
| `MUDANCAS.md` | O que mudou desde a última publicação; vira a notícia do site. |
| `LORE.md` | A história da vila: quem é quem, lugares, ganchos para missões e o que ainda está para decidir. |

## "Quero mudar…" → onde mexer
### Números e regras (`data/game.json`)
- **Jogador** (`player`): vida inicial e por nível (`hpBase`, `hpPerLv`), velocidade (`walkSpeed`), poção (`potionHeal`),
  XP por nível (`xpPerLevel`), pontos por nível (`pointsPerLevel`), itens e arma iniciais (`startItems`, `startEquip`).
- **Itens** (`items`): nome, `price` (quanto o comerciante paga), `buy` (quanto a loja cobra). Armas: `dmg` [mínimo, máximo],
  `reach` (alcance em metros). Roupas: `def` (defesa). `bonus` dá extras (`magiaDano` e `milagre` multiplicam: 1.15 = +15%;
  os outros somam).
- **Classes de arma** (`weaponClasses`): espada, machado, martelo, cetro, arco (arco usa flechas). Cada classe tem a sua maestria
  e a sua carta no carrossel (`destino.categorias`, com o mesmo id). O cetro é a arma de quem conjura: dá `magiaDano` e `manaRegen`.
  O golpe na tela de cada classe fica em `GOLPES`, em `js/view.js`.
- **Qualidade e raridade** (`qualidade`, `raridade`, `maestria`): os nomes de cada nível (pelo gênero do item, `g` em `items`),
  a chance de a arma quebrar por golpe (`quebra`), a durabilidade da defesa (`dur`), o multiplicador dos modificadores
  (`mult`), o do preço (`preco`), a cor e os pesos do sorteio no saque. A maestria tem `niveis` por classe de arma (todos começam no 1; o 2 custa `golpes`, cada um
  `cresce` vezes o anterior; na macro o ataque vale `macro`); no último, tira `corte` da chance de quebrar e soma `critico` (`criticoMacro`
  com a macro) ao crítico. O ritmo de cada classe e o acerto do arco ficam em `weaponClasses`. Bicho com `prepara` para antes do golpe (a finta).
- **Magias** (`magias`): mana (só mana, sem espera; decidido em 4/12), acerto e a lista; no milagre Apagar (`milagres`), a chance (base x Fé) vai vezes o multiplicador de milagres da criatura (`monsters.*.milagre`, 1 se faltar) e vezes a diferença entre o nível do jogador e o dela (`monsters.*.nivel`, `milagres.diferenca`; `chanceMilagre` e `fatorNivel`, em `js/sim.js`). Magias e milagres saem só com o nó da Linhagem comprado (nó com `magia` ou `milagre`, `sabeMagia` e `sabeMilagre` em `js/sim.js`); as animações ficam em `animaMilagre`, `animaBola`, `animaCura` e `animaEm` (`js/ui.js`) e `#fx .anima` (`css/netzach.css`). Barra rápida (`st.magias.barra` e `clique`, em `js/ui.js`, perto de `magiaHud`): magias e milagres; um clique e dois cliques nos positivos (cura e bênção: modo alvo ou em si), botão direito configura; A barra e a mana aparecem quando o jogador aprende a primeira magia ou milagre (`temMagia`). No modo desenvolvedor, cada carta da Maestria tem "+1 nível (teste)" (`botaoSobe`, em `js/ui.js`). Contas em
  `js/sim.js`, `lanca`. A proficiência usa a escada da maestria. Um bicho deixa equipamento com `{ "equip": [itens], "chance" }` em `drops` (pode trazer pesos
  `qualidade` e `raridade`). Uma missão pode dar uma peça certa com `item~qualidade~raridade` em `reward.items`.
- **Durabilidade e conserto** (`oficina`): o desgaste por golpe recebido, os tipos de casa cuja peça quebrada vai para a bolsa
  (`paraBolsa`), e os preços de reparar, restaurar e revender. Um NPC conserta com o serviço `{ "type": "oficina", "reparar":
  true, "restaurar": true }`.
- **Estoque das lojas** (`lojas` e o serviço `shop` dos NPCs): `items` = consumíveis sem limite; `fixos` = uma peça boa e comum,
  reposta todo dia; `rotativos` = sorteados todo dia (quantidade em `lojas.quantidade`, qualidade e raridade em
  `lojas.niveis`, pelo `nivel` da loja: `comum` ou `escolhida`); `unicos` = `{ item, chance }` por dia.
- **Pedra de amolar** (`items`: `usos`, `afia`): quantas vezes afia e o efeito de cada uso.
- **Atributos** (`attributes`): o efeito de cada ponto (`per`), o limite (`cap`) e a descrição mostrada no jogo (`desc`).
- **Combate** (`combat.armorK`): quanto a defesa reduz o dano. **Posturas** (`stances`): ofensiva e defensiva.
- **Monstros e animais** (`monsters`): vida, dano, velocidade, XP, o que deixam cair (`drops`), tempo para renascer
  (`respawn`), em que ponto da região nascem (`spot`) e quantos (`count`), raio de ataque (`aggro`), veneno (`poison`),
  fuga dos veados.
- **Recursos** (`nodes`): árvores e veios: tempo de coleta e o que dão.
- **NPCs** (`npcs`): nome, fala, e o que vendem e compram (`services`: `shop` = loja, `sell` = compra do jogador).
- **Pessoas** (`pessoas`): nome de cada morador e, quando houver, saudações (`ola`) e assuntos (`temas`). As falas
  provisórias saíram em 17/11; hoje ninguém tem fala própria.
- Não há briga com a vila: o protagonista é da vila e não ataca os moradores (ver `LORE.md`). O sistema de briga, morte e
  substitutos saiu do código em 17/11; um save antigo perde a briga, os feridos e os mortos ao carregar (`NZ.settle`,
  em `js/sim.js`), e quem já tinha substituto fica com o nome dele (`st.nomes`).
- **Macro** (`macro`): as regras automáticas. **Diárias** (`daily`): missões do quadro, horário de reinício e recompensas.
- **Missões** (`quests`) e **conversas** (`dialogues`, `_textos`).

### Lugares (`data/vila.json`)
Coordenadas em metros: `x` cresce para o leste, `z` para o sul; o centro da praça é (0, 0). `rot` gira em graus.
- `bounds`: metade do tamanho do mundo (120 = 240 × 240 m), fixo.
- `limite`: a borda jogável, um polígono `[x, z]` que segue a linha preta do rascunho do mapa (10/11). Fora dele tudo
  bloqueia (`World`, em `js/sim.js`) e começa a mata do limite (`limite`, em `js/view.js`), que acompanha a curva.
- `buildings`: construções (`type`, `x`, `z`, `rot`). Os tipos são desenhados em `js/view.js`
  (`church`, `smith`, `bar`, `casaSenhor`, `padaria`, `forno`, `alfaiate`, `moradia`).
- `npcs`: onde cada NPC fica parado. `props`: quadro de avisos e baú.
- `plaza`, `avenue`, `road`, `streets`, `gate`: praça, avenida, estrada, ruas e portão. A praça é a rotatória do
  cruzamento: a avenida (leste-oeste) para na borda dela, dos dois lados (`semPraca`, em `js/view.js`).
- `pasture` (pasto das vacas) e `folds` (aprisco das ovelhas): as únicas cercas. `fields`: plantações.
- `rios`: o rio (5 m) e o braço dele (3,6 m), curvas `[x, z]`; a água bloqueia. `travessias`: a ponte (no caminho de
  terra que sai da avenida para o oeste) e os vaus de pedras, onde dá para atravessar. Desenho em `rios`, `ponte` e `vau`
  (`js/view.js`); a água corre no sombreador (`vf = 2`, em `VS`).
- `regions`: floresta, pedregal e campina, cada uma um polígono (`poly`, pode passar do limite), com pontos marcados
  (`spots`) para os animais e `label` (onde o nome fica no mapa). A divisa entre dois terrenos é um degradê pontilhado:
  `mascaraTerrenos` em `js/view.js` pinta uma máscara (largura do degradê em `MASCARA.transicao`) e o sombreador (`FS`)
  mostra cada chão onde a máscara manda. `World.terreno(x, z)` diz o terreno de um ponto.
- `trees`, `rocks`, `boulders`, `bushes`, `rabbits`: árvores, veios, pedras grandes, arbustos e coelhos.
- `walkers` (moradores que andam), `trails` (os caminhos deles), `cows` (vacas); as ovelhas ficam em `folds` → `flock`.
- `interiores`: a sala de cada construção (porta, teto, paredes, luzes e móveis `moveis`). Os móveis são desenhados pela
  tabela `MOVEL` em `js/view.js`.
  **Depois de mexer em ruas, construções ou caminhos, rode** `tools/verificar_trilhas.py` para ver se alguém atravessa parede.
  **Construção com interior:** o canto dela (centro menos metade da largura, e centro menos metade do fundo) precisa cair em
  meio metro (…,5), senão a parede cai no meio de uma casa da grade e a porta não abre. Os testes avisam qual está errada.

### Mapa de região (teste, com relevo)
- **Abrir:** `http://localhost:8080/netzach/?mapa=regiao`. O jogo lê `data/regiao.json` em vez de `data/vila.json`. Os saves
  desse modo ficam em espaços próprios (`...-regiao-...` no navegador) e **não vão para a nuvem**: o teste não mexe no progresso de verdade.
- **De onde vem:** do editor de mapas do roteirizador. Exporte o mapa inteiro (o mesmo `.json` que o botão "Importar .json"
  aceita) e rode, na pasta `netzach`: `python tools/importar_mapa.py <mapa.json>`. A ferramenta junta a vila do jogo (pessoas,
  salas, campanha, plantações, pasto) com o mapa do editor em volta, deixa o chão da vila plano e na altura 0 e tira o que o
  editor pôs em cima dela.
- **No código:** `World.lerRelevo` e `World.alt(x, z)` em `js/sim.js` (a água parada bloqueia; o A* roda numa janela em volta da
  origem e do destino); em `js/view.js`, `ALT`, `chaoQuadro` (o chão em blocos de 64 m montados perto de quem olha), `texTerreno`
  (a pintura do editor vira a cor do chão, no sombreador com `pin`), `pecaMapa` (torres, ruínas, cavernas...) e `muralhaMapa`.
  Névoa mais longe nesse modo (`env.fog`), para a Muralha aparecer.
- **Ainda não:** o mapa grande (M) não pinta o chão do relevo; os bichos não sobem morro de propósito (andam no plano e são
  desenhados na altura do chão); peças do editor têm desenho provisório.

### Campanha (modo história)
- **Escrever cenas:** no roteirizador. Exporte para a pasta `netzach` (as cenas vão para `cenas/`, mais `projeto.json`), e rode
  `powershell -ExecutionPolicy Bypass -File netzach\tools\montar_campanha.ps1` na pasta do site: ele junta tudo em
  `data/campanha.json`, que é o que vai para o site (`cenas/`, `projeto.json`, `variaveis.json` e o `README.md` do roteirizador
  ficam fora do git). O servidor de teste (`servidor.ps1`) já roda a ferramenta ao abrir.
- **O que cada cena faz:** cena sem roteiro funciona sozinha (falas uma a uma; escolhas viram botões; sem escolhas, o capítulo
  acaba). Cena que acontece no mundo (andar até a figura, colher, a carroça) ganha uma entrada em `ROTEIRO`, em `js/campanha.js`,
  com o mesmo id da cena; ela usa as escolhas pela ordem do roteirizador (`segue(c, 0)` = a primeira).
- **Variáveis:** `moedas` = moedas da bolsa, `experiencia` = experiência (sobe de nível como sempre), `nivel` = nível; outras
  ficam guardadas no save (`st.camp.vars`). Condições: `{ variavel, op, valor }` ou o texto `moedas >= 5`. Nos textos,
  `(Nome)` vira o nome do personagem, e a fala de "protagonista" sai com o nome dele.
- **Lugares, números e textos do capítulo:** `data/game.json` → `campanha` (onde acorda, a figura, a carroça, quantos fardos,
  os 5 s parado, as missões, a dica de colheita de cada aparelho, a hora fixa do céu).
- **Hora:** na campanha e na tela inicial o céu fica parado na `campanha.hora`; só o modo livre segue o relógio de verdade.
- **Tela inicial:** o fundo é o começo da campanha: deitado no trigo, olhando o céu (`deitado` em `View.prototype.render`,
  altura e ângulo em `DEITADO`, em `js/view.js`). O trigo balança com o vento no sombreador (`VS`, `vf`), no campo inteiro.
- **Sons:** feitos por código em `js/som.js` (sem arquivos). A campanha pede pelo nome em `som()` (`SONS`, em `js/campanha.js`). O navegador só toca som depois do primeiro clique ou tecla, então a música da tela inicial começa aí.
- **Fim do capítulo:** o save marca `st.camp.fim`; quem abre esse save depois começa na praça. A cena do pasto ainda vai ser ligada.
- **Sem macro até o mundo aberto:** enquanto o capítulo não termina, a macro não existe: `semMacro()` em `js/ui.js` põe a classe `sem-macro` no `body`, que esconde tudo o que tem a classe `macro-ui` em `index.html` (botões Macro e Caminhada do mapa, ajuda e atalhos), e G, R e RB não fazem nada. Para esconder mais alguma coisa, dê a ela a classe `macro-ui`.
- **Rosto de quem fala:** ao lado de cada fala aparece a cabeça do personagem, recortada da figura dele no atlas
  (`View.prototype.retrato` em `js/view.js`; tamanho do recorte em `RETRATO`). A campanha acha o rosto pelo nome de quem fala
  (`rosto` em `js/campanha.js`): a figura e o fazendeiro usam os deles, e qualquer outro nome igual ao de uma pessoa da
  vila usa a figura dela. O protagonista (o jogador) e a narração não têm rosto. Tamanhos (PC e
  celular) em `.rosto` no `css/netzach.css`.
- **Testar uma cena:** no console, `NZ.debug.state().camp` mostra a cena e o passo.

### Código
- **Desenho de uma construção:** `js/view.js`, funções `church`, `smith`, `bar`, `casaSenhor`, `padaria`, `alfaiate`,
  `moradia`… Montagem do mundo em `View.prototype.buildStatic`; moradores e vacas em `buildAmbient`.
- **Altura das figuras** (pessoas, animais, árvores): `SIZE` em `js/view.js`.
- **Céu e horários:** `js/ceu.js`, tabela `HORAS` (cores por hora do dia); montanhas em `serra`.
- **Distância da névoa:** `js/view.js`, `fog: [45, 150]` (começa a 45 m e fecha em 150 m).
- **Combate:** `js/sim.js`, `Sim.prototype.strike` (um golpe) e `swing`; contas do personagem em `stats`.
- **Qualidade, raridade e quebra:** `js/sim.js`, seção "raridade e qualidade" (`variante` monta a ficha da peça `id~q~r` (`~g12` gasta, `~x` quebrada, `~u3` pedra com 3 usos)
  em `G.items`; `registraVariantes` faz isso ao abrir um save; `novaPeca` sorteia; `chanceQuebra` e `maestria`) e
  `Sim.prototype.usaArma` (rola a quebra e soma a maestria, em `swing`), `gastaDefesa` (em `hitPlayer`) e `quebrou`.
  Oficina: `consertos`, `conserta`, `custoConserto`. Lojas: `estoque` e `vitrine` (o dia é `st.daily.day`). Pedra: `afia`.
  Comparação com a peça equipada (janela do item na Bolsa): `atributos` e `atributosHtml` em `js/ui.js`, `.cmp` no CSS.
  Na tela: `itemLines`, `corRar`, `rarStyle`, `oficinaBox` e `shopBox` em `js/ui.js`; a borda colorida é `.sell-cell.rar` e a
  peça quebrada `.quebrada` no `css/netzach.css`.
- **Saque no chão:** `js/sim.js`, `deixaSaque`, `pegaSaque` e `macroSaque` (o que a macro pega: `st.saqueDeixa`); tempo e
  limite em `game.json` → `saque`. Janela e botão Saque da macro em `js/ui.js` (`openSaque`, `renderSaqueCfg`); o
  saquinho no mundo em `View.prototype.saqueQuadro` (`js/view.js`).
- **Música de combate:** `musicaCombate` em `js/ui.js` (quando entra e sai: `COMBATE_FIM`), `NZ.calc.perseguido` em `js/sim.js` (quem
  conta: bicho com `aggro` em `game.json`) e a trilha em `compassoCombate`, em `js/som.js`. Sons de quebrar: `QUEBRA`, em `js/som.js`.
- **Baile dos bichos:** `js/sim.js`, `chase`, `rodeia` (passos e pausas enquanto a barra enche) e `recua` (depois do ataque).
- **Coleta e macro:** a macro só caça animal manso (sem `aggro`) e foge de bicho bravo (`macroTick`, fase `foge`). `js/sim.js`, `finishGather`, `macroTick`, `decide` (a colheita das plantações usa a mesma coleta).
- **Animais perseguindo:** `js/sim.js`, `mobTick` (bichos), `chase` e `hitPlayer` (perseguir e bater).
- **Menu das pessoas e falas:** `js/ui.js`, procure por `pessoas` e `talk`.
- **Leite e lã:** `js/ui.js`, procure por `farm` (vacas e ovelhas); o tempo de cada animal fica em `st.farm`. Onde cada vaca e
  ovelha está em cada instante: `World.bichoEm` em `js/sim.js` (pelo relógio do jogo, o mesmo para o desenho e a macro, que
  usa a regra `fazenda`).
- **Interiores:** `js/view.js`, `MOVEL` (móveis), `salaQuadro` (qual sala aparece), e a luz da sala no sombreador (`FS`).
- **Lojas:** `js/sim.js`, `service` e `buyItem`; tela em `js/ui.js` (`sellBox`, `openSell`).
- **Janela Personagem:** `js/ui.js`, seção "personagem" (`openChar`, `renderEquip`, `renderBagTab`, `renderAttr`).
- **Ícones dos itens:** `js/ui.js`, `ITEM_ICONS`.
- **Mapa:** `js/ui.js`, `drawMap` (as salas e portas saem de `world.salas`); zoom inicial do mapa grande `MAP_OPEN` (50) e do minimapa `MINI_ZOOM` (80).
- **Teclas:** `js/ui.js`, procure por `KeyM` (M mapa, G macro, R regras, I/B personagem, T postura, F poção, E interagir).
- **Botões do controle:** `js/controle.js`, função `noJogo` (fora das janelas); velocidade da câmera em `OLHAR_X`/`OLHAR_Y`.
- **Saves:** um por personagem, até 10 por conta (ou por navegador, sem conta). `js/ui.js`, seção "save" (`SLOTS`, chaves `zg-vila-proto-v1-1` a `-10`;
  os 3 espaços de antes são as chaves 1 a 3 e viraram personagens sem conversão); a tela inicial (seção "tela inicial") lista os
  personagens, cria (com nome), entra e apaga (com confirmação). Na nuvem, `slot` de 1 a 10 (`supabase/conta.sql`). Conversão de saves antigos em
  `js/sim.js` (`NZ.migrate`, `NZ.migrateGear`, `NZ.settle`).
- **Uma aba só:** `js/ui.js`, seção "uma aba só". Abrir o jogo em outra aba faz a antiga salvar, subir o save para a nuvem (até 5 s), parar e passar o espaço aberto para a nova, que abre direto nele. A antiga mostra o aviso `#w-aba` (o navegador não deixa fechá-la sozinha). Só no mesmo navegador (BroadcastChannel). Em outro aparelho continua valendo a regra da nuvem acima.
  **Com conta**, cada conta tem as suas chaves (`zg-vila-proto-v1-u<id>-1`...), que espelham a nuvem: `nuvem()` acerta os espaços de todos os personagens na tela inicial (vence o lado que mudou; se os dois mudaram, o gravado por último) e `sobe()` manda o save aberto a cada minuto, ao esconder a aba e ao sair. Se outro aparelho gravou o mesmo espaço enquanto ele estava aberto, o jogo abre a versão de lá. O lado que perde nunca some: fica numa cópia (`NZ.debug.copias()` no console). Os personagens feitos sem conta passam para a conta ao entrar (num espaço livre dela).

## Arte
**A arte nova é desenhada no Aseprite**, um arquivo por personagem, em `art/fonte/<nome>.aseprite` (o nome é o da figura:
`ferreiro`, `faz_velho`, `menina`...). O jogo não lê esses arquivos: o montador junta tudo em `art/sprites.png` e
`art/atlas.json`.

**Como desenhar um personagem:**
1. Abra `art/fonte/<nome>.aseprite` no Aseprite. Ele já vem com a figura de hoje em todos os quadros, separados em marcas
   (as faixas coloridas em cima da linha do tempo):
   - `frente_parado` (1 quadro) e `frente_andar` (4 passos): de frente;
   - `lado_parado` e `lado_andar`: olhando para a **direita** da tela (o jogo espelha sozinho para a esquerda);
   - `costas_parado` e `costas_andar`: de costas;
   - opcional: uma marca `rosto` (1 quadro) com a cabeça desenhada em qualquer lugar: vira o retrato das falas (sem ela,
     o jogo recorta a cabeça da figura de frente).
2. Redesenhe por cima. A duração de cada quadro (clique com o botão direito no número do quadro → Propriedades) é a
   velocidade da animação no jogo. Não mude o tamanho da tela: 100 px = 1 m, e o pé fica na base.
3. Salve e rode, na pasta `netzach`: `python tools/montar_atlas.py`. Ele exporta pelo Aseprite, junta, comprime e troca a
   versão da arte (`?a=` em `js/view.js`). Recarregue o jogo.

Enquanto uma direção ou os passos estiverem iguais à figura de frente parada, eles ficam de fora e o jogo continua como
antes; o que você redesenhar entra sozinho. **Personagem novo:** copie `art/fonte/_modelo.aseprite` (vazio, com as marcas)
com o nome da figura. Para criar de uma vez o arquivo de toda pessoa que ainda não tem: `python tools/montar_atlas.py --criar-fontes`.

**No jogo:** `View.prototype.anima` e `direcao` em `js/view.js` escolhem o quadro pelo lado que a figura mostra à câmera
(dentro de 45° = frente ou costas) e se ela está andando; moradores, quem tem posto, atores da campanha e bichos já usam.

**Poses provisórias:** as 22 pessoas já têm costas, perfil e passos desenhados por código (`tools/gerar_poses.py`, a
partir da figura de frente e da ficha de cada pessoa em `FICHAS`: cabelo, barba, chapéu, roupa, o que leva na mão).
`python tools/gerar_poses.py` grava de novo os arquivos do Aseprite (todos, ou só os nomes que você passar; `--previa` só
desenha a folha de conferência). **Ele grava por cima:** depois de redesenhar alguém à mão, não passe essa pessoa por ele.

**Saquinho do saque:** `art/fonte/saque.aseprite` (48 x 48), desenhado uma vez pela função `saque` de `tools/gerar_arte.py`;
pode ser redesenhado à vontade no Aseprite (o `gerar_poses.py` não mexe nele).

**A arte provisória (feita por código)** fica em `art/gerado/` (`sprites.png`, `atlas.json`, `walls.png`), feita por
`tools/gerar_arte.py` (uma função por figura). Ela é a base: o que não tem arquivo no Aseprite vem dela. Para gerar de novo:
`python tools/gerar_arte.py <pasta art do zeitgeist1> art/gerado` e depois o montador. As texturas de pedra, tijolo e porta
vêm do zeitgeist1.

O montador precisa do Aseprite (procurado na Steam, no PATH ou na variável `ASEPRITE`), do Pillow e do pyoxipng
(`pip install pillow pyoxipng`). O outro computador só precisa disso para mexer na arte; para jogar e testar, não.
