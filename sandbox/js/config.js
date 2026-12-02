// TODOS os números e dados de mentira ficam aqui. Mude, salve, e a página recarrega sozinha.
// Unidades: pixels e segundos. Nada aqui é balanceado; é só para exercitar a lógica.
SB.cfg = {
  arena: { w: 760, h: 500 },
  jogador: { hp: 50, hpPorNivel: 8, stam: 100, stamRegen: 12, vel: 150, xpBase: 20, pontosPorNivel: 1, nivelEspec: 5 },
  critBase: 0.05, critMult: 1.5,
  armas: {
    espada: { nome: 'Espada', intervalo: 1.2, dano: [6, 9], alcance: 44 },
    machado: { nome: 'Machado', intervalo: 1.8, dano: [10, 15], alcance: 44 },
    arco: { nome: 'Arco', intervalo: 1.4, dano: [5, 8], alcance: 260 }
  },
  // maestria: usos para chegar a cada nível (o 1º é de graça); cada nível acima do 1 soma estes bônus
  maestria: { limites: [0, 10, 25, 50, 90, 150], porNivel: { dano: 0.03, haste: 0.02 } },
  inimigos: {
    boneco: { nome: 'Boneco', hp: 120, dano: [0, 0], intervalo: 9, vel: 0, alcance: 0, aggro: 0, xp: 5, cor: '#b89b6a', r: 14 },
    lobo: { nome: 'Lobo', hp: 55, dano: [4, 7], intervalo: 1.6, vel: 95, alcance: 30, aggro: 220, xp: 12, cor: '#8a8a95', r: 12 },
    troll: { nome: 'Troll', hp: 220, dano: [10, 16], intervalo: 2.4, vel: 55, alcance: 40, aggro: 260, xp: 60, cor: '#5d7a4a', r: 22 }
  },
  classes: {
    guerreiro: { nome: 'Guerreiro', sobre: 'Espada. Ramos: Lâmina e Vigor.', arma: 'espada', ramos: ['lamina', 'vigor'], mods: { hp: 10 } },
    barbaro: { nome: 'Bárbaro', sobre: 'Machado. Ramos: Fúria e Vigor.', arma: 'machado', ramos: ['furia', 'vigor'], mods: { hp: 20, haste: -0.05 } },
    cacador: { nome: 'Caçador', sobre: 'Arco. Ramos: Caçador e Vigor.', arma: 'arco', ramos: ['cacador', 'vigor'], mods: { crit: 0.03 } }
  },
  // especialização: escolhida no nível jogador.nivelEspec
  espec: {
    guerreiro: { campeao: { nome: 'Campeão', sobre: '+10% de dano', mods: { dano: 0.1 } }, guardiao: { nome: 'Guardião', sobre: '+3 defesa, +20 vida', mods: { def: 3, hp: 20 } } },
    barbaro: { berserker: { nome: 'Berserker', sobre: '+15% de dano, -2 defesa', mods: { dano: 0.15, def: -2 } }, juggernaut: { nome: 'Juggernaut', sobre: '+40 vida', mods: { hp: 40 } } },
    cacador: { atirador: { nome: 'Franco-atirador', sobre: '+8% de crítico', mods: { crit: 0.08 } }, batedor: { nome: 'Batedor', sobre: '+20% de velocidade de ataque', mods: { haste: 0.2 } } }
  },
  // árvore: passivos (mods por nível) e ativos (ativa = habilidade nas teclas 1–4)
  // ativa.tipo: golpe (alvo) | area (em volta de si, ou do alvo com noAlvo) | multi (n golpes no alvo) | buff (mods por dur s) | cura
  arvore: {
    ramos: { lamina: 'Lâmina', furia: 'Fúria', cacador: 'Caçador', vigor: 'Vigor' },
    nos: {
      lam_golpe: { nome: 'Golpe limpo', ramo: 'lamina', max: 5, mods: { dano: 0.05 } },
      lam_ritmo: { nome: 'Ritmo', ramo: 'lamina', max: 3, req: { lam_golpe: 2 }, mods: { haste: 0.05 } },
      lam_poderoso: { nome: 'Golpe poderoso', ramo: 'lamina', max: 1, req: { lam_golpe: 1 }, ativa: { tipo: 'golpe', mult: 2.2, cd: 6, custo: 20 } },
      lam_giro: { nome: 'Giro', ramo: 'lamina', max: 1, req: { lam_ritmo: 1 }, ativa: { tipo: 'area', raio: 70, mult: 1.2, cd: 9, custo: 30 } },
      fur_braco: { nome: 'Braço pesado', ramo: 'furia', max: 5, mods: { dano: 0.08 } },
      fur_casca: { nome: 'Casca grossa', ramo: 'furia', max: 3, mods: { hp: 10 } },
      fur_sismico: { nome: 'Golpe sísmico', ramo: 'furia', max: 1, req: { fur_braco: 2 }, ativa: { tipo: 'area', raio: 90, mult: 1.6, cd: 10, custo: 35 } },
      cac_mira: { nome: 'Mira firme', ramo: 'cacador', max: 5, mods: { dano: 0.05 } },
      cac_olho: { nome: 'Olho de falcão', ramo: 'cacador', max: 5, req: { cac_mira: 2 }, mods: { crit: 0.03 } },
      cac_duplo: { nome: 'Tiro duplo', ramo: 'cacador', max: 1, req: { cac_mira: 1 }, ativa: { tipo: 'multi', n: 2, mult: 0.8, cd: 5, custo: 15 } },
      cac_chuva: { nome: 'Chuva de flechas', ramo: 'cacador', max: 1, req: { cac_olho: 2 }, ativa: { tipo: 'area', noAlvo: true, raio: 80, mult: 1.0, cd: 12, custo: 35 } },
      vig_folego: { nome: 'Fôlego', ramo: 'vigor', max: 5, mods: { hp: 10 } },
      vig_couro: { nome: 'Couro curtido', ramo: 'vigor', max: 3, mods: { def: 1 } },
      vig_grito: { nome: 'Grito de guerra', ramo: 'vigor', max: 1, ativa: { tipo: 'buff', mods: { haste: 0.35 }, dur: 6, cd: 15, custo: 25 } },
      vig_cura: { nome: 'Curativo', ramo: 'vigor', max: 1, req: { vig_folego: 2 }, ativa: { tipo: 'cura', valor: 30, cd: 20, custo: 30 } }
    }
  }
};
