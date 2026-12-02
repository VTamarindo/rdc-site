/* Netzach · Laboratório (ambiente de teste de combate, árvore de habilidades, maestria e classes)
   Usa as contas reais do jogo (NZ.calc.stats, Sim.prototype.strike, maestria...) com os números de data/game.json,
   mais o rascunho da árvore (data/arvore.json) e das classes (data/classes.json). Não toca em saves nem no jogo.
   O que você edita aqui fica no navegador (localStorage "nzlab-*"); para levar ao jogo, exporte o JSON e copie para o arquivo. */
(function (NZ) {
  'use strict';
  var C = NZ.calc, G, V, world, base, TREE, TREE0, CLS, CLS0, build, aba = 'combate';
  var LS = 'nzlab-';

  // ---------- utilidades ----------
  function $(id) { return document.getElementById(id); }
  function copia(o) { return JSON.parse(JSON.stringify(o)); }
  function keys(o) { return Object.keys(o || {}).filter(function (k) { return k.charAt(0) !== '_'; }); }
  function pct(v, d) { return (v * 100).toFixed(d === undefined ? 0 : d) + '%'; }
  function num(v, d) { return (+v).toFixed(d === undefined ? 1 : d).replace('.', ','); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fetchJson(u) { return fetch(u, { cache: 'no-store' }).then(function (r) { if (!r.ok) { throw new Error(u + ': ' + r.status); } return r.json(); }); }
  function guarda(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { /* sem espaço ou bloqueado: segue sem guardar */ } }
  function le(k) { try { var t = localStorage.getItem(LS + k); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function tempo(s) { return s < 90 ? Math.round(s) + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : s < 172800 ? num(s / 3600) + ' h' : num(s / 86400) + ' dias'; }

  // ---------- build ----------
  function buildNova() {
    var a = {}; keys(G.attributes).forEach(function (k) { a[k] = 0; });
    return { lv: 10, stance: 'ofensiva', attr: a, equip: { arma: 'espada_aco' }, mae: 1, tree: {} };
  }
  function pontosAttr(b) { return G.player.pointsPerLevel * (b.lv - 1); }
  function gastoAttr(b) { return keys(b.attr).reduce(function (s, k) { return s + (b.attr[k] || 0); }, 0); }
  function pontosArvore(b) { return Math.floor((TREE.pontosPorNivel || 0) * (b.lv - 1)); }
  function gastoArvore(b) { return keys(b.tree).reduce(function (s, k) { return s + (b.tree[k] || 0); }, 0); }
  function classeArma(b) { var it = b.equip.arma && G.items[b.equip.arma]; return it && it.class ? it.class : null; }
  function usosAte(lv) { var n = 0, l; for (l = 2; l <= lv; l++) { n += C.custoMaestria(G, l); } return n; }

  // bônus somados da árvore (mesmas chaves de game.json → attributes)
  function bonusArvore(tree) {
    var b = {};
    keys(tree).forEach(function (id) {
      var n = tree[id], no = TREE.nos[id]; if (!no || !n) { return; }
      for (var e in no.ef) { b[e] = (b[e] || 0) + no.ef[e] * n; }
    });
    return b;
  }
  // monta o jogador do jogo a partir da build; a árvore entra como uma peça invisível com bônus
  function jogador(b) {
    var p = base.player, a = {}, s, cls = classeArma(b), tb = bonusArvore(b.tree), arv = G.items.__arvore;
    p.lv = b.lv; p.attr = copia(b.attr); p.stance = b.stance; p.hp = 1e9; p.mode = 'manual';
    for (s in G.equipSlots) { if (s.charAt(0) !== '_') { a[s] = b.equip[s] || null; } }
    if (cls && G.weaponClasses[cls].ammo) { a.municao = G.weaponClasses[cls].ammo; }
    arv.bonus = {}; arv.def = tb.def || 0;
    for (s in tb) { if (s !== 'def') { arv.bonus[s] = tb[s]; } }
    a.anel3 = '__arvore'; p.equip = a;
    p.inv = { pocao: 99, flecha: 999 };
    p.maestria = {}; if (cls) { p.maestria[cls] = usosAte(b.mae); }
    return p;
  }
  function ficha(b) {
    var p = jogador(b), s = C.stats(world, p), W = G.stances[b.stance], cls = s.cls && G.weaponClasses[s.cls];
    var medio = (s.min + s.max) / 2, acerto = 1, ch = null;
    if (cls && cls.acerto) { ch = C.chances(cls.acerto, C.maestria(world, p, s.cls)); acerto = ch.cheio + ch.raspao * cls.fraco; }
    s.dpsBruto = medio * (1 + s.crit * (s.critMult - 1)) * acerto * W.dmg / s.interval;
    s.corte = s.def > 0 ? s.def / (s.def + G.combat.armorK) : 0; s.acerto = ch; s.acertoMedio = acerto;
    return s;
  }

  // ---------- combate ----------
  function rand(st) { // o mesmo sorteio do jogo (js/sim.js, rnd), para o laboratório ser reproduzível com a semente
    var t = (st.seed = (st.seed + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // um duelo sem movimento (os dois já se alcançam): cada lado ataca de interval em interval, a barra começa vazia.
  // O jogador bebe poção abaixo de 40% da vida (com a espera do jogo). Não conta a finta do bicho, a fuga, o desgaste
  // da armadura nem a quebra da arma (a chance de quebrar é mostrada à parte).
  function duelo(b, kind, rng, opts, log) {
    var p = jogador(b), s = C.stats(world, p), def = G.monsters[kind], ms = C.mobStats(def), W = G.stances[b.stance];
    var fk = { w: world }, strike = NZ.Sim.prototype.strike, cls = s.cls && G.weaponClasses[s.cls];
    var mae = s.cls ? C.maestria(world, p, s.cls) : 0, dt = 0.05, t = 0, hp = s.hp, mhp = def.hp, pcd = s.interval, mcd = def.interval;
    var pocoes = opts.pocoes, potCd = 0, veneno = null, cura = Math.round(G.player.potionHeal * s.potion), golpes = 0, tomou = 0;
    function L(txt) { if (log) { log.push('[' + t.toFixed(1) + ' s] ' + txt); } }
    while (mhp > 0 && hp > 0 && t < opts.maxSeg) {
      t += dt; potCd -= dt; pcd -= dt; mcd -= dt;
      if (veneno) { hp -= veneno.dps * dt; veneno.t -= dt; if (veneno.t <= 0) { veneno = null; } }
      if (pcd <= 0) {
        var ac = 1, h = strike.call(fk, rng, s, ms, W.dmg);
        if (cls && cls.acerto) {
          var c = C.chances(cls.acerto, mae), q = rand(rng);
          ac = q < c.cheio ? 1 : q < c.cheio + c.raspao ? cls.fraco : 0;
          h.n = ac ? Math.max(1, Math.round(h.n * ac)) : 0; h.crit = h.crit && ac > 0;
        }
        mhp -= h.n; golpes++; pcd += s.interval;
        L('você ' + (ac === 0 ? 'ERRA' : ac < 1 ? 'raspa' : h.crit ? 'CRITA' : 'acerta') + ' ' + h.n + ' (' + def.name + ': ' + Math.max(0, Math.round(mhp)) + '/' + def.hp + ')');
      }
      if (mhp <= 0) { break; }
      if (mcd <= 0) {
        var m = strike.call(fk, rng, ms, s, W.taken); hp -= m.n; tomou += m.n; mcd += def.interval;
        if (def.poison && !(veneno && veneno.t > def.poison.sec)) { veneno = { dps: def.poison.dps, t: def.poison.sec }; }
        L(def.name + (m.crit ? ' CRITA ' : ' acerta ') + m.n + ' (você: ' + Math.max(0, Math.round(hp)) + '/' + s.hp + ')');
      }
      if (hp > 0 && hp < s.hp * 0.4 && pocoes > 0 && potCd <= 0) { pocoes--; potCd = G.player.potionCooldown; hp = Math.min(s.hp, hp + cura); veneno = null; L('poção: você ' + Math.round(hp) + '/' + s.hp); }
    }
    return { vitoria: mhp <= 0 && hp > 0, t: t, hp: Math.max(0, hp), hpMax: s.hp, pocoes: opts.pocoes - pocoes, golpes: golpes, tomou: tomou };
  }
  function monta(b, kind, n, opts) {
    var rng = { seed: 20261202 }, i, r, R = { n: n, v: 0, t: 0, hpFim: 0, pocoes: 0, golpes: 0, tomou: 0 };
    for (i = 0; i < n; i++) {
      r = duelo(b, kind, rng, opts);
      if (r.vitoria) { R.v++; R.t += r.t; R.hpFim += r.hp / r.hpMax; R.golpes += r.golpes; }
      R.pocoes += r.pocoes; R.tomou += r.tomou;
    }
    R.win = R.v / n; R.ttk = R.v ? R.t / R.v : 0; R.hpFim = R.v ? R.hpFim / R.v : 0; R.golpes = R.v ? R.golpes / R.v : 0; R.pocoes /= n; R.tomou /= n;
    return R;
  }
  function monstros() { return keys(G.monsters).filter(function (k) { return G.monsters[k].dmg && G.monsters[k].hp; }); }
  function corWin(w) { return w >= 0.9 ? 'ok' : w < 0.5 ? 'ruim' : ''; }

  // ---------- painel da build ----------
  function montaPainel() {
    $('b-stance').innerHTML = keys(G.stances).map(function (k) { return '<option value="' + k + '">' + esc(G.stances[k].name) + '</option>'; }).join('');
    $('b-attrs').innerHTML = keys(G.attributes).map(function (k) {
      return '<div class="attr"><span title="' + esc(G.attributes[k].desc) + '">' + esc(G.attributes[k].name) + '</span><input type="range" data-attr="' + k + '" min="0" value="0"><b id="av-' + k + '">0</b></div>';
    }).join('');
    var h = '';
    keys(G.equipSlots).forEach(function (s) {
      var sl = G.equipSlots[s]; if (s === 'municao') { return; }
      var ops = keys(G.items).filter(function (id) { return id.indexOf('~') < 0 && G.items[id].slot === sl.type && !G.items[id].stack; });
      if (!ops.length) { return; }
      h += '<div class="equip"><span>' + esc(sl.name) + '</span><select data-slot="' + s + '"><option value="">—</option>' +
        ops.map(function (id) { var it = G.items[id]; return '<option value="' + id + '">' + esc(it.name) + (it.dmg ? ' (' + it.dmg.join('–') + ')' : it.def ? ' (def ' + it.def + ')' : '') + '</option>'; }).join('') + '</select></div>';
    });
    $('b-equip').innerHTML = h;
    $('b-lv').onchange = function () { build.lv = Math.max(1, Math.min(40, +this.value || 1)); ajustaPontos(); mudou(); };
    $('b-stance').onchange = function () { build.stance = this.value; mudou(); };
    $('b-mae').oninput = function () { build.mae = +this.value; mudou(); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-attr]'), function (el) {
      el.oninput = function () { var k = el.getAttribute('data-attr'), outros = gastoAttr(build) - build.attr[k]; build.attr[k] = Math.max(0, Math.min(+el.value, pontosAttr(build) - outros)); mudou(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-slot]'), function (el) {
      el.onchange = function () { build.equip[el.getAttribute('data-slot')] = el.value || null; mudou(); };
    });
    $('b-exp').onclick = function () { $('b-json').hidden = false; $('b-json').value = JSON.stringify(build, null, 1); $('b-json').select(); };
    $('b-imp').onclick = function () {
      if ($('b-json').hidden) { $('b-json').hidden = false; $('b-json').value = ''; $('b-json').placeholder = 'Cole a build aqui e clique em Importar de novo'; return; }
      try { build = Object.assign(buildNova(), JSON.parse($('b-json').value)); ajustaPontos(); mudou(); } catch (e) { alert('JSON inválido: ' + e.message); }
    };
    $('b-zera').onclick = function () { build = buildNova(); mudou(); };
  }
  function ajustaPontos() { // nível menor tira o que passa dos pontos (do último para o primeiro)
    var ks = keys(build.attr), pa = pontosAttr(build), k, id;
    while (gastoAttr(build) > pa) { k = ks.filter(function (x) { return build.attr[x] > 0; }).pop(); build.attr[k]--; }
    var ids = keys(build.tree), pt = pontosArvore(build);
    while (gastoArvore(build) > pt) { id = ids.filter(function (x) { return build.tree[x] > 0; }).pop(); build.tree[id]--; if (!build.tree[id]) { delete build.tree[id]; } }
  }
  function atualizaPainel() {
    $('b-lv').value = build.lv; $('b-stance').value = build.stance; $('b-mae').value = build.mae; $('b-mae-v').textContent = build.mae;
    var pa = pontosAttr(build);
    keys(build.attr).forEach(function (k) {
      var el = document.querySelector('[data-attr="' + k + '"]'); el.max = pa; el.value = build.attr[k]; $('av-' + k).textContent = build.attr[k];
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-slot]'), function (el) { el.value = build.equip[el.getAttribute('data-slot')] || ''; });
    $('b-pontos').textContent = 'Pontos de atributo: ' + (pa - gastoAttr(build)) + ' livres de ' + pa + ' (' + G.player.pointsPerLevel + ' por nível).';
    $('b-arv').textContent = 'Pontos da árvore: ' + (pontosArvore(build) - gastoArvore(build)) + ' livres de ' + pontosArvore(build) + '.';
    var s = ficha(build), cls = classeArma(build);
    $('b-mae').disabled = !cls; $('b-mae').title = cls ? '' : 'Sem arma de classe equipada';
    $('b-ficha').innerHTML = [
      ['Vida', s.hp], ['Dano por golpe', num(s.min) + '–' + num(s.max)], ['Intervalo', num(s.interval, 2) + ' s'], ['DPS esperado', num(s.dpsBruto)],
      ['Crítico', pct(s.crit, 1) + ' (×' + num(s.critMult, 2) + ')'], ['Defesa', num(s.def, 1) + ' (corta ' + pct(s.corte) + ')'], ['Alcance', num(s.reach) + ' m'],
      ['Passo', '×' + num(s.move, 2)], ['Recuperação', '×' + num(s.regen, 2)], s.acerto ? ['Arco: cheio/raspão/erra', pct(s.acerto.cheio) + '/' + pct(s.acerto.raspao) + '/' + pct(s.acerto.erra)] : null,
      s.noAmmo ? ['Atenção', 'sem munição'] : null
    ].filter(Boolean).map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('');
  }
  function mudou() { guarda('build', build); atualizaPainel(); desenha(); }

  // ---------- aba Combate ----------
  var cfg = { monstro: 'lobo', n: 1000, pocoes: 3, maxSeg: 300 };
  function abaCombate() {
    var el = $('aba-combate'), R = monta(build, cfg.monstro, cfg.n, cfg), def = G.monsters[cfg.monstro];
    var cls = classeArma(build), chq = cls ? C.chanceQuebra(world, jogador(build), build.equip.arma, cls) : 0;
    var h = '<h2>Combate</h2><div class="linha"><label>Inimigo <select id="c-m">' + monstros().map(function (k) { return '<option value="' + k + '"' + (k === cfg.monstro ? ' selected' : '') + '>' + esc(G.monsters[k].name) + '</option>'; }).join('') +
      '</select></label><label>Duelos <input id="c-n" type="number" min="50" max="20000" step="50" value="' + cfg.n + '"></label><label>Poções <input id="c-p" type="number" min="0" max="50" value="' + cfg.pocoes + '"></label><button id="c-log">Um duelo com registro</button></div>' +
      '<p class="nota">' + esc(def.name) + ': ' + def.hp + ' de vida, dano ' + def.dmg.join('–') + ', defesa ' + (def.def || 0) + ', golpe a cada ' + def.interval + ' s' + (def.poison ? ', veneno ' + def.poison.dps + '/s por ' + def.poison.sec + ' s' : '') + '. Duelo sem movimento: os dois já se alcançam.</p>' +
      '<div class="cards">' +
      '<div class="card"><b class="' + corWin(R.win) + '">' + pct(R.win, 1) + '</b><span>vitórias</span></div>' +
      '<div class="card"><b>' + (R.v ? num(R.ttk) + ' s' : '—') + '</b><span>tempo médio para vencer (' + num(R.golpes) + ' golpes)</span></div>' +
      '<div class="card"><b>' + pct(R.hpFim) + '</b><span>vida que sobra, nas vitórias</span></div>' +
      '<div class="card"><b>' + num(R.tomou) + '</b><span>dano recebido por duelo</span></div>' +
      '<div class="card"><b>' + num(R.pocoes) + '</b><span>poções gastas por duelo</span></div>' +
      '<div class="card"><b>' + pct(1 - Math.pow(1 - chq, R.golpes || 1), 1) + '</b><span>chance de a arma quebrar no duelo</span></div></div>' +
      '<pre class="log" id="c-saida" hidden></pre><h3>Contra todos os bichos</h3><table class="tab"><tr><th>Bicho</th><th>Vitórias</th><th>Tempo</th><th>Vida que sobra</th><th>Dano recebido</th><th>Poções</th></tr>' +
      monstros().map(function (k) {
        var r = monta(build, k, Math.min(cfg.n, 400), cfg);
        return '<tr><td>' + esc(G.monsters[k].name) + '</td><td class="' + corWin(r.win) + '">' + pct(r.win) + '</td><td>' + (r.v ? num(r.ttk) + ' s' : '—') + '</td><td>' + (r.v ? pct(r.hpFim) : '—') + '</td><td>' + num(r.tomou) + '</td><td>' + num(r.pocoes) + '</td></tr>';
      }).join('') + '</table>';
    el.innerHTML = h;
    $('c-m').onchange = function () { cfg.monstro = this.value; desenha(); };
    $('c-n').onchange = function () { cfg.n = Math.max(50, Math.min(20000, +this.value || 1000)); desenha(); };
    $('c-p').onchange = function () { cfg.pocoes = Math.max(0, +this.value || 0); desenha(); };
    $('c-log').onclick = function () {
      var log = [], r = duelo(build, cfg.monstro, { seed: (Math.random() * 1e9) | 0 }, cfg, log);
      $('c-saida').hidden = false; $('c-saida').textContent = log.join('\n') + '\n\n' + (r.vitoria ? 'VITÓRIA' : 'DERROTA') + ' em ' + num(r.t) + ' s.';
    };
  }

  // ---------- aba Árvore ----------
  function nivelNo(id) { return build.tree[id] || 0; }
  function reqOk(id) { var r = (TREE.nos[id].req || {}); return keys(r).every(function (q) { return nivelNo(q) >= r[q]; }); }
  function podeSubir(id) { return reqOk(id) && nivelNo(id) < TREE.nos[id].max && gastoArvore(build) < pontosArvore(build); }
  function podeDescer(id) { // não deixa tirar o ponto de que outro nó depende
    if (!nivelNo(id)) { return false; }
    var n = nivelNo(id) - 1;
    return keys(build.tree).every(function (o) { var r = (TREE.nos[o] && TREE.nos[o].req) || {}; return !(build.tree[o] > 0 && r[id] !== undefined && n < r[id]); });
  }
  function problemasArvore(T) {
    var p = [], ef = keys(G.attributes).reduce(function (a, k) { for (var e in G.attributes[k].per) { a[e] = 1; } return a; }, { critMult: 1, def: 1 });
    keys(T.nos).forEach(function (id) {
      var n = T.nos[id];
      if (!T.ramos[n.ramo]) { p.push(id + ': ramo "' + n.ramo + '" não existe'); }
      if (!(n.max >= 1)) { p.push(id + ': max inválido'); }
      keys(n.req).forEach(function (q) { if (!T.nos[q]) { p.push(id + ': requer "' + q + '", que não existe'); } else if (n.req[q] > T.nos[q].max) { p.push(id + ': requer ' + n.req[q] + ' de "' + q + '", que só tem ' + T.nos[q].max); } });
      keys(n.ef).forEach(function (e) { if (!ef[e]) { p.push(id + ': efeito "' + e + '" não existe no jogo'); } });
    });
    return p;
  }
  function abaArvore() {
    var el = $('aba-arvore'), tb = bonusArvore(build.tree), h = '<h2>Árvore de habilidades</h2><p class="nota">Clique para subir um nível; clique com o botão direito (ou Shift+clique) para tirar. Pontos livres: <b>' +
      (pontosArvore(build) - gastoArvore(build)) + '</b> de ' + pontosArvore(build) + ' (' + (TREE.pontosPorNivel || 0) + ' por nível). <button id="t-zera">Zerar árvore</button></p><div class="ramos">';
    keys(TREE.ramos).forEach(function (r) {
      var nos = keys(TREE.nos).filter(function (id) { return TREE.nos[id].ramo === r; }), gasto = nos.reduce(function (s, id) { return s + nivelNo(id); }, 0);
      nos.sort(function (a, b) { return TREE.nos[a].row - TREE.nos[b].row || TREE.nos[a].col - TREE.nos[b].col; });
      h += '<div class="ramo"><h3>' + esc(TREE.ramos[r].nome) + ' · ' + gasto + ' pts</h3><p class="nota">' + esc(TREE.ramos[r].sobre || '') + '</p><div class="grade">';
      nos.forEach(function (id) {
        var n = TREE.nos[id], v = nivelNo(id), req = keys(n.req).map(function (q) { return esc(TREE.nos[q] ? TREE.nos[q].nome : q) + ' ' + n.req[q]; }).join(', ');
        h += '<button class="no' + (v ? ' on' : '') + (v >= n.max ? ' cheio' : '') + (!v && !reqOk(id) ? ' trava' : '') + '" data-no="' + id + '" style="grid-column:' + (n.col + 1) + '"><span class="r">' + v + '/' + n.max + '</span>' + esc(n.nome) +
          '<small>' + esc(n.desc || '') + (req ? '<br>Requer: ' + req : '') + '</small></button>';
      });
      h += '</div></div>';
    });
    h += '</div><h3>Bônus da árvore</h3><p>' + (keys(tb).map(function (e) { return e + ': +' + num(tb[e], 3); }).join(' · ') || '<span class="mu">nenhum</span>') + '</p>' +
      '<h3>Editar a árvore (JSON)</h3><p class="nota">Mude nós, números e requisitos, clique em Aplicar: tudo no laboratório já usa a nova árvore. Para levar ao jogo, copie o texto para <code>lab/data/arvore.json</code>.</p>' +
      '<textarea id="t-json" class="grande" spellcheck="false">' + esc(JSON.stringify(TREE, null, 1)) + '</textarea><div class="linha"><button id="t-aplica">Aplicar</button><button id="t-volta">Voltar ao arquivo</button></div><div id="t-msg" class="nota"></div>';
    el.innerHTML = h;
    function baixa(id) { if (podeDescer(id)) { build.tree[id]--; if (!build.tree[id]) { delete build.tree[id]; } mudou(); } }
    Array.prototype.forEach.call(el.querySelectorAll('[data-no]'), function (b) {
      var id = b.getAttribute('data-no');
      b.onclick = function (e) { if (e.shiftKey) { baixa(id); } else if (podeSubir(id)) { build.tree[id] = nivelNo(id) + 1; mudou(); } };
      b.oncontextmenu = function (e) { e.preventDefault(); baixa(id); };
    });
    $('t-zera').onclick = function () { build.tree = {}; mudou(); };
    $('t-aplica').onclick = function () {
      try {
        var T = JSON.parse($('t-json').value), p = problemasArvore(T);
        if (p.length) { $('t-msg').innerHTML = '<span class="ruim">' + p.map(esc).join('<br>') + '</span>'; return; }
        TREE = T; guarda('arvore', T); keys(build.tree).forEach(function (id) { if (!T.nos[id]) { delete build.tree[id]; } }); ajustaPontos(); mudou();
      } catch (e) { $('t-msg').innerHTML = '<span class="ruim">JSON inválido: ' + esc(e.message) + '</span>'; }
    };
    $('t-volta').onclick = function () { TREE = copia(TREE0); guarda('arvore', null); build.tree = {}; mudou(); };
  }

  // ---------- aba Maestria ----------
  var maeCls = 'espada';
  function grafico(pts, arco) {
    var W = 640, H = 220, L = 34, B = 20, T = 8, R = 8, pw = W - L - R, ph = H - T - B, N = pts.length;
    function x(i) { return L + pw * i / (N - 1); }
    function y(v) { return T + ph * (1 - v); }
    function linha(idx, cor) {
      var d = pts.map(function (p, i) { return p[idx] === null ? '' : (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(p[idx]).toFixed(1); }).join('');
      return '<path d="' + d + '" fill="none" stroke="' + cor + '" stroke-width="2.5"/>';
    }
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Curvas da maestria">', i;
    for (i = 0; i <= 4; i++) { s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(i / 4) + '" y2="' + y(i / 4) + '" stroke="#3a2f22"/><text x="4" y="' + (y(i / 4) + 4) + '" fill="#a89a80" font-size="10">' + (i * 25) + '%</text>'; }
    for (i = 0; i < N; i++) { s += '<text x="' + x(i) + '" y="' + (H - 5) + '" fill="#a89a80" font-size="10" text-anchor="middle">' + pts[i][0] + '</text>'; }
    return s + linha(1, '#5aa0d9') + linha(2, '#e08b3a') + (arco ? linha(3, '#7fb069') : '') + '</svg>';
  }
  function abaMaestria() {
    var el = $('aba-maestria'), M = G.maestria, WC = G.weaponClasses[maeCls], N = M.niveis;
    var h = '<h2>Maestria</h2><div class="linha"><label>Classe <select id="m-c">' + keys(G.weaponClasses).map(function (k) { return '<option value="' + k + '"' + (k === maeCls ? ' selected' : '') + '>' + esc(G.weaponClasses[k].name) + '</option>'; }).join('') +
      '</select></label><span class="nota">' + N + ' níveis; o nível 2 custa ' + M.golpes + ' ataques e cada um custa ×' + M.cresce + ' o anterior. Tempo = luta contínua, um ataque a cada ritmo do nível anterior.</span></div>' +
      '<div class="scroll"><table class="tab"><tr><th>Nível</th><th>Custo</th><th>Acumulado</th><th>Tempo (acum.)</th><th>Efeito</th><th>Ritmo</th><th>Crítico +</th><th>Quebra ×</th>' + (WC.acerto ? '<th>Cheio</th><th>Raspão</th><th>Erra</th>' : '') + '</tr>';
    var acum = 0, tempoAcum = 0, pts = [], lv;
    for (lv = 1; lv <= N; lv++) {
      var custo = C.custoMaestria(G, lv), e = C.efeitoMaestria(G, lv), rit = WC.ritmo[0] + (WC.ritmo[1] - WC.ritmo[0]) * e;
      acum += custo; tempoAcum += custo * (lv > 1 ? WC.ritmo[0] + (WC.ritmo[1] - WC.ritmo[0]) * C.efeitoMaestria(G, lv - 1) : 0);
      var ch = WC.acerto ? C.chances(WC.acerto, e) : null;
      h += '<tr' + (lv === build.mae && classeArma(build) === maeCls ? ' style="background:#3a2e1c"' : '') + '><td>' + lv + '</td><td>' + (custo || '—') + '</td><td>' + acum + '</td><td>' + (lv > 1 ? tempo(tempoAcum) : '—') + '</td><td>' + pct(e, 1) + '</td><td>' + num(rit, 2) + ' s</td><td>+' + pct(M.critico * e, 1) + '</td><td>×' + num(1 - M.corte * e, 2) + '</td>' +
        (ch ? '<td>' + pct(ch.cheio) + '</td><td>' + pct(ch.raspao) + '</td><td>' + pct(ch.erra) + '</td>' : '') + '</tr>';
      pts.push([lv, e, (rit - WC.ritmo[1]) / (WC.ritmo[0] - WC.ritmo[1] || 1), ch ? ch.cheio : null]);
    }
    h += '</table></div><h3>Curvas (0 a 100%)</h3>' + grafico(pts, !!WC.acerto) + '<p class="nota">Azul: efeito do nível. Laranja: ritmo (cheio = ritmo lento, vazio = ritmo rápido). ' + (WC.acerto ? 'Verde: chance de acertar em cheio. ' : '') +
      'A coluna Quebra multiplica a chance de quebra da arma (qualidade.quebra × este número).</p>';
    el.innerHTML = h;
    $('m-c').onchange = function () { maeCls = this.value; desenha(); };
  }

  // ---------- aba Classes ----------
  var cmp = { lv: 10, mae: 3, monstro: 'lobo' };
  // transforma uma classe numa build no nível lv (pontos de atributo pelos pesos, árvore pela ordem)
  function aplicaClasse(c, lv, mae) {
    var b = buildNova(), pts, ks = keys(c.attr), soma = ks.reduce(function (s, k) { return s + c.attr[k]; }, 0) || 1, gasto = 0, maior = ks[0];
    b.lv = lv; b.mae = mae; b.stance = c.postura || 'ofensiva'; b.equip = copia(c.equip || {});
    pts = pontosAttr(b);
    ks.forEach(function (k) { b.attr[k] = Math.floor(pts * c.attr[k] / soma); gasto += b.attr[k]; if (c.attr[k] > c.attr[maior]) { maior = k; } });
    if (maior) { b.attr[maior] += pts - gasto; }
    var livre = pontosArvore(b), saved = build; build = b;
    (c.arvore || []).forEach(function (id) { if (TREE.nos[id] && livre > gastoArvore(b) && podeSubir(id)) { b.tree[id] = nivelNo(id) + 1; } });
    build = saved; return b;
  }
  function abaClasses() {
    var el = $('aba-classes'), ids = keys(CLS.classes), h = '<h2>Classes</h2><p class="nota">Cada classe é um rascunho: pesos dos atributos, equipamento, ordem dos pontos da árvore e postura. A tabela abaixo as coloca lado a lado no mesmo nível.</p>' +
      '<div class="linha"><label>Nível <input id="k-lv" type="number" min="1" max="40" value="' + cmp.lv + '"></label><label>Maestria <input id="k-mae" type="number" min="1" max="15" value="' + cmp.mae + '"></label>' +
      '<label>Inimigo <select id="k-m">' + monstros().map(function (k) { return '<option value="' + k + '"' + (k === cmp.monstro ? ' selected' : '') + '>' + esc(G.monsters[k].name) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="scroll"><table class="tab"><tr><th>Classe</th><th>Vida</th><th>Dano</th><th>Intervalo</th><th>DPS</th><th>Crítico</th><th>Defesa</th><th>Vitórias</th><th>Tempo</th><th>Vida que sobra</th><th></th></tr>';
    ids.forEach(function (id) {
      var c = CLS.classes[id], b = aplicaClasse(c, cmp.lv, cmp.mae), saved = build, s, r;
      build = b; s = ficha(b); r = monta(b, cmp.monstro, 400, cfg); build = saved;
      h += '<tr><td><b>' + esc(c.nome) + '</b><br><span class="mu">' + esc(c.sobre || '') + '</span></td><td>' + s.hp + '</td><td>' + num(s.min) + '–' + num(s.max) + '</td><td>' + num(s.interval, 2) + ' s</td><td>' + num(s.dpsBruto) + '</td><td>' + pct(s.crit, 1) + '</td><td>' + num(s.def, 1) + '</td><td class="' + corWin(r.win) + '">' + pct(r.win) + '</td><td>' + (r.v ? num(r.ttk) + ' s' : '—') + '</td><td>' + (r.v ? pct(r.hpFim) : '—') + '</td><td><button data-ap="' + id + '">Usar</button></td></tr>';
    });
    h += '</table></div><div class="linha"><button id="k-salva">Salvar a build atual como classe nova</button></div><h3>Editar as classes (JSON)</h3><textarea id="k-json" class="grande" spellcheck="false">' + esc(JSON.stringify(CLS, null, 1)) + '</textarea>' +
      '<div class="linha"><button id="k-aplica">Aplicar</button><button id="k-volta">Voltar ao arquivo</button></div><div id="k-msg" class="nota"></div>';
    el.innerHTML = h;
    $('k-lv').onchange = function () { cmp.lv = Math.max(1, Math.min(40, +this.value || 1)); desenha(); };
    $('k-mae').onchange = function () { cmp.mae = Math.max(1, Math.min(15, +this.value || 1)); desenha(); };
    $('k-m').onchange = function () { cmp.monstro = this.value; desenha(); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-ap]'), function (b) { b.onclick = function () { build = aplicaClasse(CLS.classes[b.getAttribute('data-ap')], build.lv, build.mae); mudou(); }; });
    $('k-salva').onclick = function () {
      var nome = prompt('Nome da classe:'); if (!nome) { return; }
      var seq = [], attr = {}; keys(build.attr).forEach(function (k) { if (build.attr[k]) { attr[k] = build.attr[k]; } });
      keys(build.tree).forEach(function (id) { for (var i = 0; i < build.tree[id]; i++) { seq.push(id); } });
      seq.sort(function (a, b) { return TREE.nos[a].row - TREE.nos[b].row; });
      CLS.classes[nome.toLowerCase().replace(/[^a-z0-9]+/g, '_')] = { nome: nome, sobre: '', attr: attr, equip: copia(build.equip), arvore: seq, postura: build.stance };
      guarda('classes', CLS); desenha();
    };
    $('k-aplica').onclick = function () {
      try { var N = JSON.parse($('k-json').value); if (!N.classes) { throw new Error('falta "classes"'); } CLS = N; guarda('classes', N); desenha(); }
      catch (e) { $('k-msg').innerHTML = '<span class="ruim">JSON inválido: ' + esc(e.message) + '</span>'; }
    };
    $('k-volta').onclick = function () { CLS = copia(CLS0); guarda('classes', null); desenha(); };
  }

  // ---------- abas ----------
  var ABAS = { combate: abaCombate, arvore: abaArvore, maestria: abaMaestria, classes: abaClasses };
  function desenha() {
    keys(ABAS).forEach(function (k) { $('aba-' + k).hidden = k !== aba; });
    var sc = window.scrollY; ABAS[aba](); window.scrollTo(0, sc);
    Array.prototype.forEach.call(document.querySelectorAll('#abas button'), function (b) { b.className = b.getAttribute('data-aba') === aba ? 'on' : ''; });
  }

  Promise.all([fetchJson('../data/game.json'), fetchJson('../data/vila.json'), fetchJson('data/arvore.json'), fetchJson('data/classes.json')]).then(function (d) {
    G = d[0]; V = d[1]; TREE0 = d[2]; CLS0 = d[3];
    TREE = le('arvore') || copia(TREE0); CLS = le('classes') || copia(CLS0);
    world = new NZ.World(G, V); base = NZ.settle(world, NZ.migrate(NZ.newState(world, 12345)));
    G.items.__arvore = { name: 'Árvore de habilidades', slot: 'anel', bonus: {}, def: 0, noBag: true }; // só do laboratório
    build = Object.assign(buildNova(), le('build') || {}); ajustaPontos();
    montaPainel(); atualizaPainel(); desenha();
    Array.prototype.forEach.call(document.querySelectorAll('#abas button'), function (b) { b.onclick = function () { aba = b.getAttribute('data-aba'); desenha(); }; });
    window.NZLAB = { get build() { return build; }, ficha: ficha, duelo: duelo, monta: monta, aplicaClasse: aplicaClasse, get tree() { return TREE; }, get G() { return G; } };
  }).catch(function (e) { document.body.insertAdjacentHTML('beforeend', '<p class="ruim" style="padding:16px">Não abriu: ' + esc(e.message) + '. Abra pelo servidor de teste (http://localhost:8080/netzach/lab/), não direto do arquivo.</p>'); });
})(window.NZ = window.NZ || {});
