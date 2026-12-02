// Construção de classe: escolher classe base (define arma e ramos da árvore) e, no nível da config, a especialização.
(function () {
  var C = SB.cfg, bus = SB.bus;
  SB.escolheClasse = function (id) {
    var E = SB.estado; if (!C.classes[id]) { return; }
    E.classe = id; E.espec = null; E.arma = C.classes[id].arma;
    // ao trocar de classe, o que ficou fora dos ramos novos é devolvido
    Object.keys(E.arvore).forEach(function (n) { if (!SB.ramoLiberado(C.arvore.nos[n].ramo)) { E.pontos += E.arvore[n]; delete E.arvore[n]; E.slots = E.slots.filter(function (s) { return s !== n; }); } });
    bus.emit('classe:escolhida', { classe: id, arma: E.arma }); SB.salva(); bus.emit('ui:mudou');
  };
  SB.escolheEspec = function (id) {
    var E = SB.estado;
    if (!E.classe || E.nivel < C.jogador.nivelEspec || !C.espec[E.classe][id]) { return false; }
    E.espec = id; bus.emit('espec:escolhida', { espec: id }); SB.salva(); bus.emit('ui:mudou'); return true;
  };
  SB.trocaArma = function (arma) { SB.estado.arma = arma; SB.rt.p.barra = 0; bus.emit('arma:trocada', { arma: arma }); SB.salva(); bus.emit('ui:mudou'); };
})();
