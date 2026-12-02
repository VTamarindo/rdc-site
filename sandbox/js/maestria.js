// Maestria: cada ataque com a arma conta 1 uso na classe da arma; os usos sobem o nível (config.maestria).
// O efeito do nível entra em SB.mods(). Habilidades também contam (origem != 'ataque') — mude aqui para testar outra regra.
(function () {
  var C = SB.cfg, bus = SB.bus;
  SB.nivelMaestria = function (arma) {
    var u = SB.estado.maestria[arma] || 0, L = C.maestria.limites, lv = 1;
    while (lv < L.length && u >= L[lv]) { lv++; }
    return lv;
  };
  SB.progressoMaestria = function (arma) {
    var u = SB.estado.maestria[arma] || 0, L = C.maestria.limites, lv = SB.nivelMaestria(arma);
    return { usos: u, lv: lv, max: lv >= L.length, de: L[lv - 1], para: L[lv] };
  };
  SB.somaMaestria = function (arma, n) {
    var antes = SB.nivelMaestria(arma); SB.estado.maestria[arma] = (SB.estado.maestria[arma] || 0) + n;
    var depois = SB.nivelMaestria(arma);
    bus.emit('maestria:uso', { arma: arma, usos: SB.estado.maestria[arma] });
    if (depois > antes) { bus.emit('maestria:sobe', { arma: arma, nivel: depois }); }
    SB.salva(); bus.emit('ui:mudou');
  };
  bus.on('dano', function (d) { if (d.de === 'jogador') { SB.somaMaestria(SB.estado.arma, 1); } });
})();
