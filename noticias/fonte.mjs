// Romance de Cavalaria · o texto das notícias. EDITE SÓ AQUI e rode, na pasta do site:
//   node netzach/tools/montar_noticias.mjs
// A ferramenta monta uma página por notícia (noticias/<slug>.html), a lista (noticias/index.html) e o carrossel (noticias.js).
// Aqui ficam só as notícias FIXAS (com tabela ou forja); as outras são escritas no painel do site (admin.html) e ficam
// no Supabase (public.postagens). A mais nova vem primeiro. Campos de cada notícia:
//   slug      o endereço da página (minúsculas e hífens); não mude depois de publicar
//   jogo      "Netzach", "Echad" ou "O site"          data   "AAAA-MM-DD"
//   titulo, resumo (o que aparece no carrossel e na lista), abre (a frase de abertura da página)
//   simbolo   um caractere; tom: a cor da página (ouro, ferro, mata, ceu, sangue, vinho)
//   cena      as figuras do topo (nomes de noticias/img, sem .png); imagem: foto de fundo opcional, na raiz do site
//   partes    as seções: { icone, titulo, texto, itens, tabela: { cabeca, linhas }, antes, agora, nota, forja: true }
//   aberto    os pontos em aberto: { titulo, texto }; cada um ganha o botão Opinar
//   depois    o que mudou desde então (notícias antigas)
// Nos textos, **negrito**. G é o data/game.json: os números saem do jogo, não são copiados à mão.
const pct = (v) => (Math.round(v * 10000) / 100).toLocaleString('pt-BR') + '%';
const num = (v) => v.toLocaleString('pt-BR');
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

export default (G) => [
  {
    slug: 'o-baile-dos-lobos', jogo: 'Netzach', data: '2026-11-23', simbolo: '❖', tom: 'mata',
    titulo: 'O baile dos lobos',
    resumo: 'Os bichos zanzam em volta de você antes do bote, a luta começa com as barras vazias, a macro virou ferramenta de trabalho e a maestria tem curva nova.',
    abre: 'Dois passos, para. Três passos, para. Quem dança com o lobo aprende a hora de sair da frente.',
    cena: ['lobo', 'soldado_lanca', 'lobo'],
    partes: [
      {
        icone: '❖', titulo: 'O baile',
        texto: 'Enquanto a barra deles enche, os bichos zanzam ao seu redor: **uns passos, uma pausa, mais uns passos**. Quando ela enche, vêm correndo, atacam e recuam, acertando ou não.',
        itens: ['A finta do lobo, da serpente, do escorpião e do troll caiu de 0,3 para 0,18 segundo.', 'Se você correr para longe, o bicho larga o baile e vem atrás.', 'A luta começa com a **barra de ataque vazia**, para você e para eles.'],
        antes: 'Eles ficavam parados na sua frente, batendo.', agora: 'Cada ataque é uma chance de esquivar, e cada recuo, uma chance de avançar.'
      },
      {
        icone: '⚙', titulo: 'A macro é para o trabalho',
        texto: 'Ela serve para juntar material: coelho, veado, madeira, pedra, colheita e fazenda.',
        itens: ['Se um bicho bravo persegue o personagem, ele foge para a praça mais próxima, descansa e volta ao trabalho sozinho.', 'Longe dos lobos ela rende mais: marque a área fora do território deles.']
      },
      {
        icone: '✦', titulo: 'Maestria com curva nova',
        texto: 'Todos começam no **nível 1**, e o caminho até o 15 ficou mais curto.',
        tabela: { cabeca: ['Nível', 'Ataques no total', 'Com espada, em uso'], linhas: [2, 5, 10, 13, 15].map((n) => { let t = 0; for (let i = 2; i <= n; i++) { t += Math.round(G.maestria.golpes * Math.pow(G.maestria.cresce, i - 2)); } return ['Nível ' + n, num(t), 'cerca de ' + num(Math.round(t / 400)) + ' h']; }) },
        nota: 'Conta 400 ataques por hora, medidos com espada contra coelhos. Na macro, cada ataque vale metade. Machado e arco levam mais tempo.'
      },
      {
        icone: '☄', titulo: 'Raros mais possíveis',
        itens: ['O lobo deixa equipamento 17% das vezes; antes, 8%.', 'Uma peça rara ou melhor fica com a **melhor de duas qualidades** sorteadas.']
      }
    ],
    aberto: [
      { titulo: 'O baile', texto: 'Os bichos estão fáceis de ler, ou rápidos demais? E no celular, dá para esquivar?' },
      { titulo: 'Itens raros', texto: 'O que vale a pena ser raro, e quanto?' },
      { titulo: 'Macro perto dos lobos', texto: 'Como a fuga está funcionando no seu trabalho?' }
    ]
  },
  {
    slug: 'a-medida-do-golpe', jogo: 'Netzach', data: '2026-11-23', simbolo: '⚔', tom: 'ferro',
    titulo: 'A medida do golpe',
    resumo: 'Combate mais lento e punitivo, bichos que armam o bote, 15 níveis de maestria, arco que precisa de treino e o Campo de treinamento no site.',
    abre: 'O aprendiz bate muitas vezes. O mestre espera o lobo se abaixar, dá um passo para trás e bate uma.',
    cena: ['serpente', 'soldado_escudo', 'lobo', 'troll'],
    partes: [
      {
        icone: '⏳', titulo: 'Cada golpe pesa',
        texto: 'O combate ficou mais lento e mais punitivo no começo, para que cada evolução tenha gosto de conquista. Uma **barra de ação** abaixo da mira mostra quando sai o seu próximo ataque.',
        tabela: { cabeca: ['Arma', 'Sem maestria', 'No nível 15'], linhas: Object.keys(G.weaponClasses).filter((k) => k[0] !== '_').map((k) => [G.weaponClasses[k].name, 'um ataque a cada ' + num(G.weaponClasses[k].ritmo[0]) + ' s', 'a cada ' + num(G.weaponClasses[k].ritmo[1]) + ' s']) },
        nota: 'O ritmo é o mesmo para todas as armas da classe. De mãos nuas, um ataque a cada 4 s.'
      },
      {
        icone: '☠', titulo: 'A finta',
        texto: 'Lobo, serpente, escorpião e troll agora atacam a cada 3 segundos e **param um instante, abaixados**, antes do golpe. Saia do alcance nesse momento e você escapa.',
        antes: 'Eles batiam assim que chegavam perto, sem aviso.', agora: 'Dá para ler o golpe e esquivar.'
      },
      {
        icone: '✦', titulo: 'Quinze níveis de maestria',
        texto: 'A maestria virou uma escada de 15 níveis para cada classe de arma. O primeiro nível pede 400 ataques, e cada um custa 60% a mais que o anterior.',
        itens: [
          'Todo ataque conta, mesmo errando. **Na macro, vale metade.**',
          'O efeito só muda quando o nível sobe, e os últimos níveis dão mais que os primeiros.',
          'No nível 15, a arma quebra 25% menos e o crítico ganha 7% em uso, ou 4% na macro.',
          'A maestria de quem já jogava **recomeça do zero**, para todos.'
        ],
        antes: 'Com 300 golpes, a maestria já chegava a 50%.', agora: 'O começo é rápido; o fim é para quem dedicou a vida à arma.'
      },
      {
        icone: '➹', titulo: 'O arco precisa de mão',
        texto: 'O tiro pode acertar em cheio, de raspão (um terço do dano) ou errar. A maestria muda as chances.',
        tabela: { cabeca: ['Maestria', 'Em cheio', 'De raspão', 'Erra'], linhas: [0, 1].map((i) => { const A = G.weaponClasses.arco.acerto; return [i ? 'Nível 15' : 'Nível 0', pct(A.cheio[i]), pct(A.raspao[i]), pct(1 - A.cheio[i] - A.raspao[i])]; }) }
      },
      {
        icone: '⌂', titulo: 'O Netzach ganhou uma casa no site',
        texto: 'Em Projetos, o Netzach agora tem a própria página, com informações, dispositivos e notícias.',
        itens: [
          '**Mecânicas:** como o jogo funciona, explicado em palavras.',
          '**Campo de treinamento:** diga a arma, a criatura e o nível de maestria, e ele estima quanto tempo leva para conseguir um item raro ou subir de nível.',
          '**Loja:** o balcão do Netzach.'
        ]
      }
    ],
    aberto: [
      { titulo: 'O equilíbrio', texto: 'O combate novo ainda foi pouco jogado. Está difícil demais, ou no ponto? Conte com que arma, contra quem e em que nível.' },
      { titulo: 'O caminho até o 15', texto: 'O último nível de maestria pede uma dedicação enorme. É longe demais?' },
      { titulo: 'A finta no celular', texto: 'Dá tempo de ver o bicho se abaixar e sair do alcance no seu aparelho?' }
    ],
    depois: [['2026-11-23', 'A maestria passou a começar no nível 1 e cada nível custa 43,5% a mais que o anterior. A finta caiu para 0,18 segundo, os bichos zanzam antes do bote, e a macro foge dos bichos bravos.']]
  },
  {
    slug: 'mochila-leve', jogo: 'Netzach', data: '2026-11-23', simbolo: '✧', tom: 'ceu',
    titulo: 'Mochila leve',
    resumo: 'A tela preta foi corrigida, e o jogo roda em torno do dobro da velocidade em computador sem placa de vídeo.',
    abre: 'Um viajante experiente não anda mais rápido. Ele só carrega menos coisa.',
    cena: ['soldado_lanca', 'lobo'],
    partes: [
      {
        icone: '☼', titulo: 'A tela preta',
        texto: 'Às vezes o navegador reinicia a parte gráfica dele. O jogo não percebia e continuava rodando sem imagem.',
        antes: 'A tela ficava preta até recarregar a página.', agora: 'A imagem volta sozinha, em cerca de um segundo no nosso teste.',
        nota: 'Se ela não voltar em 8 segundos, um aviso pede para recarregar, e o progresso fica salvo.'
      },
      {
        icone: '➹', titulo: 'Desenho mais leve',
        texto: 'Em computador antigo, o navegador pode não usar a placa de vídeo, e o processador desenha cada ponto da tela. O jogo agora desenha o que está perto primeiro e não pinta o que ficaria escondido. O visual é o mesmo.',
        tabela: { cabeca: ['Num i5 de 2011, sem usar a placa', 'Antes', 'Agora'], linhas: [['Praça da vila', '20 quadros por segundo', '32 a 38'], ['Trigal da campanha', '13 a 15', '24 a 32']] }
      },
      {
        icone: '⌂', titulo: 'Abertura mais rápida',
        texto: 'O céu e as texturas são preparados depois que a tela inicial aparece.',
        antes: '2,8 segundos até a tela inicial, no mesmo computador.', agora: 'De 1,4 a 2 segundos.'
      }
    ],
    aberto: [
      { titulo: 'No celular', texto: 'As medidas são de computador. Conte quanto o jogo demora a abrir no seu aparelho e se ele engasga.' },
      { titulo: 'O trigal', texto: 'É o lugar mais pesado do jogo. Como ele roda no seu aparelho?' },
      { titulo: 'A música', texto: 'Ela é feita por código quando o jogo abre. No seu aparelho, ela demora a entrar ou o jogo engasga?' }
    ]
  },
  {
    slug: 'tambores-no-mato', jogo: 'Netzach', data: '2026-11-23', simbolo: '♫', tom: 'sangue',
    titulo: 'Tambores no mato',
    resumo: 'Música de combate quando um bicho bravo persegue você, sons de armamento quebrando e a comparação de atributos na Bolsa.',
    abre: 'Primeiro o mato fica quieto. Depois vêm os tambores, e aí já é tarde para fingir que você não viu o lobo.',
    cena: ['lobo', 'soldado_lanca', 'troll', 'serpente'],
    partes: [
      {
        icone: '♫', titulo: 'Música de combate',
        texto: 'Quando um bicho bravo começa a perseguir você, a música entra.',
        itens: [
          'Taikos, cordas rápidas e metais curtos, em **69 segundos** que se repetem sem emenda.',
          'O **motivo do Netzach**, da trilha do menu, está escondido no meio.',
          'Tocam: lobo, escorpião, serpente e troll.',
          'Ela apaga 4 segundos depois que o último bicho cai ou desiste.'
        ],
        nota: 'A música é feita por código e gravada quando o jogo abre. Num aparelho mais lento, ela pode demorar alguns segundos para entrar no primeiro combate.'
      },
      {
        icone: '⚔', titulo: 'O som de quebrar',
        texto: 'Cada tipo de peça quebra com o seu som.',
        tabela: { cabeca: ['Peça', 'O que se ouve'], linhas: [['Espada', 'O aço partindo e os cacos caindo'], ['Machado', 'O cabo rachando e o ferro no chão'], ['Arco', 'A madeira estalando e a corda solta'], ['Roupa', 'Pano e couro rasgando']] }
      },
      {
        icone: '⚖', titulo: 'Comparação na Bolsa',
        texto: 'Clique numa arma ou roupa da Bolsa: cada atributo aparece ao lado da diferença para a peça que você está usando.',
        itens: ['Em **verde**, o que é melhor; em **vermelho**, o que é pior.', 'Entre golpes e chance de quebrar, menos é melhor, e a cor acompanha.', 'O que só a peça equipada tem aparece como perda.'],
        antes: 'Era preciso decorar os números de uma para comparar com a outra.', agora: 'A resposta está na janela do item.'
      },
      { icone: '⚙', titulo: 'A macro e a arma quebrada', itens: ['Se a arma quebra com a macro ligada, ela para e o personagem volta à praça mais próxima.'], antes: 'Ela seguia lutando de mãos nuas.', agora: 'Ele volta para a praça e avisa.' }
    ],
    aberto: [
      { titulo: 'Os sons', texto: 'Todos são provisórios, feitos por código. A música está alta ou baixa demais? Algum som incomoda?' },
      { titulo: 'No celular', texto: 'A música de combate ainda não foi ouvida em muitos aparelhos. Conte como ficou no seu.' },
      { titulo: 'Arma quebrada com a bolsa cheia', texto: 'Ela cai no chão, à sua frente, e fica lá por 5 minutos. Já aconteceu com você? Conte como foi.' }
    ]
  },
  {
    slug: 'ferro-ferrugem-e-fortuna', jogo: 'Netzach', data: '2026-11-23', simbolo: '⚔', tom: 'ferro',
    titulo: 'Ferro, ferrugem e fortuna',
    resumo: 'Equipamento com qualidade e raridade, armas que quebram, armaduras que se gastam, oficina, lojas com estoque do dia e pedras de amolar.',
    abre: 'Uma espada deixou de ser só uma espada. Ela pode estar enferrujada ou ser celestial, pode partir no meio de uma luta, e pode voltar da bigorna inteira.',
    cena: ['alfaiate', 'ferreiro', 'soldado_escudo', 'troll'],
    partes: [
      {
        icone: '✦', titulo: 'Qualidade: quanto a peça aguenta',
        texto: 'Cada peça de equipamento tem uma de sete qualidades. Na arma, ela decide a chance de quebrar a cada golpe. Na armadura, quanto ela dura.',
        tabela: {
          cabeca: ['Qualidade', 'Arma quebra, por golpe', 'Durabilidade da armadura', 'Preço'],
          linhas: G.qualidade.niveis.map((q) => [cap(q.nome.f), pct(q.quebra), num(Math.round(q.dur)), '×' + num(q.preco)])
        },
        nota: 'São as chances de quem está começando com a arma.'
      },
      {
        icone: '❖', titulo: 'Raridade: quanto a peça rende',
        texto: 'A raridade multiplica o que a peça já tem: dano, defesa e bônus. Ela aparece na cor do nome e na borda da peça dentro da bolsa.',
        raridades: true
      },
      { icone: '⚒', titulo: 'Experimente na forja', forja: true, texto: 'Monte uma espada de aço, escolha quanto treino o seu personagem tem e bata cem vezes. São as mesmas contas do jogo.' },
      {
        icone: '⚔', titulo: 'Armas quebram, e a mão aprende',
        texto: 'Cada golpe num bicho joga os dados. No começo o personagem mal sabe segurar a espada, e as armas sofrem com isso.',
        itens: [
          'Cada golpe soma **maestria** com aquele tipo de arma: espada, machado ou arco. Com 300 golpes, ela chega a 50%.',
          'Quanto mais maestria, menor a chance de quebrar. Ela pode cair até um décimo da original.',
          'A arma quebrada **sai da mão e vai para a bolsa**. Com a bolsa cheia, cai no chão, à sua frente.',
          'A janela do personagem mostra a chance de quebrar da arma que está na mão e a maestria de cada tipo.'
        ]
      },
      {
        icone: '⛨', titulo: 'Armaduras se gastam',
        texto: 'A armadura se desgasta. Cada golpe que você recebe gasta um pouco de **todas** as peças vestidas.',
        itens: [
          'A proteção e os bônus são os mesmos **até a peça quebrar**.',
          'Quebrada, ela continua no corpo e volta a proteger depois do reparo.'
        ]
      },
      {
        icone: '♨', titulo: 'A oficina',
        texto: 'O conserto é pago peça por peça, e a peça volta inteira, com a mesma qualidade e a mesma raridade.',
        tabela: {
          cabeca: ['Serviço', 'Quem faz', 'Quanto custa'],
          linhas: [
            ['Reparar armadura', 'Ferreiro e Alfaiate', 'Até ' + pct(G.oficina.reparo) + ' do preço da peça, conforme o desgaste'],
            ['Restaurar arma quebrada', 'Só o Ferreiro', pct(G.oficina.restauro) + ' do preço da arma']
          ]
        },
        nota: 'O carisma baixa os dois preços. Peça gasta vale menos: conserte antes de vender.'
      },
      {
        icone: '⚖', titulo: 'Lojas com estoque do dia',
        texto: 'As lojas não vendem mais tudo, o tempo todo. O preço de cada peça agora segue a qualidade e a raridade dela.',
        itens: [
          '**Sempre à venda, sem limite:** flechas, balde, tesoura e pedras de amolar.',
          '**Fixos, uma peça de cada por dia:** espada de ferro, machado de trabalho e arco curto no Ferreiro; capuz, calças e luvas de lã e sapatos de couro no Alfaiate.',
          '**Rotativos:** o resto do equipamento é sorteado todo dia, de nenhuma a cinco peças de cada, até a qualidade boa.',
          '**Raridades do balcão:** de vez em quando o Ferreiro tem um lingote de oricalco ou um rubi, e o Alfaiate, uma pérola. Uma unidade só, e cara.'
        ],
        antes: 'A loja tinha tudo, sempre igual, sem limite.', agora: 'Vale a pena passar na loja todo dia.'
      },
      {
        icone: '◆', titulo: 'Pedras de amolar',
        texto: 'Afie a espada ou o machado que está na mão: **+' + pct(G.items.pedra_amolar.afia.mult) + ' de dano nos próximos ' + G.items.pedra_amolar.afia.golpes + ' golpes**. Usar de novo renova os golpes.',
        tabela: {
          cabeca: ['Pedra', 'Usos', 'Onde achar'],
          linhas: [
            ['Pedra de amolar', num(G.items.pedra_amolar.usos), 'Ferreiro, ' + G.items.pedra_amolar.buy + ' moedas'],
            ['Pedra de amolar grande', num(G.items.pedra_amolar_grande.usos), 'Ferreiro, ' + G.items.pedra_amolar_grande.buy + ' moedas'],
            ['Pedra de amolar esplêndida', num(G.items.pedra_amolar_esplendida.usos), 'Só o troll, ' + pct(G.monsters.troll.drops.filter((d) => d.item === 'pedra_amolar_esplendida')[0].chance) + ' das vezes']
          ]
        }
      },
      {
        icone: '☠', titulo: 'Saque de equipamento',
        itens: [
          'Lobos às vezes deixam peças de couro.',
          'O troll pode deixar machado de guerra, espada de aço, túnica de couro ou botas de cano alto, muitas vezes melhores que as da loja.'
        ]
      },
      {
        icone: '❦', titulo: 'E também',
        itens: [
          '**Soltar itens no chão:** na Bolsa, clique no item, escolha quantos e solte. O saquinho fica à sua frente por 5 minutos.',
          '**Mais leve:** o menu e a música pesam menos em computador sem placa de vídeo, e o som não deve mais picotar.',
          'O volume da música em 0 agora cala a música de verdade.',
          '"Retornar ao hub" passou para a tela inicial do jogo.',
          'As conversas provisórias dos moradores saíram. Por enquanto eles só cumprimentam; as falas de verdade virão aos poucos.'
        ]
      }
    ],
    aberto: [
      { titulo: 'Os números', texto: 'Chances de quebrar, durabilidade e preços são a primeira versão. Está quebrando demais? De menos?' },
      { titulo: 'Escudos', texto: 'A regra já existe (escudo quebrado vai para a bolsa), mas ainda não há escudos no jogo.' },
      { titulo: 'Cravejar', texto: 'Oricalco, rubi e pérola vão servir para cravejar equipamento. Hoje só se compram e se vendem.' },
      { titulo: 'Mercadores ambulantes e comitivas', texto: 'A ideia é que eles vendam as peças raras, bem caras. Ainda não existem.' },
      { titulo: 'Lojas especiais', texto: 'Alguns ferreiros escolhidos vão vender até a qualidade ideal e a raridade incomum. Nenhum da vila é um deles ainda.' },
      { titulo: 'Onde achar o que é raro', texto: 'Faltam os bandidos, os orcs, os goblins, as masmorras e as missões que dão equipamento.' }
    ],
    depois: [['2026-11-23', 'Se a arma quebra com a macro ligada, o personagem para e volta à praça, em vez de seguir lutando de mãos nuas.'],
      ['2026-11-23', 'A maestria virou 15 níveis por classe de arma, recomeçou do zero para todos e reduz a quebra em até um quarto. A forja desta página guarda as contas da época.']]
  },
  {
    slug: 'interiores-fazenda-e-fauna', jogo: 'Netzach', data: '2026-11-08', simbolo: '☘', tom: 'mata',
    titulo: 'Interiores, fazenda e fauna',
    resumo: 'Entre nas construções, tire leite, tosquie as ovelhas, colha as plantações e cuidado com lobos, escorpiões e serpentes.',
    abre: 'As portas se abriram, o curral ganhou trabalho, e o mato ganhou dentes.',
    cena: ['ovelha', 'vaca', 'veado', 'lobo', 'escorpiao'],
    partes: [
      { icone: '⌂', titulo: 'Interiores', itens: ['Igreja, ferraria, taverna, padaria, alfaiataria e a Casa do Senhor, com móveis e teto.', 'Luz própria: lareira, forja, forno e velas.', 'Os lojistas passaram a atender lá dentro.'] },
      { icone: '☘', titulo: 'Fazenda', itens: ['Leite das vacas, com o **balde** do Ferreiro.', 'Lã das ovelhas, com a **tesoura** do Alfaiate.', 'Plantações que se colhem e voltam a crescer, também pela macro.', 'Catorze itens novos, com quem os compre.'] },
      {
        icone: '☠', titulo: 'Fauna',
        tabela: { cabeca: ['Bicho', 'Onde', 'Cuidado'], linhas: [['Lobo', 'Floresta', 'Ataca quem chega perto'], ['Escorpião', 'Pedregal', 'Veneno'], ['Serpente', 'Pedregal', 'Veneno'], ['Veado', 'Campina', 'Foge, e cansa']] }
      },
      { icone: '✎', titulo: 'Arte', itens: ['Três árvores inglesas, com os seus tocos: carvalho, freixo e olmo.', 'Machados e arcos na mão, com animação própria.', 'Roupas do século 12 e bordas naturais entre as regiões.'] }
    ],
    aberto: [{ titulo: 'Desempenho', texto: 'Os interiores ainda pouco foram testados em celular. Conte como rodou no seu.' }],
    depois: [['2026-11-10', 'O mapa foi refeito, com rio, ponte e vaus. Igreja, ferraria, taverna e padaria ficaram fechadas por um tempo e reabriram.']]
  }
];
