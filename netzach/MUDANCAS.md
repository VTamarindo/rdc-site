# Netzach · mudanças ainda não publicadas

Cada mudança que o jogador percebe ganha uma linha aqui, em linguagem de jogador, quando é commitada no ramo `dev`.
Na publicação (só quando o usuário pede), a notícia do site (uma página, em `noticias/fonte.mjs`, na raiz) é escrita a partir
desta lista, montada com `node netzach/tools/montar_noticias.mjs`, a lista é zerada e roda `tools/publicar.ps1`. Mudanças só internas (código, ferramentas) vão no fim, em "Por dentro".

## Para o jogador
- **Personagens em vez de saves:** o menu inicial mostra a lista dos seus personagens (nome, nível e quando jogou), com até 10 por conta. Dá para criar um personagem novo, entrar com qualquer um e apagar (com confirmação); cada um tem o seu progresso. Os saves que você já tinha viraram personagens, sem perder nada. Sem conta, os personagens ficam neste navegador.
- **Menu inicial mais rápido:** a tela inicial aparece logo, sem o segundo de tela preta ao abrir o jogo; o mundo 3D termina de montar enquanto você escolhe o personagem.
- **Janela do personagem sem rolagem:** Equipamento, Bolsa, Maestria, Atributos e Linhagem cabem inteiros na tela, distribuídos na horizontal. Na Linhagem, o grafo ocupa a altura toda e a ficha do nó fica ao lado. No celular deitado, as abas ficam numa coluna à esquerda; o Equipamento troca entre Peças e Números, e a descrição do atributo tocado aparece numa linha embaixo.
- **Uma tela para cada milagre:** no carrossel da Maestria, Apagar e Bênção divina têm cada um a sua tela.
- **Janela aberta, tela limpa:** ao abrir o personagem, o mapa, o menu, a conversa com um morador (e a loja dele), as regras da macro ou o saque da macro, o resto da interface some (barras, mapa pequeno, registro, botões) e o jogo fica escurecido atrás, rodando normalmente.
- **Janela do personagem de cara nova:** no topo fica só a barra de experiência, com nível, XP e reputação no canto direito. As abas Equipamento, Bolsa e Destino têm formato de pasta. As divisões de dentro (Maestria, Atributos e Linhagem; Equipamento, Itens e Itens-chave) ficam separadas por divisórias, e a escolhida ganha destaque. Com o controle, LT e RT trocam a aba e LB e RB a divisão, e as dicas desses botões só aparecem com ele ligado.
- **Maestria em cartas:** a carta escolhida fica no meio, e as vizinhas aparecem menores dos lados, mais agrupadas quanto mais longe. Para trocar de carta, puxe com o dedo, use as setas do teclado ou do controle, clique numa carta do lado ou nas bolinhas embaixo.
- **Linhagem pela afinidade:** você não escolhe mais um arquétipo. Todo personagem começa no centro do mapa de nós e compra para fora, por 6 anéis de nós (115 nós, mais as 5 pedras-chave da borda). No meio das linhas do mapa ficam 35 habilidades, 7 de cada linhagem, desenhadas como losangos; por enquanto elas só têm nome e descrição, o efeito vem depois. Com 5 nós comprados, a linhagem aparece: é a do tipo de nó que você mais comprou (Soldado, Caçador, Mago, Carruagem ou Eremita). Se nenhuma passar de um quarto dos seus nós, ou se der empate, você é o Bobo, que tenta ser tudo ao mesmo tempo. Ao lado do mapa ficam a carta da linhagem (com arte própria em pixel art, no estilo de tarô, para cada uma das seis), o nome dela e a descrição do nó escolhido, e os pontos e botões de zoom ficam no canto de cima do mapa. Cada nível dá 9 pontos de linhagem (antes, 3). Quem já tinha nós comprados recebe os pontos de volta para gastar de novo.

- **Menu do jogo novo:** o Esc abre um menu curto: Continuar, Configurações, Voltar ao menu inicial e Fechar (que sai para o site). Em Configurações ficam Tela cheia, Som (ligar e desligar, volume da música e dos efeitos), Como jogar e Atalhos, onde dá para trocar a tecla de cada ação (até duas por ação), com um botão para restaurar o padrão. O Esc volta uma página de cada vez.

## Por dentro
- Modo desenvolvedor: botões para subir 1, 10 e 20 níveis (dão a experiência que falta, então vêm junto os pontos de atributo, a vida e os pontos de linhagem).
