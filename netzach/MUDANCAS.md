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

## Por dentro
