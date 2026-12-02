// Laço principal: carrega o estado, cria o cenário inicial e roda tick → desenho.
(function () {
  SB.carrega();
  SB.rt.p.hp = SB.hpMax();
  SB.surgir('boneco', 560, 250); SB.surgir('lobo', 600, 120);
  SB.painel(); SB.bus.emit('sandbox:iniciado', { classe: SB.estado.classe, nivel: SB.estado.nivel });
  var ultimo = performance.now();
  function laco(agora) {
    var dt = Math.min(0.1, (agora - ultimo) / 1000) * SB.rt.escala; ultimo = agora;
    SB.rt.t += dt; SB.moveJogador(dt); if (SB.estado.classe) { SB.tickCombate(dt); } else { SB.rt.p.stam = SB.cfg.jogador.stam; }
    SB.desenha(); SB.hud(); requestAnimationFrame(laco);
  }
  requestAnimationFrame(laco);
})();
