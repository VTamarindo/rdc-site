/* Netzach · painel de ajuste (só no mapa de teste, ?mapa=teste)
   Barras para mexer nos números do troll e do combate com o jogo rodando, sem esperar deploy, e um equipamento com um clique.
   Os valores ficam guardados neste aparelho (localStorage) até Restaurar. "Copiar valores" copia o que mudou, para colar no chat
   e ir para o data/game.json. */
(function () {
  'use strict';
  if (!/[?&]mapa=teste\b/.test(location.search)) { return; }
  var CHAVE = 'nz-ajuste', ORIG = null;
  // [caminho em game, rótulo, mínimo, máximo, passo]
  var CAMPOS = [
    ['Troll', null],
    ['monsters.troll.speed', 'Velocidade (rondando)', 0.5, 6, 0.1],
    ['monsters.troll.reach', 'Alcance do golpe (m)', 1, 5, 0.1],
    ['monsters.troll.chega', 'Chega a (fração do alcance)', 0.4, 1, 0.05],
    ['monsters.troll.prepara', 'Finta (s)', 0.05, 1, 0.01],
    ['monsters.troll.interval', 'Recarga do ataque (s)', 1, 15, 0.5],
    ['monsters.troll.dmg.0', 'Dano mínimo', 0, 40, 0.5],
    ['monsters.troll.dmg.1', 'Dano máximo', 0, 40, 0.5],
    ['monsters.troll.arrancada.mult', 'Arrancada (x o jogador)', 1, 2, 0.05],
    ['monsters.troll.arrancada.sec', 'Arrancada (s)', 0, 6, 0.5],
    ['monsters.troll.arrancada.desiste', 'Desiste depois de (s)', 0, 15, 0.5],
    ['monsters.troll.costas', 'Acerta quem foge de costas', 0, 1, 0.05],
    ['monsters.troll.isca', 'Chance de se afastar', 0, 1, 0.05],
    ['monsters.troll.afasta.chances.0', 'Para: perto', 0, 1, 0.05],
    ['monsters.troll.afasta.chances.1', 'Para: na distância atual', 0, 1, 0.05],
    ['monsters.troll.afasta.chances.2', 'Para: longe', 0, 1, 0.05],
    ['monsters.troll.afasta.chances.3', 'Para: no meio', 0, 1, 0.05],
    ['monsters.troll.afasta.longe', '"Longe" = atual + (m)', 0, 10, 0.5],
    ['monsters.troll.pausa', 'Pausa mínima ao rondar (s)', 0, 4, 0.1],
    ['monsters.troll.aggro', 'Raio de agrar (m)', 1, 20, 0.5],
    ['monsters.troll.hp', 'Vida', 10, 1000, 10],
    ['Jogador', null],
    ['player.walkSpeed', 'Velocidade do jogador', 1, 10, 0.1],
    ['combat.cone', 'Cone de ataque (° para cada lado)', 10, 180, 5]
  ];
  function pega(o, c) { c = c.split('.'); for (var i = 0; i < c.length; i++) { if (o == null) { return undefined; } o = o[c[i]]; } return o; }
  function poe(o, c, v) { c = c.split('.'); for (var i = 0; i < c.length - 1; i++) { o = o[c[i]]; } o[c[c.length - 1]] = v; }
  function salvos() { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; } }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (txt) { e.textContent = txt; } return e; }

  function monta(G, sim) {
    ORIG = {}; CAMPOS.forEach(function (c) { if (c[1]) { ORIG[c[0]] = pega(G, c[0]); } });
    var S = salvos(); Object.keys(S).forEach(function (k) { if (k in ORIG && typeof ORIG[k] === 'number') { poe(G, k, S[k]); } });

    var bt = el('button', 'aj-abre', 'Ajustes'); bt.type = 'button';
    var pn = el('div', 'aj-painel'); pn.hidden = true;
    bt.addEventListener('click', function () { pn.hidden = !pn.hidden; bt.textContent = pn.hidden ? 'Ajustes' : 'Fechar ajustes'; });
    var soma = null, linhas = {};
    function somaChances() { if (soma) { var t = (pega(G, 'monsters.troll.afasta.chances') || []).reduce(function (a, b) { return a + b; }, 0); soma.textContent = 'Soma das paradas: ' + Math.round(t * 100) + '%' + (Math.abs(t - 1) > 0.001 ? ' (devia dar 100%)' : ''); soma.classList.toggle('aj-erro', Math.abs(t - 1) > 0.001); } }
    function mostra(c) { var v = pega(G, c), L = linhas[c]; L.r.value = v; L.n.textContent = String(Math.round(v * 100) / 100); L.l.classList.toggle('aj-mudou', v !== ORIG[c]); }
    CAMPOS.forEach(function (c) {
      if (!c[1]) { pn.appendChild(el('h4', '', c[0])); return; }
      if (typeof ORIG[c[0]] !== 'number') { return; }
      var l = el('label', 'aj-linha'), r = el('input'), n = el('b');
      l.appendChild(el('span', '', c[1])); r.type = 'range'; r.min = c[2]; r.max = c[3]; r.step = c[4];
      l.appendChild(r); l.appendChild(n); pn.appendChild(l);
      linhas[c[0]] = { r: r, n: n, l: l };
      r.addEventListener('input', function () {
        poe(G, c[0], Number(r.value)); mostra(c[0]); somaChances();
        var s = salvos(); if (Number(r.value) === ORIG[c[0]]) { delete s[c[0]]; } else { s[c[0]] = Number(r.value); } localStorage.setItem(CHAVE, JSON.stringify(s));
      });
      mostra(c[0]);
      if (c[0] === 'monsters.troll.afasta.chances.3') { soma = el('p', 'aj-nota'); pn.appendChild(soma); somaChances(); }
    });

    var bx = el('div', 'aj-botoes');
    function botao(txt, f) { var b = el('button', '', txt); b.type = 'button'; b.addEventListener('click', f); bx.appendChild(b); return b; }
    botao('Renascer o troll', function () {
      var st = NZ.debug.state(); if (!st) { return; }
      st.mobs.forEach(function (m) {
        if (m.kind !== 'troll') { return; }
        var sp = sim.w.spawnById[m.id] || m, D = G.monsters.troll;
        m.alive = true; m.hp = D.hp; m.x = sp.x; m.z = sp.z; m.fight = m.luta = false; m.calm = 0; m.prep = 0; m.atkCd = 0; m.baile = null; m.arr = null;
      });
      aviso('Troll de volta à casa dele.');
    });
    botao('Copiar valores', function () {
      var s = salvos(), txt = Object.keys(s).length ? Object.keys(s).map(function (k) { return k + ': ' + ORIG[k] + ' → ' + s[k]; }).join('\n') : 'Nada mudou.';
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { aviso('Copiado. Cole no chat.'); }, function () { window.prompt('Copie:', txt); });
    });
    botao('Restaurar', function () {
      Object.keys(ORIG).forEach(function (k) { if (typeof ORIG[k] === 'number') { poe(G, k, ORIG[k]); if (linhas[k]) { mostra(k); } } });
      localStorage.removeItem(CHAVE); somaChances(); aviso('Valores originais de volta.');
    });
    pn.appendChild(bx);
    var msg = el('p', 'aj-nota'); pn.appendChild(msg);
    function aviso(t) { msg.textContent = t; }

    // equipamento com um clique: põe na bolsa e veste (flechas: 50)
    pn.appendChild(el('h4', '', 'Equipar (um clique)'));
    var slots = {}, ordem = [];
    Object.keys(G.items).forEach(function (k) {
      var it = G.items[k]; if (!it || !it.slot) { return; }
      if (!slots[it.slot]) { slots[it.slot] = []; ordem.push(it.slot); } slots[it.slot].push(k);
    });
    ordem.forEach(function (s) {
      var nm = s; Object.keys(G.equipSlots).forEach(function (k) { var q = G.equipSlots[k]; if (q && q.type === s && q.name) { nm = q.name; } });
      var g = el('div', 'aj-equip'); g.appendChild(el('span', '', nm));
      slots[s].forEach(function (k) {
        var b = el('button', '', G.items[k].name); b.type = 'button';
        b.addEventListener('click', function () {
          var st = NZ.debug.state(); if (!st) { aviso('Comece o jogo primeiro.'); return; }
          var p = st.player; p.inv[k] = (p.inv[k] || 0) + (G.items[k].stack ? 50 : 1);
          var cls = G.items[k].class && G.weaponClasses[G.items[k].class];
          if (cls && cls.ammo) { p.inv[cls.ammo] = (p.inv[cls.ammo] || 0) + 50; }
          aviso(sim.equip(st, k));
        });
        g.appendChild(b);
      });
      pn.appendChild(g);
    });

    document.body.appendChild(bt); document.body.appendChild(pn);
  }

  var tenta = setInterval(function () {
    if (!(window.NZ && NZ.debug && NZ.debug.sim)) { return; }
    clearInterval(tenta); monta(NZ.debug.sim.w.game, NZ.debug.sim);
  }, 200);
})();
