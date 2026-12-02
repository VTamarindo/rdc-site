// Combate: ataque automático por barra (como no jogo), IA simples dos inimigos, dano, morte, XP.
(function () {
  var C = SB.cfg, rt = SB.rt, bus = SB.bus;
  function rand(a, b) { return a + Math.random() * (b - a); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  SB.dist = dist;
  SB.arma = function () { return C.armas[SB.estado.arma]; };

  SB.surgir = function (tipo, x, y) {
    var d = C.inimigos[tipo], e = { id: rt.prox++, tipo: tipo, x: x === undefined ? 80 + Math.random() * 600 : x, y: y === undefined ? 60 + Math.random() * 380 : y, hp: d.hp, max: d.hp, cd: d.intervalo, vivo: true };
    rt.inimigos.push(e); bus.emit('inimigo:surgiu', { id: e.id, tipo: tipo }); return e;
  };
  // dano do jogador num inimigo. mult = multiplicador da habilidade; origem = 'ataque' ou id da habilidade
  SB.golpeia = function (e, mult, origem) {
    var m = SB.mods(), a = SB.arma(), crit = Math.random() < C.critBase + m.crit;
    var v = rand(a.dano[0], a.dano[1]) * (1 + m.dano) * mult * (crit ? C.critMult : 1);
    v = Math.max(1, Math.round(v)); e.hp -= v;
    rt.fx.push({ t: rt.t, x: e.x, y: e.y - 18, txt: v + (crit ? '!' : ''), cor: crit ? '#ffd35a' : '#fff' });
    bus.emit('dano', { de: 'jogador', para: e.tipo + '#' + e.id, valor: v, crit: crit, origem: origem });
    if (e.hp <= 0 && e.vivo) { morre(e); }
    return v;
  };
  function morre(e) {
    var d = C.inimigos[e.tipo]; e.vivo = false;
    bus.emit('morte', { quem: e.tipo + '#' + e.id });
    if (rt.p.alvo === e) { rt.p.alvo = null; }
    SB.ganhaXp(d.xp, e.tipo);
    if (rt.reaparece) { setTimeout(function () { SB.surgir(e.tipo); }, 4000); }
  }
  SB.ganhaXp = function (n, fonte) {
    var E = SB.estado; E.xp += n; bus.emit('xp', { valor: n, fonte: fonte });
    while (E.xp >= C.jogador.xpBase * E.nivel) {
      E.xp -= C.jogador.xpBase * E.nivel; E.nivel++; E.pontos += C.jogador.pontosPorNivel; rt.p.hp = SB.hpMax();
      bus.emit('nivel', { nivel: E.nivel, pontos: E.pontos });
      if (E.nivel === C.jogador.nivelEspec) { bus.emit('espec:disponivel', {}); }
    }
    SB.salva(); bus.emit('ui:mudou');
  };
  // ataque da barra (arma da mão)
  function ataca(alvo) {
    var a = SB.arma();
    var v = SB.golpeia(alvo, 1, 'ataque');
    rt.fx.push({ t: rt.t, linha: true, x: rt.p.x, y: rt.p.y, x2: alvo.x, y2: alvo.y, ranged: SB.estado.arma === 'arco' });
    bus.emit('ataque', { arma: SB.estado.arma, alvo: alvo.tipo + '#' + alvo.id, dano: v });
    void a;
  }
  SB.alvoProximo = function () {
    var vivos = rt.inimigos.filter(function (e) { return e.vivo; }).sort(function (a, b) { return dist(a, rt.p) - dist(b, rt.p); });
    if (!vivos.length) { rt.p.alvo = null; return; }
    var i = vivos.indexOf(rt.p.alvo); rt.p.alvo = vivos[(i + 1) % vivos.length];
    bus.emit('alvo', { quem: rt.p.alvo.tipo + '#' + rt.p.alvo.id });
  };
  SB.tickCombate = function (dt) {
    var p = rt.p, m = SB.mods(), a = SB.arma(), E = SB.estado;
    p.hp = Math.min(p.hp, SB.hpMax());
    p.stam = Math.min(C.jogador.stam, p.stam + C.jogador.stamRegen * dt);
    // buffs
    rt.buffs = rt.buffs.filter(function (b) { b.resta -= dt; if (b.resta <= 0) { bus.emit('buff:fim', { hab: b.id }); return false; } return true; });
    // barra de ataque: só enche com alvo ao alcance
    if (p.auto && p.alvo && p.alvo.vivo && E.classe && dist(p, p.alvo) <= a.alcance) {
      p.barra += dt * (1 + m.haste) / a.intervalo;
      if (p.barra >= 1) { p.barra = 0; ataca(p.alvo); }
    }
    // inimigos
    rt.inimigos.forEach(function (e) {
      if (!e.vivo) { return; }
      var d = C.inimigos[e.tipo], r = dist(e, p); e.cd -= dt;
      if (d.vel && r < d.aggro && r > d.alcance * 0.8) { e.x += (p.x - e.x) / r * d.vel * dt; e.y += (p.y - e.y) / r * d.vel * dt; }
      if (d.dano[1] > 0 && r <= d.alcance && e.cd <= 0) {
        e.cd = d.intervalo;
        var v = Math.max(1, Math.round(rand(d.dano[0], d.dano[1]) - m.def)); p.hp -= v;
        rt.fx.push({ t: rt.t, x: p.x, y: p.y - 22, txt: '-' + v, cor: '#ff6b5a' });
        bus.emit('dano', { de: e.tipo + '#' + e.id, para: 'jogador', valor: v, crit: false, origem: 'ataque' });
        if (p.hp <= 0) {
          bus.emit('jogador:morreu', { por: e.tipo + '#' + e.id });
          p.hp = SB.hpMax(); p.x = 380; p.y = 250; p.barra = 0; rt.inimigos.forEach(function (o) { o.cd = 1.5; });
        }
      }
    });
  };
})();
