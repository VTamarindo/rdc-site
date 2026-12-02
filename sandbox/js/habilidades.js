// Árvore de habilidades (aprender/desaprender, requisitos, ramos da classe) e habilidades ativas (teclas 1–4).
(function () {
  var C = SB.cfg, rt = SB.rt, bus = SB.bus;
  SB.nivelNo = function (id) { return SB.estado.arvore[id] || 0; };
  SB.ramoLiberado = function (ramo) { var c = SB.estado.classe; return !!c && C.classes[c].ramos.indexOf(ramo) >= 0; };
  SB.motivoTrava = function (id) { // texto do motivo, ou '' se pode aprender
    var n = C.arvore.nos[id], E = SB.estado;
    if (!E.classe) { return 'escolha uma classe'; }
    if (!SB.ramoLiberado(n.ramo)) { return 'ramo fora da classe'; }
    if (SB.nivelNo(id) >= n.max) { return 'no máximo'; }
    if (E.pontos < 1) { return 'sem pontos'; }
    for (var q in (n.req || {})) { if (SB.nivelNo(q) < n.req[q]) { return 'requer ' + C.arvore.nos[q].nome + ' ' + n.req[q]; } }
    return '';
  };
  SB.aprende = function (id) {
    if (SB.motivoTrava(id)) { return false; }
    var E = SB.estado, n = C.arvore.nos[id];
    E.arvore[id] = SB.nivelNo(id) + 1; E.pontos--;
    bus.emit('hab:aprendida', { id: id, nome: n.nome, nivel: E.arvore[id] });
    if (n.ativa && E.slots.indexOf(id) < 0 && E.slots.length < 4) { E.slots.push(id); bus.emit('hab:slot', { id: id, slot: E.slots.length }); }
    SB.salva(); bus.emit('ui:mudou'); return true;
  };
  SB.desaprende = function (id) {
    var E = SB.estado;
    if (!SB.nivelNo(id)) { return false; }
    var depende = Object.keys(E.arvore).some(function (o) { var r = C.arvore.nos[o].req || {}; return r[id] !== undefined && E.arvore[o] > 0 && E.arvore[id] - 1 < r[id]; });
    if (depende) { return false; }
    E.arvore[id]--; E.pontos++; if (!E.arvore[id]) { delete E.arvore[id]; E.slots = E.slots.filter(function (s) { return s !== id; }); }
    bus.emit('hab:desaprendida', { id: id }); SB.salva(); bus.emit('ui:mudou'); return true;
  };
  SB.respec = function () { var E = SB.estado, gasto = 0; for (var k in E.arvore) { gasto += E.arvore[k]; } E.arvore = {}; E.slots = []; E.pontos += gasto; bus.emit('hab:respec', { pontos: gasto }); SB.salva(); bus.emit('ui:mudou'); };

  // usa a habilidade do slot i (0–3)
  SB.usa = function (i) {
    var id = SB.estado.slots[i]; if (!id) { return; }
    var n = C.arvore.nos[id], h = n.ativa, p = rt.p, a = SB.arma(), alvo = p.alvo && p.alvo.vivo ? p.alvo : null;
    if ((rt.cds[id] || 0) > rt.t) { bus.emit('hab:recusada', { id: id, motivo: 'em recarga' }); return; }
    if (p.stam < h.custo) { bus.emit('hab:recusada', { id: id, motivo: 'sem fôlego' }); return; }
    if ((h.tipo === 'golpe' || h.tipo === 'multi') && (!alvo || SB.dist(p, alvo) > a.alcance)) { bus.emit('hab:recusada', { id: id, motivo: 'sem alvo ao alcance' }); return; }
    if (h.noAlvo && !alvo) { bus.emit('hab:recusada', { id: id, motivo: 'sem alvo' }); return; }
    p.stam -= h.custo; rt.cds[id] = rt.t + h.cd;
    bus.emit('hab:usada', { id: id, nome: n.nome, tipo: h.tipo });
    if (h.tipo === 'golpe') { SB.golpeia(alvo, h.mult, id); }
    else if (h.tipo === 'multi') { for (var k = 0; k < h.n; k++) { if (alvo.vivo) { SB.golpeia(alvo, h.mult, id); } } }
    else if (h.tipo === 'area') {
      var c = h.noAlvo ? alvo : p; rt.fx.push({ t: rt.t, anel: true, x: c.x, y: c.y, r: h.raio });
      rt.inimigos.filter(function (e) { return e.vivo && SB.dist(e, c) <= h.raio; }).forEach(function (e) { SB.golpeia(e, h.mult, id); });
    } else if (h.tipo === 'buff') {
      rt.buffs.push({ id: id, mods: h.mods, resta: h.dur }); bus.emit('buff:inicio', { hab: id, dur: h.dur });
    } else if (h.tipo === 'cura') {
      p.hp = Math.min(SB.hpMax(), p.hp + h.valor); bus.emit('cura', { valor: h.valor });
      rt.fx.push({ t: rt.t, x: p.x, y: p.y - 22, txt: '+' + h.valor, cor: '#7fe08a' });
    }
  };
})();
