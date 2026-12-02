// Interface: HUD, barra de habilidades, abas (Classe, Árvore, Maestria, Debug) e o log de eventos.
(function () {
  var C = SB.cfg, rt = SB.rt, bus = SB.bus, aba = 'classe', pausado = false, filtro = '';
  function $(i) { return document.getElementById(i); }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function barra(f, cor, txt) { return '<div class="bar"><i style="width:' + Math.max(0, Math.min(1, f)) * 100 + '%;background:' + cor + '"></i><span>' + txt + '</span></div>'; }

  SB.hud = function () {
    var E = SB.estado, p = rt.p, nx = C.jogador.xpBase * E.nivel;
    $('hud').innerHTML = '<b>' + (E.classe ? C.classes[E.classe].nome : 'Sem classe') + (E.espec ? ' · ' + C.espec[E.classe][E.espec].nome : '') + ' · nv ' + E.nivel + '</b>' +
      barra(p.hp / SB.hpMax(), '#7fb069', 'Vida ' + Math.ceil(p.hp) + '/' + SB.hpMax()) + barra(p.stam / C.jogador.stam, '#5aa0d9', 'Fôlego ' + Math.floor(p.stam)) +
      barra(E.xp / nx, '#d9a441', 'XP ' + E.xp + '/' + nx) + '<span class="mu">pontos: ' + E.pontos + ' · auto-ataque: ' + (p.auto ? 'ligado' : 'desligado') + (rt.buffs.length ? ' · buffs: ' + rt.buffs.length : '') + '</span>';
    var h = '';
    for (var i = 0; i < 4; i++) {
      var id = E.slots[i], n = id && C.arvore.nos[id], cd = id ? Math.max(0, (rt.cds[id] || 0) - rt.t) : 0;
      h += '<div class="slot' + (id ? '' : ' vazio') + '" data-i="' + i + '"><b>' + (i + 1) + '</b> ' + (id ? esc(n.nome) + '<br><small class="mu">' + n.ativa.tipo + ' · ' + n.ativa.custo + ' fôlego' + (cd > 0 ? ' · ' + cd.toFixed(1) + 's' : '') + '</small><div class="cd" style="width:' + (cd > 0 ? cd / n.ativa.cd * 100 : 0) + '%"></div>' : '<small class="mu">vazio</small>') + '</div>';
    }
    $('barra').innerHTML = h;
  };

  var ABAS = {
    classe: function () {
      var E = SB.estado, h = '<h3>Classe base</h3><div class="grade">';
      Object.keys(C.classes).forEach(function (id) { var c = C.classes[id]; h += '<button class="no' + (E.classe === id ? ' on' : '') + '" data-classe="' + id + '"><b>' + c.nome + '</b><small>' + c.sobre + '</small></button>'; });
      h += '</div><h3>Especialização (nível ' + C.jogador.nivelEspec + ')</h3>';
      if (!E.classe) { h += '<p class="mu">Escolha a classe primeiro.</p>'; }
      else {
        h += '<div class="grade">';
        Object.keys(C.espec[E.classe]).forEach(function (id) { var s = C.espec[E.classe][id]; h += '<button class="no' + (E.espec === id ? ' on' : '') + (E.nivel < C.jogador.nivelEspec ? ' trava' : '') + '" data-espec="' + id + '"><b>' + s.nome + '</b><small>' + s.sobre + '</small></button>'; });
        h += '</div>' + (E.nivel < C.jogador.nivelEspec ? '<p class="mu">Libera no nível ' + C.jogador.nivelEspec + ' (ou use Debug).</p>' : '');
      }
      var m = SB.mods(); return h + '<h3>Bônus somados (SB.mods)</h3><p>' + Object.keys(m).map(function (k) { return k + ': ' + (Math.round(m[k] * 1000) / 1000); }).join(' · ') + '</p>';
    },
    arvore: function () {
      var E = SB.estado, h = '<div class="linha"><span>Pontos livres: <b>' + E.pontos + '</b></span><button data-act="respec">Redistribuir tudo</button><span class="mu">clique: sobe · botão direito: tira</span></div>';
      Object.keys(C.arvore.ramos).forEach(function (r) {
        var lib = SB.ramoLiberado(r);
        h += '<h3>' + C.arvore.ramos[r] + (lib ? '' : ' (fora da classe)') + '</h3><div class="grade">';
        Object.keys(C.arvore.nos).filter(function (id) { return C.arvore.nos[id].ramo === r; }).forEach(function (id) {
          var n = C.arvore.nos[id], v = SB.nivelNo(id), mot = SB.motivoTrava(id);
          var desc = n.ativa ? 'ATIVA ' + n.ativa.tipo + (n.ativa.mult ? ' ×' + n.ativa.mult : '') + ' · recarga ' + n.ativa.cd + 's · ' + n.ativa.custo + ' fôlego' : Object.keys(n.mods).map(function (k) { return '+' + n.mods[k] + ' ' + k; }).join(', ') + ' por nível';
          h += '<button class="no' + (v ? ' on' : '') + (v >= n.max ? ' cheio' : '') + (mot && !v ? ' trava' : '') + '" data-no="' + id + '"><span class="r">' + v + '/' + n.max + '</span><b>' + n.nome + '</b><small>' + desc + '</small>' + (mot && v < n.max ? '<small class="ruim">' + mot + '</small>' : '') + '</button>';
        });
        h += '</div>';
      });
      return h;
    },
    maestria: function () {
      var h = '<p class="mu">Usos por arma → nível. Bônus por nível acima do 1: ' + Object.keys(C.maestria.porNivel).map(function (k) { return '+' + C.maestria.porNivel[k] * 100 + '% ' + k; }).join(', ') + '.</p><table><tr><th>Arma</th><th>Nível</th><th>Usos</th><th>Próximo</th></tr>';
      Object.keys(C.armas).forEach(function (a) { var g = SB.progressoMaestria(a); h += '<tr' + (SB.estado.arma === a ? ' style="background:#3a2e1c"' : '') + '><td>' + C.armas[a].nome + '</td><td>' + g.lv + '</td><td>' + g.usos + '</td><td>' + (g.max ? 'máximo' : g.para) + '</td></tr>'; });
      return h + '</table>';
    },
    debug: function () {
      return '<h3>Inimigos</h3><div class="linha">' + Object.keys(C.inimigos).map(function (k) { return '<button data-surge="' + k + '">+ ' + C.inimigos[k].nome + '</button>'; }).join('') +
        '<button data-act="limpaInim">Remover todos</button><label><input type="checkbox" data-act="reaparece"' + (rt.reaparece ? ' checked' : '') + '> reaparecem</label></div>' +
        '<h3>Personagem</h3><div class="linha"><button data-act="xp50">+50 XP</button><button data-act="nivel">+1 nível</button><button data-act="ponto">+1 ponto</button><button data-act="curar">Curar tudo</button><button data-act="stam">Encher fôlego</button><button data-act="cds">Zerar recargas</button></div>' +
        '<h3>Arma na mão</h3><div class="linha">' + Object.keys(C.armas).map(function (a) { return '<button data-arma="' + a + '"' + (SB.estado.arma === a ? ' class="on"' : '') + '>' + C.armas[a].nome + '</button>'; }).join('') + '</div>' +
        '<h3>Maestria</h3><div class="linha">' + Object.keys(C.armas).map(function (a) { return '<button data-uso="' + a + '">+10 usos ' + C.armas[a].nome + '</button>'; }).join('') + '</div>' +
        '<h3>Velocidade do tempo</h3><div class="linha">' + [0.25, 0.5, 1, 2, 4].map(function (v) { return '<button data-esc="' + v + '"' + (rt.escala === v ? ' class="on"' : '') + '>×' + v + '</button>'; }).join('') + '</div>' +
        '<h3>Tudo</h3><div class="linha"><button data-act="reseta">Apagar progresso e recomeçar</button></div>';
    }
  };
  var NOMES = { classe: 'Classe', arvore: 'Árvore', maestria: 'Maestria', debug: 'Debug' };
  function painel() {
    $('abas').innerHTML = Object.keys(NOMES).map(function (k) { return '<button data-aba="' + k + '"' + (k === aba ? ' class="on"' : '') + '>' + NOMES[k] + '</button>'; }).join('');
    $('painel').innerHTML = ABAS[aba]();
  }
  var ACT = {
    respec: function () { SB.respec(); }, limpaInim: function () { rt.inimigos = []; rt.p.alvo = null; bus.emit('debug', { acao: 'remover inimigos' }); }, reaparece: function (el) { rt.reaparece = el.checked; },
    xp50: function () { SB.ganhaXp(50, 'debug'); }, nivel: function () { SB.ganhaXp(C.jogador.xpBase * SB.estado.nivel - SB.estado.xp, 'debug'); },
    ponto: function () { SB.estado.pontos++; SB.salva(); bus.emit('ui:mudou'); }, curar: function () { rt.p.hp = SB.hpMax(); }, stam: function () { rt.p.stam = C.jogador.stam; }, cds: function () { rt.cds = {}; },
    reseta: function () { if (confirm('Apagar o progresso do sandbox?')) { SB.reseta(); } }
  };
  $('painel').addEventListener('click', function (e) {
    var b = e.target.closest('[data-classe],[data-espec],[data-no],[data-act],[data-surge],[data-arma],[data-uso],[data-esc]'); if (!b) { return; }
    var d = b.dataset;
    if (d.classe) { SB.escolheClasse(d.classe); } else if (d.espec) { if (!SB.escolheEspec(d.espec)) { bus.emit('espec:recusada', { motivo: 'nível ou classe' }); } }
    else if (d.no) { SB.aprende(d.no); } else if (d.act) { ACT[d.act](b); } else if (d.surge) { SB.surgir(d.surge); }
    else if (d.arma) { SB.trocaArma(d.arma); } else if (d.uso) { SB.somaMaestria(d.uso, 10); } else if (d.esc) { rt.escala = +d.esc; painel(); }
  });
  $('painel').addEventListener('contextmenu', function (e) { var b = e.target.closest('[data-no]'); if (b) { e.preventDefault(); SB.desaprende(b.dataset.no); } });
  $('abas').addEventListener('click', function (e) { var b = e.target.closest('[data-aba]'); if (b) { aba = b.dataset.aba; painel(); } });
  bus.on('ui:mudou', painel);

  var log = $('log'), linhas = [];
  bus.on('*', function (d, nome) {
    if (nome === 'ui:mudou' || pausado) { return; }
    var txt = '[' + rt.t.toFixed(1).padStart(6) + '] ' + nome + ' ' + JSON.stringify(d);
    if (filtro && txt.toLowerCase().indexOf(filtro) < 0) { return; }
    var cls = /dano/.test(nome) ? 'e-dano' : /morte|morreu/.test(nome) ? 'e-morte' : /maestria|nivel|classe|espec/.test(nome) ? 'e-maestria' : /hab|buff/.test(nome) ? 'e-hab' : /xp/.test(nome) ? 'e-xp' : '';
    linhas.push('<span class="' + cls + '">' + esc(txt) + '</span>'); if (linhas.length > 300) { linhas.shift(); }
    var fim = log.scrollTop + log.clientHeight >= log.scrollHeight - 8; log.innerHTML = linhas.join('\n'); if (fim) { log.scrollTop = log.scrollHeight; }
  });
  $('filtro').oninput = function () { filtro = this.value.toLowerCase(); };
  $('pausa').onclick = function () { pausado = !pausado; this.textContent = pausado ? 'Continuar' : 'Pausar'; };
  $('limpa').onclick = function () { linhas = []; log.innerHTML = ''; };
  $('barra').addEventListener('pointerdown', function (e) { var s = e.target.closest('[data-i]'); if (s) { e.preventDefault(); SB.usa(+s.dataset.i); } });
  $('btn-alvo').onclick = function () { SB.alvoProximo(); };
  $('btn-auto').onclick = function () { rt.p.auto = !rt.p.auto; bus.emit('auto', { ligado: rt.p.auto }); };
  SB.painel = painel;
})();
