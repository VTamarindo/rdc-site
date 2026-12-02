# Sandbox · ambiente fechado de eventos

Arena com placeholders para exercitar a **lógica** de combate, árvore de habilidades, maestria e construção de classes.
Nada aqui toca o jogo (`netzach/`) nem os saves. Os números são de mentira (`js/config.js`).

## Rodar
- Windows: dê dois cliques em `iniciar.bat`. Qualquer sistema: `node servidor.mjs` (precisa do Node 18+) e abra http://localhost:8090/
- O servidor **recarrega a página sozinho** quando você salva qualquer arquivo desta pasta.

## Controles
WASD anda · clique num inimigo mira · Tab troca de alvo · 1–4 habilidades · Espaço liga/desliga o auto-ataque.
A aba **Debug** dá XP, nível, pontos, spawn de inimigos, troca de arma, tempo ×0,25 a ×4 e apaga o progresso.

## Onde mexer
| Arquivo | O que tem |
|---|---|
| `js/config.js` | Todos os dados: armas, inimigos, classes, especializações, árvore, maestria. |
| `js/bus.js` | Barramento de eventos. Tudo emite/escuta aqui; o log da direita mostra tudo. |
| `js/mods.js` | `SB.mods()`: soma classe + espec + árvore + maestria + buffs. |
| `js/combate.js` | Barra de ataque, IA dos inimigos, dano, morte, XP e nível. |
| `js/habilidades.js` | Aprender/desaprender, requisitos, habilidades ativas (golpe, area, multi, buff, cura). |
| `js/maestria.js` | Usos → níveis. Hoje todo dano do jogador conta 1 uso. |
| `js/classes.js` | Escolher classe e especialização, trocar arma. |
| `js/arena.js`, `js/ui.js` | Só desenho e interface. |

## Eventos emitidos
`ataque`, `dano`, `morte`, `xp`, `nivel`, `alvo`, `inimigo:surgiu`, `jogador:morreu`, `hab:aprendida`, `hab:desaprendida`, `hab:slot`, `hab:usada`,
`hab:recusada`, `hab:respec`, `buff:inicio`, `buff:fim`, `cura`, `maestria:uso`, `maestria:sobe`, `classe:escolhida`, `espec:disponivel`,
`espec:escolhida`, `arma:trocada`, `auto`, `estado:reset`. Para uma regra nova: `SB.bus.on('morte', function (d) { ... })`.
