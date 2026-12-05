/* Netzach · interface, entrada, laço de tempo e save (protótipo da vila) */
(function (NZ) {
  'use strict';
  // TODA publicação troca VERSION aqui e o ?v= no index.html: o Cloudflare guarda js e css por 4 h no navegador,
  // e com o mesmo ?v= o HTML novo roda com o código velho. SAVE_VER só muda quando o jogo deve recomeçar do zero.
  var VERSION = '20261204-2', SAVE_VER = '20261105-3';
  var $ = function (id) { return document.getElementById(id); };
  // relógio do jogo: a hora do site, contada pelo relógio interno do navegador, que não muda com a data do aparelho.
  // sem resposta do site, usa a hora do aparelho; aí as diárias só aceitam datas que avançam (ver dayNum em sim.js)
  var clock = null, clockShift = 0;
  function clockNow() { return (clock ? clock.base + performance.now() - clock.perf : Date.now()) + clockShift; }
  function clockSync() {
    var ask = fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
      var d = Date.parse(r.headers.get('Date'));
      if (d) { clock = { base: d, perf: performance.now() }; }
    }).catch(function () { /* sem site: segue com o relógio que já tem */ });
    return Promise.race([ask, new Promise(function (ok) { setTimeout(ok, 2500); })]);
  }
  var calc = NZ.calc;
  var G, V, world, sim, st, view, camp = null, campDados = null; // camp: o modo história (js/campanha.js)
  // a hora fixa do céu na campanha e na tela inicial (game.json → campanha.hora); no modo livre o céu segue o relógio
  function horaFixa() { var d = new Date(clockNow()); d.setHours(0, 0, 0, 0); return d.getTime() + G.campanha.hora * 3600000; }
  function campanha() { return !!(st && st.modo === 'campanha'); }
  // campanha antes do mundo aberto (até o fazendeiro dizer "me encontre perto do pasto"): a macro ainda não existe.
  // Some da tela (body.sem-macro esconde o que tem a classe macro-ui), do mapa e dos atalhos; volta sozinha no fim do capítulo
  function semMacro() { return campanha() && !camp.fim(); }
  var DT, CAP, THRESH;
  var lastReal = clockNow(), acc = 0, prev = null, away = null;
  var keys = {}, pad = {}, lookHold = 0, drag = null, ctrl = null;
  var newVersion = false;
  var dailyNext = 0; // quando as missões diárias reiniciam (ms do relógio real)
  var LINE_MS = 10000, lineTxt = null, lineEnd = 0, hintSeen = false;
  var openWin = null, npcOpen = null, toastT = 0, baseTitle = document.title;
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  var isTouch = ('ontouchstart' in window) || (window.matchMedia && matchMedia('(pointer: coarse)').matches);

  // ---------- uma aba só ----------
  // Ao abrir, a aba avisa as outras ('nova'). Cada aba antiga responde 'fechando' na hora, salva, sobe o save para a nuvem
  // (até 5 s), para o jogo e manda 'passa' com o espaço que estava aberto: a aba nova abre direto nele, sem a tela inicial.
  // Mesmo navegador só (BroadcastChannel): o save passa pelo localStorage, que as abas dividem. Sem o canal, nada muda.
  var aba = { id: Math.random().toString(36).slice(2) + Date.now().toString(36), canal: null, fechada: false, espera: false, entrega: null, pronto: false };
  try { aba.canal = new BroadcastChannel('netzach-aba'); } catch (e) { /* navegador antigo: as abas não se falam */ }
  function abaManda(m) { try { aba.canal.postMessage(m); } catch (e) { /* canal fechado */ } }
  if (aba.canal) {
    aba.canal.onmessage = function (e) {
      var m = e.data || {};
      if (m.tipo === 'nova' && m.id !== aba.id) { if (!aba.fechada) { passaAdiante(m.id); } return; }
      if (m.para !== aba.id) { return; }
      if (m.tipo === 'fechando') { aba.espera = true; }
      else if (m.tipo === 'passa') { aba.espera = false; if (!aba.entrega || !aba.entrega.slot) { aba.entrega = m; } if (aba.pronto) { usaEntrega(); } }
    };
    abaManda({ tipo: 'nova', id: aba.id });
  }

  // ---------- carregar ----------
  if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(function () { /* sem ele, o jogo só não abre sem internet */ }); }
  function getJSON(u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(u); } return r.json(); }); }
  // data/campanha.json: as cenas do roteirizador (tools/montar_campanha.ps1). Sem ele, só o modo livre
  var campanhaJSON = getJSON('data/campanha.json?v=' + VERSION).catch(function () { return null; });
  // ?mapa=regiao: o mapa de região (4 km, com relevo) que vem do editor por tools/importar_mapa.py, para teste
  // ?mapa=teste: ambiente de teste fechado (data/teste.json: chão plano, os bichos, NPCs e regras de sempre), com o modo desenvolvedor ligado
  var MAPA = /[?&]mapa=regiao\b/.test(location.search) ? 'data/regiao.json' : /[?&]mapa=teste\b/.test(location.search) ? 'data/teste.json' : 'data/vila.json';
  Promise.all([getJSON('data/game.json?v=' + VERSION), getJSON(MAPA + '?v=' + VERSION), NZ.loadArt('art/', VERSION), campanhaJSON, clockSync()]).then(function (d) { start(d[0], d[1], d[2], d[3]); })
    .catch(erroCarga);
  function erroCarga(e) {
    if (titleOn) { titleOn = false; openWin = null; $('w-title').hidden = true; }
    $('loading').hidden = false;
    $('loading').textContent = /WebGL/.test(e.message) ? 'Este navegador está sem WebGL, que o jogo usa para desenhar. Feche o navegador inteiro e abra de novo, ou tente outro.' : 'Não foi possível carregar os dados (' + e.message + '). Abra por um servidor, não direto do arquivo.';
  }

  function start(game, vila, art, campanha) {
    G = game; V = vila; campDados = campanha;
    DT = G.settings.tickSec; CAP = G.settings.offlineCapHours * 3600; THRESH = G.settings.returnThresholdSec;
    world = new NZ.World(G, V); sim = new NZ.Sim(world);
    slotsMigrate();
    // a tela inicial aparece já, antes da cena 3D: montar a cena (new NZ.View) leva quase 1 s sem placa de vídeo, e antes
    // isso era 1 s a mais de tela preta. O resto vai para a tarefa seguinte, depois que o navegador pinta a tela; é uma
    // tarefa só, então um clique feito enquanto ela roda espera e já encontra tudo pronto
    if (!aba.fechada && !aba.espera && !aba.entrega) { $('loading').hidden = true; showTitle(); }
    depoisDaPintura(function () { try { monta(art); } catch (e) { erroCarga(e); } });
  }
  // fn roda logo depois da próxima pintura (requestAnimationFrame é antes dela; o setTimeout dentro, depois). Aba escondida
  // não pinta: aí vai pelo tempo
  function depoisDaPintura(fn) {
    var feito = false;
    function vai() { if (!feito) { feito = true; fn(); } }
    requestAnimationFrame(function () { setTimeout(vai, 0); });
    setTimeout(vai, 150);
  }
  // a cena 3D e o resto do jogo (ver start)
  function monta(art) {
    view = new NZ.View($('view'), world, art);
    // o navegador derrubou a parte gráfica: o aviso aparece e some quando ela volta (view.js, Renderer)
    view.r.aoCair = function (caiu) {
      clearTimeout(view.caiuT); $('loading').hidden = !caiu;
      $('loading').textContent = caiu ? 'O navegador reiniciou a parte gráfica. Trazendo a imagem de volta…' : 'Carregando…';
      if (caiu) { view.caiuT = setTimeout(function () { if (st) { save(); } $('loading').textContent = 'A imagem não voltou. Recarregue a página: o progresso está salvo.'; }, 8000); }
    };
    // o céu e as texturas são pintados depois que a tela inicial aparece, um pouco por vez
    (function aquece() { setTimeout(function () { try { if (view.r.aquece(12)) { aquece(); } } catch (e) { /* ficam para quando aparecerem */ } }, 30); })();
    // atrás da tela inicial: o céu visto de dentro do trigo, deitado, como no começo da campanha; não é de nenhum save
    vitrine = NZ.newState(world, 1);
    vitrine.player.x = G.campanha.inicio.x; vitrine.player.z = G.campanha.inicio.z;
    camp = NZ.campanha({
      G: G, world: world, view: view, sim: sim, dados: campDados,
      save: function () { save(); }, toast: function (t, s) { toast(t, s); }, quests: function () { renderQuests(); }, novaMissao: function (t) { avisoMissao(t); },
      eventos: function () { handleEvents(); hudT = 0; },
      janela: cenaJanela, janelaAberta: function () { return openWin; },
      guardado: function () { return performance.now() < guardUntil; },
      entrada: function () { return ctrl && ctrl.active() ? 'controle' : isTouch ? 'toque' : 'teclado'; }
    });
    $('loading').hidden = true; $('ver').textContent = VERSION;
    if (isTouch) { document.body.classList.add('touch'); $('pad').hidden = false; $('menu-ctrl').hidden = false; ctrlSet(ctrlLoad()); }
    bindInput(); bindTitle(); bindConta(); ctrl = NZ.controle(ctrlApi()); resize(); window.addEventListener('resize', resize);
    if (MAPA === 'data/teste.json') { ligaDev(); } // ambiente de teste: já abre no modo desenvolvedor
    setInterval(clockSync, 600000); // o relógio interno pode parar com o computador suspenso
    if (isTouch) { ['touchend', 'click'].forEach(function (ev) { window.addEventListener(ev, celularCheio, true); }); }
    fullUi(); document.addEventListener('fullscreenchange', fullUi); document.addEventListener('webkitfullscreenchange', fullUi);
    NZ.debug = { state: function () { return st; }, view: function () { return view; }, sim: sim, interact: function (ref) { interact(ref); }, clockNow: clockNow, clockShift: function (ms) { clockShift += ms; }, slot: function () { return slot; },
      copias: function () { var o = {}; for (var i = 1; i <= SLOTS; i++) { try { var c = JSON.parse(localStorage.getItem(slotKey(i) + '-copia')); if (c) { o[i] = c; } } catch (e) { /* nada */ } } return o; },
      nuvem: function () { return st ? sobe() : nuvem(); } }; // para testes

    $('aba-volta').addEventListener('click', function () { location.reload(); }); // recarregar = abrir de novo: a outra aba passa o jogo para cá
    inicioComVez();
    setInterval(function () { if (!document.hidden) { vezPulso(); } }, vez.PULSO);

    // na tela inicial não há jogo rodando: nada a salvar nem tempo fora a contar (cada save conta o seu ao ser aberto)
    document.addEventListener('visibilitychange', function () {
      if (!st || aba.fechada) { return; }
      if (document.hidden) { beginAway(clockNow()); save(); sobe(true); }
      // voltar à aba: primeiro confere se outro aparelho pegou o jogo enquanto esta estava escondida; senão, segue e sobe
      else { vezPulso(function (perdeu) { if (perdeu || !st || aba.fechada) { return; } if (away) { endAway(clockNow()); } document.title = baseTitle; clockSync(); save(); sobe(); }); }
    });
    window.addEventListener('pagehide', function () {
      if (aba.fechada) { return; }
      save(); sobe(true);
      if (vez.minha && vezPronta()) { Conta.sessao.libera(GAME, aba.id, slot, true).catch(function () { /* nada */ }); } // saiu: o próximo não espera
    });
    setInterval(function () {
      if (!st || aba.fechada) { return; }
      if (away) { catchUp(clockNow()); }
      save();
      if ((nuvemT += 5) >= NUVEM_SEG) { sobe(); }
    }, 5000);
    requestAnimationFrame(frame);
  }

  // ---------- save: um por personagem, até SLOTS, cada um na sua chave (saveKey-1 ... saveKey-10), no mesmo formato do save único de antes ----------
  // O número da chave (slot) é só onde o personagem mora; na tela inicial aparecem os personagens, não os espaços. Os 3 espaços
  // de antes (saveKey-1 a -3) são as mesmas chaves: viram personagens sem conversão.
  // Com conta (js/conta.js), cada conta tem as suas chaves (saveKey-u<id>-1...) e elas espelham a nuvem; sem conta, saveKey-1...
  // O save leva savedAt (quando foi gravado) e cloud (o savedAt que a nuvem tinha da última vez que os dois bateram):
  // savedAt diferente de cloud = mudou aqui e falta subir. Espaço apagado com conta vira { del: true } para o apagar chegar à nuvem.
  var SLOTS = 10, slot = 0, vitrine = null, GAME = 'netzach';
  var slotDono = '', slotCloud = null, ultimo = null; // de quem é o save aberto, o que a nuvem tem dele, e o último save gravado ({ t, json })
  function dono() { var u = window.Conta && Conta.usuario(); return u ? u.id : ''; }
  // no mapa de região (teste) os saves ficam à parte e não vão para a nuvem: o teste não mexe no progresso de verdade
  var MAPA_REGIAO = MAPA !== 'data/vila.json';
  function slotKey(n, uid) { if (uid === undefined) { uid = dono(); } return G.settings.saveKey + (MAPA_REGIAO ? (MAPA === 'data/teste.json' ? '-teste' : '-regiao') : '') + (uid ? '-u' + uid : '') + '-' + n; }
  function ler(n, uid) { try { return JSON.parse(localStorage.getItem(slotKey(n, uid))); } catch (e) { return null; } }
  function grava(n, uid, env) { try { localStorage.setItem(slotKey(n, uid), typeof env === 'string' ? env : JSON.stringify(env)); return true; } catch (e) { return false; } }
  function carimbo(env) { return env ? Math.round(env.savedAt || env.lastReal || 0) : 0; }
  // o save que perde uma troca (nuvem × aparelho) não some: fica numa cópia por espaço (NZ.debug.copias() mostra)
  function copia(n, uid, env) { if (env && env.state) { try { localStorage.setItem(slotKey(n, uid) + '-copia', JSON.stringify(env)); } catch (e) { /* sem espaço: segue */ } } }
  function apagaSlot(n) {
    var uid = dono();
    try {
      if (!uid) { localStorage.removeItem(slotKey(n, '')); return; }
      var velho = ler(n, uid);
      grava(n, uid, { v: 1, del: true, savedAt: Math.round(clockNow()), cloud: velho ? velho.cloud : undefined });
    } catch (e) { /* nada */ }
  }
  // o save único de antes (saveKey sem número) vira o espaço 1. A chave velha só sai depois de a cópia estar gravada e lida de volta
  function slotsMigrate() {
    try {
      var old = localStorage.getItem(G.settings.saveKey);
      if (old === null) { return; }
      if (localStorage.getItem(slotKey(1)) === null) {
        localStorage.setItem(slotKey(1), old);
        if (localStorage.getItem(slotKey(1)) !== old) { return; }
      } else if (localStorage.getItem(slotKey(1)) !== old) { return; } // espaço 1 já ocupado por outro: a chave velha fica, intocada
      localStorage.removeItem(G.settings.saveKey);
    } catch (e) { /* sem armazenamento: nada a migrar */ }
  }
  // save enxuto (uns 6 KB em vez de 17): recursos no estado de sempre (vivos, sem espera) não são gravados, pois NZ.settle
  // os recria vivos ao abrir; números quebrados ficam com 3 casas. Só muda o texto gravado, não o jogo rodando
  function enxuto(k, v) {
    if (k === 'nodes' && this && this.player && v && typeof v === 'object') {
      var o = {};
      for (var id in v) { var n = v[id]; if (!(n && n.alive === true && !n.left && Object.keys(n).length === 2)) { o[id] = n; } }
      return o;
    }
    return typeof v === 'number' && v % 1 !== 0 && isFinite(v) ? Math.round(v * 1000) / 1000 : v;
  }
  function save() {
    if (!st || !slot) { return; }
    var t = Math.round(clockNow());
    var json = JSON.stringify({ v: 1, ver: SAVE_VER, lastReal: lastReal, savedAt: t, cloud: slotCloud === null ? undefined : slotCloud, state: st }, enxuto);
    ultimo = { t: t, json: json };
    grava(slot, slotDono, json); // sem armazenamento: segue sem salvar
  }
  function load(n) {
    var s = ler(n);
    if (!(s && s.v === 1 && s.state && s.state.player)) { return null; }
    // protótipo: SAVE_VER novo = jogo recomeça do zero (sem precisar limpar o cache); com conta, o apagar vai também para a nuvem
    if (G.settings.resetSaveOnNewVersion && s.ver !== SAVE_VER) { apagaSlot(n); newVersion = true; return null; }
    return s;
  }

  // ---------- nuvem (só com conta) ----------
  // Na tela inicial, nuvem() acerta os SLOTS espaços: o lado que mudou desde a última troca vence; se os dois mudaram, vence o
  // gravado por último, e o outro fica na cópia. Jogando, sobe() manda o save aberto a cada minuto, ao esconder a aba e ao sair;
  // se outro aparelho gravou esse espaço nesse meio tempo, o jogo abre a versão de lá (a daqui fica na cópia).
  var nuvemSt = '', sincronizando = null, subindo = false, NUVEM_SEG = 60, nuvemT = 0;
  function nuvemPronta() { return !MAPA_REGIAO && !!(window.Conta && Conta.online() && dono()); }
  // a nuvem guarda o save como texto: o JSON do save vai entre aspas dentro do corpo
  function corpo(t, json) { return '{"saved_at":' + t + ',"data":' + (json ? JSON.stringify(json) : 'null') + '}'; }
  // os personagens feitos sem conta neste navegador passam para a conta ao entrar: num espaço livre dela, se houver
  function juntaVisitante(uid) {
    for (var n = 1; n <= SLOTS; n++) {
      var g = ler(n, ''); if (!(g && g.state)) { continue; }
      var alvo = 0;
      for (var m = n, k = 0; k < SLOTS; k++, m = m % SLOTS + 1) { var u = ler(m, uid); if (!(u && u.state)) { alvo = m; break; } }
      if (alvo) { var livre = ler(alvo, uid); g.cloud = livre ? livre.cloud : undefined; g.savedAt = Math.max(carimbo(g), livre ? (livre.savedAt || 0) + 1 : 0); grava(alvo, uid, g); }
      else {
        var u2 = ler(n, uid);
        if (carimbo(g) > carimbo(u2)) { copia(n, uid, u2); g.cloud = u2.cloud; grava(n, uid, g); } else { copia(n, uid, g); }
      }
      try { localStorage.removeItem(slotKey(n, '')); } catch (e) { /* nada */ }
    }
  }
  function nuvem() {
    var uid = dono();
    if (!uid) { nuvemSt = ''; return Promise.resolve(); }
    juntaVisitante(uid);
    if (!nuvemPronta()) { nuvemSt = 'off'; return Promise.resolve(); }
    if (sincronizando) { return sincronizando; }
    nuvemSt = 'indo'; nuvemTexto();
    var mudou = false;
    sincronizando = Conta.saves.listar(GAME).then(function (rows) {
      if (dono() !== uid || st) { return; } // trocou de conta ou abriu um jogo enquanto isso: a próxima vez acerta
      var R = {}, sobes = [];
      rows.forEach(function (r) { R[r.slot] = r; });
      for (var n = 1; n <= SLOTS; n++) {
        var L = ler(n, uid), r = R[n], rs = r ? +r.saved_at : null, lt = carimbo(L);
        var puxa = false, manda = false;
        if (!L) { puxa = !!r; }
        else if (!r) { manda = true; }
        else if (lt === rs) { if (L.cloud !== rs) { L.cloud = rs; grava(n, uid, L); } }
        else if (L.cloud === rs) { manda = true; }                   // só mudou aqui
        else if (lt === L.cloud || L.cloud === undefined && !L.state) { puxa = true; } // só mudou lá
        else if (lt > rs) { manda = true; if (r.data && r.data.state) { copia(n, uid, r.data); } } // os dois: vence o mais recente
        else { puxa = true; copia(n, uid, L); }
        if (puxa) {
          var d = r.data;
          if (d && d.state && G.settings.resetSaveOnNewVersion && d.ver !== SAVE_VER) { // save de antes do recomeço: apaga lá também
            newVersion = true; L = { v: 1, del: true, savedAt: Math.round(clockNow()), cloud: rs }; grava(n, uid, L); manda = true;
          } else {
            d = d && d.state ? d : { v: 1, del: true }; d.savedAt = rs; d.cloud = rs; grava(n, uid, d); mudou = true;
          }
        }
        if (manda) { sobes.push(n); }
      }
      return Promise.all(sobes.map(function (n) {
        var L = ler(n, uid), r = R[n];
        return Conta.saves.gravar(GAME, n, r ? +r.saved_at : null, corpo(carimbo(L), L.state ? JSON.stringify(L, enxuto) : null)).then(function (res) {
          if (res === 'ok' && dono() === uid) { var L2 = ler(n, uid); if (L2 && carimbo(L2) === carimbo(L)) { L2.cloud = carimbo(L); grava(n, uid, L2); } }
        });
      }));
    }).then(function () { nuvemSt = 'ok'; }, function () { nuvemSt = 'off'; }).then(function () {
      sincronizando = null;
      if (titleOn && !titleNew && !titleDel && !(contaUi && contaUi.aberto())) { if (mudou || newVersion) { showTitle(); } else { nuvemTexto(); } }
    });
    return sincronizando;
  }
  function nuvemTexto() {
    var el = $('t-nuvem'); if (!el) { return; }
    var u = window.Conta && Conta.usuario(), t = '';
    if (u) {
      t = nuvemSt === 'indo' ? 'Sincronizando com a nuvem…' : nuvemSt === 'off' ? 'Sem conexão com a nuvem: os personagens ficam aqui e sobem quando ela voltar.' : 'Personagens guardados na nuvem: aparecem em qualquer navegador em que você entrar.';
    }
    el.textContent = t; el.hidden = !t || (titleOn && $('t-list').hidden); // fora da lista de personagens (personagem novo, apagar, configurações) fica escondido
    var onde = $('save-onde'); if (onde) { onde.textContent = u ? 'neste navegador e na sua conta' : 'neste navegador'; }
  }
  // sobe o save aberto, se mudou. fechando: a aba está indo embora (uma tacada só, sem esperar resposta).
  // Devolve a promessa do envio (a que já estava indo, se houver), ou nada quando não há o que subir.
  var subida = null;
  function sobe(fechando) {
    if (subindo) { return subida; }
    if (MAPA_REGIAO || !st || !slot || !ultimo || !slotDono || slotDono !== dono() || !(window.Conta && Conta.online())) { return; }
    if (ultimo.t === slotCloud) { return; }
    var u = ultimo, n = slot, quem = slotDono;
    subindo = true; nuvemT = 0;
    subida = Conta.saves.gravar(GAME, n, slotCloud, corpo(u.t, u.json), fechando).then(function (res) {
      subindo = false;
      if (!st || slot !== n || slotDono !== quem) { return; }
      if (res === 'ok') { slotCloud = u.t; nuvemSt = 'ok'; return; }
      if (aba.fechada) { return; } // esta aba está passando o jogo adiante: a aba nova resolve a briga com a nuvem
      return outroAparelho(n, quem);
    }).catch(function () { subindo = false; nuvemSt = 'off'; });
    return subida;
  }

  // ---------- uma aba só: passar o jogo para a aba nova ----------
  function passaAdiante(para) {
    aba.fechada = true;
    abaManda({ tipo: 'fechando', para: para });
    if (!G || !st || !slot) { fechaAba(); abaManda({ tipo: 'passa', para: para, slot: 0 }); return; }
    var n = slot, quem = slotDono;
    save();
    var limite = new Promise(function (ok) { setTimeout(ok, 5000); });
    Promise.race([Promise.resolve(sobe()), limite]).catch(function () { /* sem nuvem: o save local basta */ }).then(function () {
      if (st && slot === n) { save(); } // grava de novo com o carimbo da nuvem já atualizado, para a aba nova não ver briga
      fechaAba();
      abaManda({ tipo: 'passa', para: para, slot: n, dono: quem });
    });
  }
  // para o jogo desta aba e mostra o aviso (o navegador só deixa fechar sozinha a aba que um script abriu)
  function fechaAba(motivo) {
    aba.fechada = true;
    $('aba-txt').textContent = motivo === 'aparelho' ? 'O jogo foi aberto em outro aparelho. Para não rodarem dois ao mesmo tempo, este parou: o progresso foi salvo e seguiu para lá.'
      : 'O jogo foi aberto em outra aba. Para não rodarem dois ao mesmo tempo, esta parou: o progresso foi salvo e seguiu para a aba nova.';
    if (!G) { return; } // ainda carregando: start() vê aba.fechada e mostra o aviso
    if (st) { hide(true); closeAllMarks(); camp.abre(null); }
    if (NZ.som) { NZ.som.musica(false); }
    st = null; slot = 0; slotDono = ''; ultimo = null; away = null; titleOn = false; openWin = null;
    $('hud').hidden = true; $('w-title').hidden = true; $('loading').hidden = true; $('w-aba').hidden = false;
    document.title = baseTitle;
    try { window.close(); } catch (e) { /* não deixou: fica o aviso */ }
  }
  // ---------- um aparelho por vez (com conta: js/conta.js → sessao, tabela do supabase/sessoes.sql) ----------
  // Ao abrir, esta aba pede a vez. Se outro aparelho estava com o jogo aberto (e deu sinal de vida há pouco), a tela espera:
  // lá, o pulso (a cada 5 s) vê que perdeu a vez, salva, sobe o save, libera dizendo qual espaço estava aberto e fecha.
  // Aqui, liberado, o jogo puxa a nuvem e abre direto nesse espaço. Vale sempre o último que abriu. Abas do mesmo navegador
  // continuam se acertando pelo canal acima. Sem a tabela no Supabase ou sem rede, tudo segue como antes
  var NAV_KEY = 'netzach-navegador', navId = '';
  try { navId = localStorage.getItem(NAV_KEY) || ''; if (!navId) { navId = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(NAV_KEY, navId); } } catch (e) { navId = aba.id; }
  var vez = { minha: false, pedindo: false, uid: '', PULSO: 5000, ESPERA: 15000, FRESCO: 25 };
  function vezPronta() { return !!(window.Conta && Conta.sessao && Conta.online() && dono()); }
  function vezPede(cb) {
    if (!vezPronta()) { cb(0); return; }
    var uid = dono(), t0 = Date.now(); vez.pedindo = true;
    function fim(s) { vez.pedindo = false; cb(s); }
    Conta.sessao.pede(GAME, aba.id, navId).then(function (ant) {
      vez.minha = true; vez.uid = uid;
      if (!(ant && ant.aba !== aba.id && ant.navegador !== navId && !ant.liberado && ant.idade < vez.FRESCO)) { fim(0); return; }
      $('loading').textContent = 'Fechando o jogo no outro aparelho…'; $('loading').hidden = false;
      (function confere() {
        Conta.sessao.pulso(GAME, aba.id).then(function (r) {
          if (r && r.aba === aba.id && r.liberado) { fim(r.slot || 0); return; }
          if (!r || r.aba !== aba.id || Date.now() - t0 > vez.ESPERA) { fim(0); return; } // sumiu, outro pediu depois, ou não respondeu
          setTimeout(confere, 1000);
        }, function () { fim(0); });
      })();
    }, function () { fim(0); });
  }
  // ao carregar: pede a vez (se tem conta) e depois abre como sempre; se o outro aparelho estava num save, abre nele
  function inicioComVez() {
    if (!(window.Conta && Conta.sessao && dono())) { abreInicio(); return; }
    Promise.race([Conta.pronto, new Promise(function (ok) { setTimeout(ok, 4000); })]).then(function () {
      vezPede(function (s) {
        if (!s || aba.entrega || aba.espera || aba.fechada) { abreInicio(); return; }
        aba.pronto = true; escondeTitulo();
        $('loading').textContent = 'Abrindo o jogo que estava no outro aparelho…'; $('loading').hidden = false;
        nuvem().then(function () {
          $('loading').hidden = true;
          if (st || aba.fechada) { return; }
          if (load(s)) { play(s); toast('O jogo veio do outro aparelho.', 4); } else { showTitle(); }
        });
      });
    });
  }
  // sinal de vida; outra aba (de outro navegador) com a vez = este aparelho fecha
  function vezPulso(cb) {
    if (!vez.minha || vez.pedindo || aba.fechada || !vezPronta() || dono() !== vez.uid) { if (cb) { cb(false); } return; }
    Conta.sessao.pulso(GAME, aba.id).then(function (r) {
      var perdeu = !!(r && r.aba !== aba.id && !aba.fechada && !(r.navegador === navId && aba.canal));
      if (perdeu) { perdeVez(r.aba, !!cb); }
      if (cb) { cb(perdeu); }
    }, function () { if (cb) { cb(false); } });
  }
  // passa o jogo para o outro aparelho: salva, sobe (até 5 s), libera e fecha. semSubir: esta aba ficou parada escondida
  // e o outro já pode ter jogado; subir agora atropelaria o save de lá
  function perdeVez(para, semSubir) {
    vez.minha = false; aba.fechada = true;
    var n = st ? slot : 0;
    function libera() { Conta.sessao.libera(GAME, para, n).catch(function () { /* o outro desiste de esperar sozinho */ }); fechaAba('aparelho'); }
    if (!st || !slot || semSubir) { if (st) { save(); } libera(); return; }
    save();
    Promise.race([Promise.resolve(sobe()), new Promise(function (ok) { setTimeout(ok, 5000); })]).catch(function () { /* sem nuvem */ }).then(function () {
      if (st && slot === n) { save(); }
      libera();
    });
  }

  // a tela inicial que start() mostrou antes da hora: sai enquanto o jogo de outra aba ou aparelho chega
  function escondeTitulo() { if (titleOn) { titleOn = false; openWin = null; $('w-title').hidden = true; } }
  // depois de carregar: abre o save que veio da outra aba, espera por ele um pouco, ou mostra a tela inicial
  function abreInicio() {
    aba.pronto = true;
    if (aba.fechada) { fechaAba(); return; }
    if (aba.entrega) { usaEntrega(); return; }
    if (aba.espera) {
      escondeTitulo();
      $('loading').textContent = 'Trazendo o jogo da outra aba…'; $('loading').hidden = false;
      setTimeout(function () { if (!st && !titleOn && !aba.fechada) { $('loading').hidden = true; showTitle(); } }, 6000);
      return;
    }
    showTitle();
  }
  function usaEntrega() {
    var m = aba.entrega; aba.entrega = null;
    if (!m || st || aba.fechada || titleNew || titleDel) { return; }
    $('loading').hidden = true;
    if (m.slot && m.dono === dono() && load(m.slot)) { play(m.slot); toast('O jogo veio da outra aba.', 3); return; }
    if (!titleOn) { showTitle(); }
  }
  // outro aparelho gravou este espaço enquanto ele estava aberto aqui: vale o de lá (se lá foi apagado, este continua e recria)
  function outroAparelho(n, quem) {
    return Conta.saves.listar(GAME).then(function (rows) {
      if (!st || slot !== n || slotDono !== quem) { return; }
      var r = rows.filter(function (x) { return x.slot === n; })[0];
      if (!r) { slotCloud = null; return; }
      if (!(r.data && r.data.state)) { slotCloud = +r.saved_at; return; }
      save(); copia(n, quem, JSON.parse(ultimo.json));
      var d = r.data; d.savedAt = +r.saved_at; d.cloud = d.savedAt; grava(n, quem, d);
      st = null; slot = 0; play(n);
      toast('Este personagem foi jogado em outro aparelho: abrindo a versão mais nova.', 5);
    });
  }
  // abre um save (ou começa um novo, com nome) no espaço n; o tempo fora de cada save conta desde a última vez que ele rodou
  // modo (só no jogo novo): 'campanha' ou 'livre'
  function play(n, name, modo) {
    var saved = name ? null : load(n);
    if (!name && !saved) { showTitle(); return; }
    // save gravado por uma versão mais nova do jogo (o outro aparelho, pela nuvem): abrir aqui estragaria o progresso
    if (saved && (saved.state.fmt || 1) > NZ.FORMATO_SAVE) { toast('Este personagem foi salvo por uma versão mais nova do jogo: recarregue a página para atualizar.', 5); return; }
    var env = ler(n);
    slot = n; slotDono = dono(); slotCloud = env && env.cloud !== undefined ? env.cloud : null; ultimo = null; nuvemT = 0;
    away = null; acc = 0; prev = null; dailyNext = 0; keys = {}; pad = {}; lineTxt = null;
    if (saved) { st = NZ.settle(world, NZ.migrate(saved.state)); lastReal = saved.lastReal || clockNow(); }
    else {
      st = NZ.newState(world, (Date.now() % 2147483647) | 0); st.player.name = name; lastReal = clockNow();
      st.modo = 'livre';
      if (modo === 'campanha' && camp.tem()) { camp.novo(st); }
    }
    if (!st.modo) { st.modo = 'livre'; } // save de antes da campanha
    titleOn = false; hide(true); $('w-title').hidden = true; $('hud').hidden = false;
    if (NZ.som) { NZ.som.musica(false); } // a música some devagar ao entrar no jogo
    view.yaw = st.player.yaw; view.pitch = 0; sim.events = [];
    camp.abre(st, !!saved);
    renderLog(); renderQuests(); hudT = 0;
    if (saved) { beginAway(lastReal); endAway(clockNow()); } else if (!campanha()) { toast('Bem-vindo à vila, ' + name + '.', 3); }
    save();
  }
  // jogo novo: a janela da tela inicial some devagar sobre o fundo preto, junto com a música do menu, e o jogo começa no
  // escuro. A campanha segue dali com o texto, as crianças e o clarear dela; o modo livre clareia aqui (clareia)
  var ESCURECE_SEG = 1.4, CLAREIA_SEG = 1.2, escurecendo = false;
  function escurece(fim) {
    if (escurecendo) { return; } // clique duplo no botão: um jogo só
    escurecendo = true;
    var el = document.querySelector('#w-title .win');
    el.style.transition = 'opacity ' + ESCURECE_SEG + 's ease-in'; el.style.opacity = 0;
    if (NZ.som) { NZ.som.musica(false, ESCURECE_SEG + 0.4); } // a música do menu termina junto com a janela
    setTimeout(function () {
      var pr = $('cena-preto'); clearTimeout(pr._t); $('cena-preto-t').textContent = '';
      pr.style.transition = 'none'; pr.style.opacity = 1; pr.hidden = false; // o jogo começa no escuro
      escurecendo = false; fim();
      el.style.transition = 'none'; el.style.opacity = ''; // a janela volta inteira para a próxima vez que a tela inicial abrir
    }, ESCURECE_SEG * 1000 + 60);
  }
  function clareia() {
    if (campanha()) { return; } // a campanha tem o próprio clarear (o acordar)
    var el = $('cena-preto'); clearTimeout(el._t);
    el.hidden = false; el.style.transition = 'none'; el.style.opacity = 1; void el.offsetWidth;
    el.style.transition = 'opacity ' + CLAREIA_SEG + 's ease-out'; el.style.opacity = 0;
    el._t = setTimeout(function () { el.hidden = true; }, CLAREIA_SEG * 1000 + 60);
  }
  function toTitle() {
    save(); sobe(); hide(true); closeAllMarks();
    st = null; camp.abre(null); slot = 0; slotDono = ''; ultimo = null; away = null; document.title = baseTitle;
    showTitle();
  }
  function closeAllMarks() { $('marks').innerHTML = ''; markEls = {}; $('seta-obj').hidden = true; $('missao-nova').hidden = true; $('hover').hidden = true; $('toast').hidden = true; }

  // ---------- tela inicial: os personagens (até SLOTS), cada um com o seu save ----------
  var titleOn = false, titleDel = 0, titleNew = 0, titleCfg = false;
  // a conta, o aviso da nuvem e o botão de configurações só aparecem na primeira parte da tela inicial (a lista de personagens)
  function titleRodape(naLista) { $('t-conta').hidden = !naLista; $('t-cfg-abre').hidden = !naLista; $('t-hub').hidden = !naLista; if (!naLista) { $('t-nuvem').hidden = true; } else { nuvemTexto(); } }
  function slotInfo(n) {
    var s = load(n); if (!s) { return { n: n }; }
    var c = s.state.modo === 'campanha' && s.state.camp;
    return { n: n, name: s.state.player.name || 'Sem nome', lv: s.state.player.lv || 1, when: s.lastReal || 0, modo: c ? (c.fim ? 'Campanha · fim do capítulo 1' : 'Campanha · capítulo 1') : 'Modo livre' };
  }
  function slotLivre() { for (var i = 1; i <= SLOTS; i++) { if (!load(i)) { return i; } } return 0; }
  function ago(ms) {
    var s = (clockNow() - ms) / 1000;
    if (!ms) { return ''; }
    if (s < 60) { return 'agora há pouco'; }
    if (s < 3600) { return 'há ' + Math.floor(s / 60) + ' min'; }
    if (s < 86400) { return 'há ' + Math.floor(s / 3600) + ' h'; }
    var d = new Date(ms); return 'em ' + d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function showTitle() {
    titleOn = false; hide(true); titleOn = true; openWin = 'w-title'; titleDel = titleNew = 0; titleCfg = false;
    if (NZ.som) { NZ.som.musica(true); } // a trilha da tela inicial (js/som.js); começa no primeiro clique ou tecla
    $('hud').hidden = true; $('w-title').hidden = false; guardClicks();
    $('t-list').hidden = false; $('new-form').hidden = true; $('t-del').hidden = true; $('t-cfg').hidden = true; titleRodape(true);
    var all = [], last = null;
    for (var i = 1; i <= SLOTS; i++) { var s0 = slotInfo(i); if (s0.name) { all.push(s0); } }
    $('t-slots').innerHTML = all.map(function (s) {
      if (!last || s.when > last.when) { last = s; }
      return '<li><button type="button" class="t-slot" data-t-play="' + s.n + '"><b>' + esc(s.name) + '</b><span>Nível ' + s.lv + ' · ' + s.modo + '</span><small>Jogado ' + ago(s.when) + '</small></button>' +
        '<button type="button" class="t-apaga" data-t-del="' + s.n + '" aria-label="Apagar o personagem ' + esc(s.name) + '" title="Apagar">Apagar</button></li>';
    }).join('');
    $('t-pers-n').textContent = all.length ? ' (' + all.length + ' de ' + SLOTS + ')' : '';
    $('t-cont').hidden = !last;
    if (last) { $('t-cont').dataset.n = last.n; $('t-cont').textContent = 'Continuar · ' + last.name + ', nível ' + last.lv; }
    $('t-new').disabled = all.length >= SLOTS;
    var msg = !all.length ? 'Nenhum personagem ainda: crie o primeiro.' : all.length >= SLOTS ? 'Você já tem ' + SLOTS + ' personagens: apague um para criar outro.' : '';
    if (newVersion) { msg = 'Versão nova do protótipo (' + VERSION + '): os saves antigos recomeçaram do zero.' + (msg ? ' ' + msg : ''); }
    $('t-msg').textContent = msg; $('t-msg').hidden = !msg;
    if (contaUi && contaUi.aberto()) { contaUi.fechar(); }
    nuvemTexto();
  }
  function titleNewGame(n) {
    titleNew = n; $('t-list').hidden = true; $('new-form').hidden = false; titleRodape(false);
    $('new-name').value = ''; $('new-err').hidden = true;
    // com o controle, focar o campo abriria o teclado do console sem pedir: ele abre quando o jogador aperta A no campo
    if (!(ctrl && ctrl.active())) { setTimeout(function () { try { $('new-name').focus(); } catch (e) { /* nada */ } }, 50); }
  }
  function titleAskDel(n) {
    var s = slotInfo(n); if (!s.name) { return; }
    titleDel = n; $('t-list').hidden = true; $('t-del').hidden = false; titleRodape(false);
    $('t-del-txt').textContent = 'Apagar ' + s.name + ' (nível ' + s.lv + ')? Todo o progresso deste personagem some, e não dá para desfazer.';
  }
  // Esc, B ou Voltar: do nome ou da confirmação volta à lista; na lista não há para onde voltar
  function titleBack() { if (contaUi && contaUi.fechar()) { return; } if (titleNew || titleDel || titleCfg) { showTitle(); } }
  function titleConfig() { titleCfg = true; $('t-list').hidden = true; $('t-cfg').hidden = false; titleRodape(false); cfgMostra(); }
  function cfgMostra() {
    if (!NZ.som) { return; }
    var on = NZ.som.ligado();
    ['cfg-', 'mcfg-'].forEach(function (q) { // a tela inicial (cfg-) e o menu do jogo (mcfg-) mostram a mesma configuração
      $(q + 'som').textContent = 'Som: ' + (on ? 'ligado' : 'desligado'); $(q + 'som').setAttribute('aria-pressed', String(on));
      ['musica', 'efeitos'].forEach(function (k) { var v = Math.round(NZ.som.volume(k) * 100); $(q + k).value = v; $(q + k + '-v').textContent = v + '%'; });
    });
  }
  // painel da conta (js/conta.js) na tela inicial: aberto, ele toma o lugar da lista de personagens
  var contaUi = null;
  function bindConta() {
    if (!window.Conta) { return; }
    contaUi = Conta.painel($('t-conta'), {
      semConta: 'Sem conta: os personagens ficam só neste navegador. Entre para levá-los a qualquer aparelho.',
      comConta: 'Conta',
      aoAbrir: function (aberto) { if (titleOn) { $('t-list').hidden = aberto; $('t-cfg-abre').hidden = aberto; $('t-hub').hidden = aberto; $('t-nuvem').hidden = aberto || !$('t-nuvem').textContent; } }
    });
    Conta.aoMudar(function () {
      if (!dono()) { vez.minha = false; } else if (dono() !== vez.uid && !aba.fechada) { vezPede(function () { /* entrou na conta: este aparelho fica com a vez */ }); }
      if (titleOn && !st) { showTitle(); nuvem(); } else { nuvemTexto(); }
    });
    Conta.pronto.then(function () { if (!st) { nuvem(); } });
  }
  function bindTitle() {
    $('t-slots').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) { return; }
      if (b.dataset.tPlay) { play(+b.dataset.tPlay); } else if (b.dataset.tNew) { titleNewGame(+b.dataset.tNew); } else if (b.dataset.tDel) { titleAskDel(+b.dataset.tDel); }
    });
    $('t-cont').addEventListener('click', function () { play(+this.dataset.n); });
    $('t-new').addEventListener('click', function () { var n = slotLivre(); if (n) { titleNewGame(n); } });
    Array.prototype.forEach.call(document.querySelectorAll('[data-t-back]'), function (b) { b.addEventListener('click', titleBack); });
    $('t-del-ok').addEventListener('click', function () {
      apagaSlot(titleDel);
      showTitle(); nuvem();
    });
    $('new-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var n = $('new-name').value.replace(/\s+/g, ' ').trim();
      if (n.length < 2 || n.length > 20) { $('new-err').textContent = 'Escolha um nome de 2 a 20 letras.'; $('new-err').hidden = false; return; }
      // a nuvem pode ter trazido um personagem para esse espaço enquanto o nome era escrito: vai para outro livre
      if (load(titleNew)) { titleNew = slotLivre(); if (!titleNew) { showTitle(); return; } }
      $('new-name').blur();
      var espaco = titleNew, modo = modoNovo;
      escurece(function () { play(espaco, n, modo); clareia(); });
    });
    // configurações (js/som.js): som ligado ou desligado e o volume da música e dos efeitos; valem para este navegador, fora do save
    $('t-cfg-abre').addEventListener('click', titleConfig);
    // Retornar ao hub: a página inicial do site (a pasta acima do jogo; vale no site, na prévia e no servidor de teste).
    // Só existe na tela inicial: com o jogo aberto, primeiro se volta ao menu inicial (e o jogo grava ao sair)
    $('t-hub').addEventListener('click', function () { location.href = new URL('../', location.href).href; });
    if (NZ.som) {
      ['cfg-', 'mcfg-'].forEach(function (q) {
        $(q + 'som').addEventListener('click', function () { NZ.som.ligado(!NZ.som.ligado()); cfgMostra(); });
        ['musica', 'efeitos'].forEach(function (k) { $(q + k).addEventListener('input', function () { NZ.som.volume(k, this.value / 100); cfgMostra(); }); });
      });
    } else { $('t-cfg-abre').hidden = true; document.querySelector('.menu-som').hidden = true; document.querySelector('.menu-som').previousElementSibling.hidden = true; }
    // os dois botões do jogo novo: o clique vem antes do envio do formulário; Enter no nome vale o primeiro (a campanha)
    var modoNovo = 'campanha';
    Array.prototype.forEach.call(document.querySelectorAll('#new-form [data-modo]'), function (b) { b.addEventListener('click', function () { modoNovo = b.dataset.modo; }); });
    $('new-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') { modoNovo = camp.tem() ? 'campanha' : 'livre'; } });
    if (!camp.tem()) { $('new-camp').hidden = $('new-hint').hidden = true; $('new-livre').hidden = false; modoNovo = 'livre'; } // sem campanha, o modo livre fica à vista
    $('w-title').addEventListener('click', devTap);
  }

  // ---------- tempo fora ----------
  function snapshot() { return { stats: JSON.parse(JSON.stringify(st.stats)), lv: st.player.lv, hp: st.player.hp, on: st.player.macro.on }; }
  function beginAway(fromMs) { if (!away) { away = { snap: snapshot(), start: fromMs, used: 0 }; lastReal = fromMs; } }
  function catchUp(nowMs) {
    var sec = (nowMs - lastReal) / 1000; lastReal = nowMs;
    if (sec <= 0) { return; }
    var wasOn = st.player.macro.on;
    var run = Math.min(sec, Math.max(0, CAP - away.used));
    if (run > 0) { away.used += sim.advance(st, run); }
    if (away.used >= CAP - DT && st.player.macro.on) { sim.stopMacro(st, 'Teto de 4 h fora atingido: o personagem parou para descansar.'); }
    if (wasOn && !st.player.macro.on && document.hidden) { document.title = '(!) ' + baseTitle; }
    sim.events.length = 0; prev = null;
  }
  function endAway(nowMs) {
    catchUp(nowMs);
    var total = (nowMs - away.start) / 1000, snap = away.snap, used = away.used;
    away = null; acc = 0;
    if (total >= THRESH) { report(snap, total, used); }
    renderLog();
  }
  function fmtTime(s) {
    s = Math.round(s); var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    if (h) { return h + ' h ' + (m ? m + ' min' : ''); } if (m) { return m + ' min'; } return s + ' s';
  }
  function report(snap, total, used) {
    var s = st.stats, a = snap.stats, li = [];
    var k = s.kills - a.kills; if (k) { li.push(k + (k > 1 ? ' bichos abatidos' : ' bicho abatido')); }
    for (var it in s.items) { var n = s.items[it] - (a.items[it] || 0); if (n) { li.push('+' + n + ' ' + G.items[it].name.toLowerCase()); } }
    var x = s.xp - a.xp; if (x) { li.push('+' + x + ' de experiência' + (st.player.lv > snap.lv ? ' (nível ' + st.player.lv + ')' : '')); }
    var p = s.potions - a.potions; if (p) { li.push(p + ' poç' + (p > 1 ? 'ões bebidas' : 'ão bebida')); }
    var r = s.retreats - a.retreats; if (r) { li.push(r + ' recuo' + (r > 1 ? 's' : '') + ' para descansar na praça'); }
    var f = s.faints - a.faints; if (f) { li.push(f + ' desmaio' + (f > 1 ? 's' : '')); }
    if (!li.length) { li.push(semMacro() ? 'Nada aconteceu.' : snap.on ? 'Nada aconteceu.' : 'Nada: a macro estava parada.'); }
    $('rep-time').textContent = 'Você ficou fora por ' + fmtTime(total) + (total > used + 1 ? ' (só ' + fmtTime(used) + ' contaram: o teto é de ' + G.settings.offlineCapHours + ' h).' : '.');
    $('rep-list').innerHTML = li.map(function (t) { return '<li>' + t + '</li>'; }).join('');
    $('rep-status').textContent = semMacro() ? '' : st.player.macro.on ? 'A macro continua trabalhando.' : (st.player.macro.stop || 'A macro está parada.');
    show('w-report');
  }

  // ---------- laço ----------
  function snapPrev() {
    var o = { player: { x: st.player.x, z: st.player.z } };
    st.mobs.forEach(function (m) { o[m.id] = { x: m.x, z: m.z }; });
    return o;
  }
  // som do campo de trigo (js/som.js, campo): a distância até o trigo mais perto e de que lado ele está em relação à câmera,
  // dez vezes por segundo. Andando dentro do trigo, o farfalhar cresce; numa casa, fica abafado. Na tela inicial (a música de
  // aventura) e no escuro do acordar da campanha (camp.escuro: as crianças rindo), nada: ele entra com a imagem
  // música de combate: entra quando um bicho bravo persegue o jogador e sai COMBATE_FIM segundos depois do último largar.
  // Com a aba escondida, para (o laço do jogo também para; na volta, ela entra de novo se ainda for o caso)
  var COMBATE_FIM = 4, ultimoAggro = -1e9; // ms do relógio de verdade: o passo do quadro é limitado e, em máquina lenta, 4 s virariam muito mais
  function musicaCombate(t) {
    if (!NZ.som || !NZ.som.combate) { return; }
    if (st && !camp.escuro() && calc.perseguido(world, st)) { ultimoAggro = t; NZ.som.combate(true); return; }
    if (!st || t - ultimoAggro >= COMBATE_FIM * 1000) { NZ.som.combate(false); }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && NZ.som && NZ.som.combate) { ultimoAggro = -1e9; NZ.som.combate(false); } });
  var ambT = 0, ambPos = null, trigos = null;
  function ambiente(dt) {
    var S = NZ.som, s = st; if (!S || !S.campo) { return; }
    if (!s || camp.escuro()) { if (ambPos) { S.campo(null); ambPos = null; } return; }
    ambT += dt; if (ambT < 0.1) { return; }
    var p = s.player, best = null, bd = 1e9, cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    trigos = trigos || (world.vila.fields || []).filter(function (f) { return f.kind === 'trigo'; });
    trigos.forEach(function (f) {
      var qx = cl(p.x, f.x0, f.x1), qz = cl(p.z, f.z0, f.z1), d = Math.hypot(p.x - qx, p.z - qz);
      if (d < bd) { bd = d; best = { x: qx, z: qz }; }
    });
    var anda = !!ambPos && Math.hypot(p.x - ambPos[0], p.z - ambPos[1]) / ambT > 0.5;
    ambPos = [p.x, p.z]; ambT = 0;
    if (!best) { return; }
    var dx = best.x - p.x, dz = best.z - p.z, L = Math.hypot(dx, dz) || 1, y = view.yaw, longe = Math.min(1, bd / 6); // dentro: envolve
    S.campo({
      d: bd, anda: anda && bd === 0, dentro: !!world.salaEm(p.x, p.z),
      pan: (dx * -Math.cos(y) + dz * Math.sin(y)) / L * longe,                 // a direita da tela é (-cos, sin)
      atras: Math.max(0, -(dx * Math.sin(y) + dz * Math.cos(y)) / L) * longe  // a câmera olha para (sin, cos)
    });
  }
  var lastFrame = performance.now();
  function frame(t) {
    requestAnimationFrame(frame);
    if (aba.fechada) { return; } // passou o jogo para outra aba: nada roda nem desenha aqui
    var fdt = Math.min(0.1, (t - lastFrame) / 1000); lastFrame = t;
    ambiente(fdt); musicaCombate(t);
    if (!st) { // tela inicial: fundo preto (#w-title), com a música de aventura; o mundo não é desenhado, e o controle só navega
      ctrl.tick(fdt);
      return;
    }
    var now = clockNow(), gap = (now - lastReal) / 1000;
    if (away) { return; }
    if (gap > THRESH) { beginAway(lastReal); endAway(now); return; }
    lastReal = now;

    ctrl.tick(fdt);
    if (!st) { return; } // o controle acabou de voltar à tela inicial
    var moving = manualMove(fdt);
    acc += gap;
    var guard = 0;
    while (acc >= DT && guard++ < 50) { prev = snapPrev(); sim.tick(st); acc -= DT; }
    handleEvents();
    camp.tick(fdt);
    if (!st) { return; }

    // câmera
    var p = st.player, auto = (p.mode === 'macro' && p.macro.on) || !!p.goto;
    if (auto) {
      lookHold -= fdt;
      if (lookHold <= 0) {
        var d = angDiff(p.yaw, view.yaw);
        view.yaw += d * Math.min(1, fdt * 3.2);
        view.pitch += (-0.12 - view.pitch) * Math.min(1, fdt * 2);
      }
    } else { p.yaw = view.yaw; }
    var autoMoving = auto && prev && (Math.abs(p.x - prev.player.x) + Math.abs(p.z - prev.player.z) > 0.001);
    view.render(st, prev, Math.min(1, acc / DT), fdt, { interp: auto, moving: moving || autoMoving, now: now, clock: clockNow(), hora: campanha() ? horaFixa() : null, deitado: camp.deitado() });
    hud(); marks(); animaQuadro();
    if (npcOpen && !nearOpen()) { hide(); }
  }
  // ---------- saque no chão ----------
  // a janela lista o que o bicho deixou: Pegar um item, ou Pegar tudo; fecha sozinha quando o monte acaba ou o jogador se afasta
  var saqueOpen = null;
  function openSaque(id) { saqueOpen = id; $('saque-msg').textContent = ''; show('w-saque'); renderSaque(); }
  function renderSaque() {
    var s = saqueOpen && sim.saqueDe(st, saqueOpen);
    if (!s) { if (openWin === 'w-saque') { hide(); } return; }
    var p = st.player, livre = calc.bagCap(world, p) - calc.bagCount(world, p);
    $('saque-itens').innerHTML = Object.keys(s.itens).map(function (k) {
      return '<li><span class="saque-ico">' + itemIcon(k) + '</span><span class="saque-nome"' + rarStyle(k) + '>' + esc(qty(s.itens[k], k)) + '</span>' +
        '<button type="button" data-pega="' + esc(k) + '">Pegar</button></li>';
    }).join('');
    if (!$('saque-msg').textContent) { $('saque-msg').textContent = 'Espaço na bolsa: ' + livre + '.'; }
  }
  function saqueTick() { // o monte sumiu (o tempo, a macro) ou o jogador se afastou: a janela fecha
    var s = saqueOpen && sim.saqueDe(st, saqueOpen);
    if (!s || calc.dist(st.player.x, st.player.z, s.x, s.z) > G.settings.interactRange + 1) { saqueOpen = null; hide(); }
  }
  // o que a macro pega sozinha: tudo o que algum animal manso pode deixar (ela não luta com bicho bravo), cada um com Pegar ou Deixar (st.saqueDeixa)
  function saquePossivel() {
    var k = {}; Object.keys(G.monsters).forEach(function (m) { if (G.monsters[m].aggro > 0) { return; } (G.monsters[m].drops || []).forEach(function (d) { (d.equip || [d.item]).forEach(function (i) { k[i] = 1; }); }); });
    return Object.keys(k).filter(function (i) { return G.items[i]; }).sort(function (a, b) { return G.items[a].name.localeCompare(G.items[b].name); });
  }
  function renderSaqueCfg() {
    var D = st.saqueDeixa || (st.saqueDeixa = {});
    $('saque-cfg').innerHTML = saquePossivel().map(function (k) {
      var pega = !D[k];
      return '<li><span class="saque-ico">' + itemIcon(k) + '</span><span class="saque-nome">' + esc(G.items[k].name) + '</span>' +
        '<button type="button" data-cfg="' + esc(k) + '" aria-pressed="' + pega + '">' + (pega ? 'Pegar' : 'Deixar') + '</button></li>';
    }).join('');
  }
  // a conversa fecha quando o jogador se afasta
  function nearOpen() {
    var q = world.personById[npcOpen];
    if (!q) { return sim.nearNpc(st, npcOpen); }
    var pos = personPos(npcOpen);
    return !!pos && calc.dist(st.player.x, st.player.z, pos.x, pos.z) <= G.settings.interactRange + 1;
  }
  function angDiff(a, b) { var d = a - b; while (d > Math.PI) { d -= Math.PI * 2; } while (d < -Math.PI) { d += Math.PI * 2; } return d; }

  function manualMove(dt) {
    if (openWin && openWin !== 'w-report') { return false; }
    if (camp.trava()) { return false; } // a história está mostrando algo (acordar, o puxão do fazendeiro)
    // pad.sf e pad.ss: o analógico da tela; pad.gf e pad.gs: o do controle. Todos de -1 a 1
    var f = (tecla('frente') || pad.fwd ? 1 : 0) - (tecla('tras') || pad.back ? 1 : 0) + (pad.sf || 0) + (pad.gf || 0);
    var s = (tecla('direita') || pad.right ? 1 : 0) - (tecla('esquerda') || pad.left ? 1 : 0) + (pad.ss || 0) + (pad.gs || 0);
    var turn = (tecla('girarEsq') ? 1 : 0) - (tecla('girarDir') ? 1 : 0);
    if (!f && !s && !turn) { return false; }
    if (sim.takeControl(st)) { toast('Macro pausada: você assumiu o controle.'); }
    view.yaw += turn * G.player.turnSpeed * dt;
    if (!f && !s) { return false; }
    var y = view.yaw, fx = Math.sin(y), fz = Math.cos(y), rx = -Math.cos(y), rz = Math.sin(y);
    var vx = fx * f + rx * s, vz = fz * f + rz * s, l = Math.hypot(vx, vz), spd = G.player.walkSpeed * calc.stats(world, st.player).move * dt * Math.min(1, l); // teclas dão l >= 1; o analógico, a intensidade
    return sim.walk(st, vx / l * spd, vz / l * spd);
  }

  // ---------- eventos da simulação ----------
  function handleEvents() {
    var ev = sim.events; sim.events = [];
    var newLog = false;
    ev.forEach(function (e) {
      camp.evento(e);
      if (e.type === 'log') { newLog = true; }
      else if (e.type === 'saque' && openWin === 'w-saque') { renderSaque(); } // a macro ou o tempo mexeram no monte aberto
      else if (e.type === 'hit' && e.who === 'mob') {
        view.hit(e.id); view.shake = 0.05;
        var m = sim.mobById(st, e.id); if (m) { floatAt(m.x, 0.7, m.z, e.errou ? 'errou' : '-' + e.n + (e.crit ? '!' : ''), e.errou ? 'errou' : e.raspao ? 'raspao' : e.crit ? 'crit' : ''); }
      } else if (e.type === 'hit' && e.who === 'player') {
        var h = $('hurt'); h.classList.add('on'); setTimeout(function () { h.classList.remove('on'); }, 60);
        floatScreen(0.5, 0.62, '-' + e.n + (e.crit ? '!' : ''), 'me'); view.shake = 0.12;
      } else if (e.type === 'gain') {
        floatScreen(0.5, 0.44, '+' + e.n + ' ' + G.items[e.item].name, 'gain');
      } else if (e.type === 'alert') { toast(e.text, 4); if (document.hidden) { document.title = '(!) ' + baseTitle; } }
      else if (e.type === 'quebrou') { if (NZ.som) { NZ.som.quebra((G.items[e.item] || {}).class || 'roupa'); } }
      else if (e.type === 'level') { toast('Nível ' + st.player.lv + '!'); }
      else if (e.type === 'esquiva') { floatScreen(0.5, 0.6, 'esquivou', 'errou'); }
      else if (e.type === 'magia') {
        var cura = e.cura === undefined ? e.alvo === null : e.cura, txt = e.falhou ? 'falhou' : (cura ? '+' : '-') + e.n + (e.fraca ? ' (fraca)' : '');
        if (cura && e.alvo === null) { floatScreen(0.5, 0.6, txt, e.falhou ? 'errou' : 'cura'); animaCura(e.falhou, e.fraca, null); }
        else if (cura) { floatAt(e.x, 0.9, e.z, txt, e.falhou ? 'errou' : 'cura'); animaCura(e.falhou, e.fraca, { x: e.x, z: e.z }); }
        else {
          (function (e, txt) { // bola de fogo: voa até o bicho; o número e o tranco saem na chegada
            animaBola({ x: e.x, z: e.z }, e.falhou, e.fraca, function () {
              if (!e.falhou) { view.hit(e.alvo); } floatAt(e.x, 0.9, e.z, txt, e.falhou ? 'errou' : 'fogo');
            });
          })(e, txt);
        }
      }
      else if (e.type === 'milagre') {
        if (e.ok && e.alvo && G.milagres.lista[e.id].tipo === 'apagar') { view.hit(e.alvo); }
        animaMilagre(G.milagres.lista[e.id].tipo, e.ok, e.alvo ? { x: e.x, z: e.z } : null);
        var bencao = G.milagres.lista[e.id].tipo === 'bencao';
        if (e.alvo) { floatAt(e.x, 0.9, e.z, e.ok ? (bencao ? 'bênção!' : 'apagado') : 'nada', e.ok ? (bencao ? 'cura' : 'crit') : 'errou'); } else { floatScreen(0.5, 0.6, e.ok ? 'bênção!' : 'nada', e.ok ? 'cura' : 'errou'); }
      }
      else if (e.type === 'proficiencia') { toast('Proficiência em ' + G.magias.lista[e.id].name.toLowerCase() + ': nível ' + e.lv + '!', 3); }
      else if (e.type === 'maestria') { toast('Maestria de ' + G.weaponClasses[e.cls].name.toLowerCase() + ': nível ' + e.lv + '!', 3); }
      else if (e.type === 'quest') { toast('Missão concluída: ' + (G.quests[e.id] || G.daily.quests[e.id]).title + '.', 3); }
    });
    if (newLog) { renderLog(); }
  }
  // ---------- animações dos milagres ----------
  // Ficam presas a um ponto do mundo (refeitas a cada quadro por view.project, então acompanham a câmera) e o tamanho segue a
  // distância: 'u' é quantos pixels mede 1 m de altura ali. Bênção: coluna de luz dourada, anel no chão e faíscas subindo; em você,
  // um brilho dourado na tela com faíscas. Apagar: clarão branco, anel escuro que se fecha e faíscas sugadas para o centro.
  // Falha: um anel cinza que some.
  var animas = [], ANIMA_SEG = { bencao: 1.7, apagar: 1.3, nada: 0.9 };
  function animaMilagre(tipo, ok, onde) {
    var nome = ok ? tipo : 'nada', el = document.createElement('div'), i, h = '';
    el.className = 'anima anima-' + nome + (onde ? '' : ' anima-tela');
    if (nome === 'bencao') { h = '<i class="coluna"></i><i class="anel"></i>'; for (i = 0; i < 12; i++) { h += '<b style="--a:' + (i * 30 + (i % 3) * 7) + 'deg;--d:' + (i * 0.07).toFixed(2) + 's;--r:' + (0.35 + (i % 4) * 0.12).toFixed(2) + '"></b>'; } }
    else if (nome === 'apagar') { h = '<i class="clarao"></i><i class="anel"></i><i class="cruz"></i>'; for (i = 0; i < 14; i++) { h += '<b style="--a:' + (i * 360 / 14).toFixed(1) + 'deg;--d:' + (i % 4 * 0.04).toFixed(2) + 's;--r:' + (0.9 + (i % 3) * 0.25).toFixed(2) + '"></b>'; } }
    else { h = '<i class="anel"></i>'; }
    el.innerHTML = h; $('fx').appendChild(el);
    var a = { el: el, onde: onde, fim: performance.now() + ANIMA_SEG[nome] * 1000 };
    animas.push(a); posAnima(a);
    if (!onde && nome === 'bencao') { el.style.setProperty('--u', Math.round(window.innerHeight * 0.4) + 'px'); }
  }
  // a.onde = { x, z, y? (acima do chão) }; a.voo = { de: [x, y, z] no mundo, ini, dur }: vai de 'de' até onde, e chama a.chega ao chegar
  function posAnima(a) {
    if (!a.onde) { return; }
    var chao = view.chao ? view.chao(a.onde.x, a.onde.z) : 0, x = a.onde.x, y = chao + (a.onde.y || 0), z = a.onde.z;
    if (a.voo) {
      var t = Math.min(1, (performance.now() - a.voo.ini) / a.voo.dur), q = a.voo.de;
      x = q[0] + (x - q[0]) * t; y = q[1] + (y - q[1]) * t + Math.sin(t * Math.PI) * 0.4; z = q[2] + (z - q[2]) * t;
      if (t >= 1 && a.chega) { var f = a.chega; a.chega = null; f(); }
    }
    var p0 = view.project(x, y, z), p1 = view.project(x, y + 1, z);
    if (!p0 || !p1) { a.el.style.display = 'none'; return; }
    var u = Math.max(8, Math.min(400, Math.abs(p0.y - p1.y) * window.innerHeight)) * (a.escala || 1);
    a.el.style.display = ''; a.el.style.left = (p0.x * 100) + '%'; a.el.style.top = (p0.y * 100) + '%'; a.el.style.setProperty('--u', u.toFixed(1) + 'px');
  }
  // Bola de fogo: sai da mão (um pouco abaixo e à direita do olho) e voa até o bicho; na chegada, explosão de fogo
  // (menor se saiu fraca). Falhou: a bola se apaga no meio do caminho numa fumaça.
  function animaBola(onde, falhou, fraca, chega) {
    var cam = view.cam, eye = cam ? cam.eye : [st.player.x, 1.6, st.player.z], yw = cam ? cam.yaw : st.player.yaw;
    var de = [eye[0] + Math.sin(yw) * 0.7 - Math.cos(yw) * 0.25, eye[1] - 0.35, eye[2] + Math.cos(yw) * 0.7 + Math.sin(yw) * 0.25];
    var dist = Math.hypot(onde.x - de[0], onde.z - de[2]), fim = falhou ? { x: de[0] + (onde.x - de[0]) * 0.45, z: de[2] + (onde.z - de[2]) * 0.45, y: 1 } : { x: onde.x, z: onde.z, y: 0.6 };
    var el = document.createElement('div'); el.className = 'anima anima-bola'; el.innerHTML = '<i class="rastro"></i><i class="bola"></i>'; $('fx').appendChild(el);
    var dur = Math.max(180, Math.min(600, (falhou ? dist * 0.45 : dist) * 45));
    var a = { el: el, onde: fim, voo: { de: de, ini: performance.now(), dur: dur }, fim: performance.now() + dur + 40 };
    a.chega = function () {
      a.fim = 0; // a bola some
      animaEm(falhou ? 'fumaca' : 'fogo', { x: fim.x, z: fim.z, y: fim.y }, fraca ? 0.6 : 1);
      if (chega) { chega(); }
    };
    animas.push(a); posAnima(a);
  }
  // Revitalizar: anel verde e faíscas verdes subindo em espiral; em você, um brilho verde nas bordas da tela. Falhou: anel cinza
  function animaCura(falhou, fraca, onde) {
    if (falhou) { animaEm('nada', onde, 1); return; }
    animaEm('revit', onde, fraca ? 0.7 : 1);
  }
  // uma animação parada num ponto (ou na tela, sem ponto), feita do molde de cada nome
  var ANIMA_MOLDE = {
    fogo: { seg: 0.75, n: 12, h: '<i class="clarao"></i><i class="fumaca"></i>', b: function (i) { return '--a:' + (i * 30 + (i % 2) * 11) + 'deg;--d:' + (i % 3 * 0.03).toFixed(2) + 's;--r:' + (0.6 + (i % 4) * 0.2).toFixed(2); } },
    fumaca: { seg: 0.8, n: 0, h: '<i class="fumaca"></i>' },
    revit: { seg: 1.3, n: 10, h: '<i class="anel"></i>', b: function (i) { return '--a:' + (i * 36) + 'deg;--d:' + (i * 0.06).toFixed(2) + 's;--r:' + (0.3 + (i % 3) * 0.12).toFixed(2); } },
    nada: { seg: 0.9, n: 0, h: '<i class="anel"></i>' }
  };
  function animaEm(nome, onde, escala) {
    var M = ANIMA_MOLDE[nome], el = document.createElement('div'), h = M.h, i;
    for (i = 0; i < M.n; i++) { h += '<b style="' + M.b(i) + '"></b>'; }
    el.className = 'anima anima-' + nome + (onde ? '' : ' anima-tela'); el.innerHTML = h; $('fx').appendChild(el);
    if (!onde) { el.style.setProperty('--u', Math.round(window.innerHeight * 0.3) + 'px'); }
    var a = { el: el, onde: onde, escala: escala, fim: performance.now() + M.seg * 1000 };
    animas.push(a); posAnima(a);
  }
  function animaQuadro() {
    if (!animas.length) { return; }
    var t = performance.now();
    animas = animas.filter(function (a) { if (t >= a.fim) { a.el.remove(); return false; } posAnima(a); return true; });
  }
  function floatAt(x, y, z, text, cls) { var s = view.project(x, y, z); if (s) { floatScreen(s.x, s.y, text, cls); } }
  function floatScreen(nx, ny, text, cls) {
    var el = document.createElement('span'); el.textContent = text; el.className = cls || '';
    el.style.left = (nx * 100) + '%'; el.style.top = (ny * 100) + '%';
    $('fx').appendChild(el); setTimeout(function () { el.remove(); }, 950);
  }
  function toast(text, sec) {
    var t = $('toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, (sec || 2.4) * 1000);
  }
  function renderLog() {
    var l = st.log.slice(-6);
    $('log').innerHTML = l.map(function (x, i) { return '<li' + (i < l.length - 3 ? ' class="old"' : '') + '>' + esc(x.text) + '</li>'; }).join('');
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- HUD ----------
  var hudT = 0;
  function hud() {
    var p = st.player, mh = calc.maxHp(world, p);
    var sm = semMacro();
    if (sm !== document.body.classList.contains('sem-macro')) {
      // o capítulo acabou de terminar (ou o save abriu no mundo aberto): a dica do mapa, da macro e da caminhada aparece de novo
      if (document.body.classList.contains('sem-macro')) { hintSeen = false; lineTxt = null; }
      document.body.classList.toggle('sem-macro', sm);
    }
    $('hp-bar').style.width = Math.max(0, p.hp / mh * 100) + '%';
    $('hp-t').textContent = Math.ceil(Math.max(0, p.hp)) + ' / ' + mh + (p.poison ? ' · envenenado' : '');
    var need = p.lv * G.player.xpPerLevel;
    $('xp-bar').style.width = (p.xp / need * 100) + '%';

    var a = p.action, pr = $('prog');
    if (a && a.type === 'gather') { pr.hidden = false; pr.firstChild.style.width = Math.min(100, a.prog / G.nodes[world.nodeById[a.id].kind].gatherSec * 100) + '%'; }
    else if (a && a.type === 'rest') { pr.hidden = false; pr.firstChild.style.width = (p.hp / mh * 100) + '%'; }
    else { pr.hidden = true; }

    // ícone de ação: o anel enche até o próximo ataque; cheio e brilhando = o ataque sai assim que houver alvo ao alcance
    var gp = $('golpe'), alvo = a && a.type === 'attack', max = p.atkMax || calc.stats(world, p).interval;
    gp.hidden = !(alvo || p.luta || p.atkCd > 0);
    if (!gp.hidden) { var f = Math.max(0, Math.min(1, 1 - (p.atkCd - acc) / max)); if (p.atkCd <= 0) { f = 1; } gp.style.setProperty('--f', f.toFixed(3)); gp.classList.toggle('pronto', f >= 1); }
    magiaHud(p);

    var now = performance.now(); if (now - hudT < 150) { return; } hudT = now;
    $('pname').textContent = p.name || '';
    $('lv').textContent = 'Nível ' + p.lv + ' · ' + p.rep + ' rp';
    $('pots').textContent = 'Poções ' + (p.inv.pocao || 0);
    $('coins').textContent = 'Moedas ' + (p.inv.moeda || 0);
    $('bag').textContent = 'Bolsa ' + calc.bagCount(world, p) + '/' + calc.bagCap(world, p);
    if (openWin === 'w-char') { renderChar(); }
    dailyTick();
    if (openWin === 'w-npc') { sellTick(); }
    if (openWin === 'w-saque') { saqueTick(); }

    var line = $('macro-line'), on = p.mode === 'macro' && p.macro.on;
    var busy = on || !!p.goto; // now: o mesmo do começo da função
    // campanha antes do mundo aberto: sem dica de mapa; ela aparece uma vez, com a macro e a caminhada juntas, no fim do capítulo
    var hint = semMacro() ? '' : isTouch ? 'Toque no mapa pequeno, no canto, para andar ou usar a macro' : p.mapNav === 'macro' ? 'Mapa (M): clique para a macro trabalhar · Caminhada: para só andar' : 'Mapa (M): clique para andar · Macro (G): escolha a área de trabalho';
    var txt = on ? 'Macro: ' + macroText(p) : p.goto ? 'Andando até o ponto marcado no mapa' : (p.macro.stop || hint);
    // o que está acontecendo fica na tela; dica e aviso de parada somem depois de LINE_MS, e a dica só aparece uma vez
    if (txt !== lineTxt) { lineTxt = txt; line.textContent = txt; lineEnd = !txt || (txt === hint && hintSeen) ? 0 : now + LINE_MS; } // sem texto: a linha fica escondida
    if (!p.name && txt) { lineEnd = now + LINE_MS; } // a contagem só começa depois de criar o personagem
    if (txt && txt === hint && now >= lineEnd) { hintSeen = true; }
    line.classList.toggle('on', busy);
    line.classList.toggle('fade', !busy && now >= lineEnd);
    renderQuests();
    drawMap($('mini'), 150, false);
    if (openWin === 'w-map') { drawMap($('bigmap'), 560, true); mapUi(); }
  }
  // ---------- magias e milagres (js/sim.js, lanca e milagre); aparecem ao comprar o nó na Linhagem ----------
  // barra rápida: st.magias.barra = quais magias e milagres aparecem e em que ordem (as teclas 1 a 9 seguem a ordem). Os positivos
  // (cura e bênção) têm dois acessos: um clique faz o padrão (st.magias.clique[id]: 'alvo' = modo alvo, 'si' = em si) e dois cliques
  // seguidos fazem o outro. Botão direito (ou segurar, no toque) no botão abre a configuração. No modo alvo, o clique na tela escolhe
  // o bicho e o clique no quadro de vida (canto) escolhe você; Esc ou o botão direito sem arrastar cancelam.
  var MAGIA_ICO = { bola_de_fogo: '🔥', revitalizar: '✚', apagar: '✕', bencao: '☼' }, magiaOn = null, magiaSig = '', magiaAlvo = null, cliqueT = null, cliqueId = null, DUPLO_MS = 300, cfgMagia = null;
  function sabeAlgo(p, id) { return ehMilagre(id) ? calc.sabeMilagre(world, p, id) : calc.sabeMagia(world, p, id); } // nó da linhagem comprado
  function ehMilagre(id) { return !!(G.milagres && G.milagres.lista[id]); }
  function defMagia(id) { return G.magias.lista[id] || (G.milagres && G.milagres.lista[id]); }
  function ehCura(id) { var t = defMagia(id).tipo; return t === 'cura' || t === 'bencao'; } // positivas: dois acessos
  function cliquePadrao(id) { return st.magias.clique[id] === 'si' ? 'si' : 'alvo'; }
  function magiaHud(p) {
    // na barra, só o que já foi aprendido (e está na barra rápida); sem nada aprendido, a barra e a mana somem
    var on = calc.temMagia(world, p), L = G.magias.lista, MI = (G.milagres || {}).lista || {};
    var ids = on ? st.magias.barra.filter(function (k) { return sabeAlgo(p, k); }) : [], temMana = Object.keys(L).some(function (k) { return calc.sabeMagia(world, p, k); });
    var sig = ids.join() + '|' + JSON.stringify(on ? st.magias.clique : 0);
    if (on !== magiaOn || sig !== magiaSig) {
      magiaOn = on; magiaSig = sig; $('magias').hidden = !on;
      if (!on) { saiAlvo(); fechaCfgMagia(); }
      $('magias').innerHTML = on ? ids.map(function (id, i) {
        var d = defMagia(id), mil = ehMilagre(id);
        var dica = ehCura(id) ? (cliquePadrao(id) === 'alvo' ? ' Um clique: escolher em quem; dois cliques: em você.' : ' Um clique: em você; dois cliques: escolher em quem.') : '';
        return '<button type="button"' + (mil ? ' class="milagre"' : '') + ' data-magia="' + id + '" title="' + esc(d.name + ' (' + (i + 1) + '): ' + d.desc + (mil ? ' Chance pela Fé.' : '') + dica + ' Botão direito: configurar.') + '"><b>' + MAGIA_ICO[id] + '</b>' + (i + 1) + ' · ' + esc(d.name.split(' ')[0]) + '<i></i></button>';
      }).join('') + (ids.length ? '' : '<button type="button" data-magia-cfg title="A barra rápida está vazia: escolha as magias">+ Magias</button>') : '';
      marcaBarra();
    }
    $('mana').hidden = !temMana;
    if (!on) { return; }
    var mm = calc.manaMax(world, p), mana = typeof p.mana === 'number' ? p.mana : mm;
    $('mana-bar').style.width = Math.max(0, mana / mm * 100) + '%'; $('mana-t').textContent = Math.floor(mana) + ' / ' + mm + ' de mana';
    Array.prototype.forEach.call($('magias').children, function (b) {
      var id = b.dataset.magia; if (!id) { return; }
      if (MI[id]) { var mc = p.milCd[id] || 0; b.querySelector('i').style.height = mc / MI[id].espera * 100 + '%'; b.classList.toggle('sem', mc > 0); return; }
      b.classList.toggle('sem', mana < L[id].mana); // magia: só a mana
    });
  }
  function usaMagia(i) { if (st) { aperta(st.magias.barra.filter(function (k) { return sabeAlgo(st.player, k); })[i]); } } // a tecla segue os botões visíveis
  // um aperto no botão (ou na tecla): nas de cura espera DUPLO_MS para ver se vem o segundo
  function aperta(id) {
    if (!id || !st || !defMagia(id)) { return; }
    if (!ehCura(id)) { saiAlvo(); lancaMagia(id); return; }
    if (cliqueT && cliqueId === id) { clearTimeout(cliqueT); cliqueT = null; cliqueId = null; acaoMagia(id, cliquePadrao(id) === 'si' ? 'alvo' : 'si'); return; }
    clearTimeout(cliqueT); cliqueId = id;
    cliqueT = setTimeout(function () { cliqueT = null; cliqueId = null; acaoMagia(id, cliquePadrao(id)); }, DUPLO_MS);
  }
  function acaoMagia(id, modo) {
    if (modo === 'si') { saiAlvo(); lancaMagia(id, 'si'); return; }
    if (magiaAlvo === id) { saiAlvo(); return; } // o mesmo botão de novo desarma
    magiaAlvo = id; document.body.classList.add('alvo-magia'); marcaBarra();
    toast(defMagia(id).name + ': clique em quem ' + (ehMilagre(id) ? 'abençoar' : 'curar') + ', ou no seu quadro de vida para você. Esc cancela.', 3.5);
  }
  function lancaMagia(id, quem) { var r = ehMilagre(id) ? sim.milagre(st, id, quem) : sim.lanca(st, id, quem); if (r) { toast(r, 1.8); } return !r; }
  function saiAlvo() { if (!magiaAlvo) { return; } magiaAlvo = null; document.body.classList.remove('alvo-magia'); marcaBarra(); }
  function marcaBarra() { Array.prototype.forEach.call($('magias').children, function (b) { b.classList.toggle('armada', !!magiaAlvo && b.dataset.magia === magiaAlvo); }); }
  // no modo alvo: o que foi clicado na tela recebe a magia
  function alvoClicado(ref) {
    if (!ref) { toast('Clique numa criatura, ou no seu quadro de vida para você.', 1.8); return; }
    if (ref.type !== 'mob') { toast(refName(ref) + ' não precisa disso.', 1.8); return; }
    if (lancaMagia(magiaAlvo, ref.id)) { saiAlvo(); }
  }
  // configuração de um botão da barra (botão direito ou segurar)
  function abreCfgMagia(id, perto) {
    cfgMagia = id || null; var L = {}, el = $('magia-cfg'), h = '', k;
    for (k in G.magias.lista) { L[k] = G.magias.lista[k]; } for (k in (G.milagres || {}).lista || {}) { L[k] = G.milagres.lista[k]; }
    if (id && ehCura(id)) {
      var pd = cliquePadrao(id);
      h += '<p class="mc-t">' + esc(L[id].name) + ': um clique</p>' +
        '<button type="button" role="menuitemradio" data-mc-clique="alvo" aria-checked="' + (pd === 'alvo') + '">Modo alvo (escolher em quem)</button>' +
        '<button type="button" role="menuitemradio" data-mc-clique="si" aria-checked="' + (pd === 'si') + '">Em si</button>' +
        '<p class="mc-s">Dois cliques seguidos: ' + (pd === 'alvo' ? 'em si' : 'modo alvo') + '.</p>';
    } else if (id) { h += '<p class="mc-t">' + esc(L[id].name) + '</p><p class="mc-s">Vai no alvo à frente (ou no que você está atacando).</p>'; }
    h += '<p class="mc-t">Na barra rápida</p>' + Object.keys(L).map(function (k) {
      var sabe = sabeAlgo(st.player, k);
      return '<button type="button" role="menuitemcheckbox" data-mc-barra="' + k + '" aria-checked="' + (st.magias.barra.indexOf(k) >= 0) + '"' + (sabe ? '' : ' disabled title="Ainda não aprendido: compre na Linhagem"') + '>' + MAGIA_ICO[k] + ' ' + esc(L[k].name) + (sabe ? '' : ' 🔒') + '</button>';
    }).join('') + '<button type="button" data-mc-fecha>Fechar</button>';
    el.innerHTML = h; el.hidden = false;
    var r = (perto || $('magias')).getBoundingClientRect();
    el.style.left = Math.max(6, Math.min(window.innerWidth - el.offsetWidth - 6, r.left + r.width / 2 - el.offsetWidth / 2)) + 'px';
    el.style.top = Math.max(6, r.top - el.offsetHeight - 12) + 'px';
  }
  function fechaCfgMagia() { cfgMagia = null; if ($('magia-cfg')) { $('magia-cfg').hidden = true; } }
  // tira ou põe na barra (no fim); usada também pelo Destino
  function trocaBarra(id) {
    var b = st.magias.barra, i = b.indexOf(id);
    if (i >= 0) { b.splice(i, 1); if (magiaAlvo === id) { saiAlvo(); } } else { b.push(id); }
  }
  // milagre: a chance de apagar cada criatura que luta (as que têm vida e alcance de golpe ou fogem), da mais fácil à mais difícil
  function chancesMilagre(p) {
    return Object.keys(G.monsters).filter(function (k) { return G.monsters[k] && G.monsters[k].hp; }).map(function (k) { return { k: k, c: calc.chanceMilagre(world, p, k) }; })
      .sort(function (a, b) { return b.c - a.c; }).map(function (o) { return '<li>' + esc('Apagar ' + G.monsters[o.k].name.toLowerCase() + ' (nível ' + calc.nivelBicho(G.monsters[o.k]) + '): ' + pct(o.c)) + '</li>'; }).join('');
  }
  function macroText(p) {
    var a = p.action, ph = p.macro.phase;
    if (ph === 'retreat') { return 'vida baixa, voltando à praça'; }
    if (ph === 'full') { return 'bolsa cheia, voltando à praça'; }
    if (ph === 'foge') { return 'bicho bravo, fugindo para a praça'; }
    if (ph === 'rest') { return 'descansando na praça'; }
    if (!a) { return 'pensando'; }
    if (a.type === 'gather') { var n = world.nodeById[a.id]; return n.kind === 'arvore' ? 'cortando árvore' : n.kind === 'veio' ? 'minerando veio' : 'colhendo ' + G.nodes[n.kind].name.toLowerCase(); }
    if (a.type === 'attack') { var mb = sim.mobById(st, a.id); return 'caçando ' + (mb ? G.monsters[mb.kind].name.toLowerCase() : 'bicho'); }
    if (a.type === 'travel') { return a.label; }
    return 'esperando algo aparecer na área';
  }

  // ---------- mapa ----------
  // mapArmed: o próximo clique, avulso ('macro', 'caminhada' ou false); mapMenu: o submenu aberto (idem)
  var mapHover = null, mapArmed = false, mapMenu = false, mapTipT = 0;
  // zoom do mapa grande: mapZ é a ampliação; (mapCx, mapCz), o ponto do mundo no centro da janela.
  // mapDragged: o gesto atual passou de MAP_DRAG_MIN pixels e virou arrasto, então não é clique
  var mapZ = 1, mapV = 0, mapZMax = 3, mapCx = 0, mapCz = 0, mapDrag = null, mapDragged = false, MAP_DRAG_MIN = 8;
  function mapLimit() { // a janela nunca sai da imagem
    var h = world.B * (1 - 1 / mapZ);
    mapCx = Math.max(-h, Math.min(h, mapCx)); mapCz = Math.max(-h, Math.min(h, mapCz));
  }
  // v vai de 0 a 100 em escala geométrica: cada passo amplia na mesma proporção, seja qual for o tamanho da vila.
  // foco: o ponto do mundo que fica parado na janela (a rodinha usa o ponto embaixo do mouse); sem ele, o jogador, se à vista
  function mapZoomTo(v, foco) {
    v = Math.max(0, Math.min(100, v)); mapV = v; // o valor exato (a barra só guarda inteiros, e o touchpad anda aos poucos)
    var z = Math.pow(mapZMax, v / 100), p = st.player, h = world.B / mapZ;
    var a = foco || (Math.abs(p.x - mapCx) <= h && Math.abs(p.z - mapCz) <= h ? p : null);
    if (a) { mapCx = a.x - (a.x - mapCx) * mapZ / z; mapCz = a.z - (a.z - mapCz) * mapZ / z; }
    mapZ = z; mapLimit();
    var r = $('map-zoom'); r.value = v; r.style.setProperty('--p', v + '%');
    r.setAttribute('aria-valuetext', z.toFixed(1) + ' vezes');
    $('map-zval').textContent = z.toFixed(1) + '×';
    $('map-zout').disabled = v <= 0; $('map-zin').disabled = v >= 100;
    drawMap($('bigmap'), 560, true);
  }
  function macroOn() { return st.player.mode === 'macro' && st.player.macro.on; }
  // o que o próximo clique no mapa vai fazer: o armado vale mais que o padrão
  function mapNext() { return semMacro() ? 'caminhada' : mapArmed || st.player.mapNav; }
  // estado dos controles da janela do mapa (botões Macro e Caminhada embaixo e os menus que eles abrem)
  function mapUi() {
    var a = st.player.macro.area, on = macroOn(), nav = semMacro() ? 'caminhada' : st.player.mapNav, mb = $('map-macro'), wb = $('map-walk');
    var mOpen = mapMenu === 'macro', wOpen = mapMenu === 'caminhada', box = mOpen ? $('map-menu') : wOpen ? $('map-walk-menu') : null;
    var mapText = mapArmed === 'macro'
      ? 'Macro armada: clique onde o personagem deve trabalhar sozinho (o círculo dourado mostra a área).'
      : mapArmed === 'caminhada' ? (on ? 'Caminhada armada: clique num ponto para pausar a macro e andar até lá.' : 'Caminhada armada: clique no ponto até onde o personagem deve andar.')
      : nav === 'macro' ? (on ? 'A macro está trabalhando e é o padrão. Um clique no mapa muda a área de trabalho para o ponto.' : 'Macro é o padrão: clique onde o personagem deve trabalhar sozinho.')
      : on ? 'A macro está trabalhando na área marcada. Um clique no mapa pausa e leva o personagem até o ponto.'
      : 'Clique num ponto para o personagem andar até lá.';
    $('map-hint').textContent = ctrl && ctrl.active() ? mapText.replace(/Um clique/g, 'O botão A').replace(/clique/g, 'aperte A').replace(/Clique/g, 'Aperte A')
      : isTouch ? mapText.replace(/clique/g, 'toque').replace(/Clique/g, 'Toque') : mapText; // no celular não existe clique
    mb.setAttribute('aria-pressed', mapArmed === 'macro' ? 'true' : 'false');
    mb.setAttribute('aria-expanded', mOpen ? 'true' : 'false');
    mb.textContent = mapArmed === 'macro' ? 'Macro armada · cancelar' : (on ? 'Macro (trabalhando) ' : 'Macro ') + (mOpen ? '▾' : '▴');
    mb.classList.toggle('padrao', nav === 'macro');
    mb.title = nav === 'macro' ? 'Macro (G) · padrão do mapa' : 'Macro (G)';
    wb.setAttribute('aria-pressed', mapArmed === 'caminhada' ? 'true' : 'false');
    wb.setAttribute('aria-expanded', wOpen ? 'true' : 'false');
    wb.textContent = mapArmed === 'caminhada' ? 'Caminhada armada · cancelar' : 'Caminhada ' + (wOpen ? '▾' : '▴');
    wb.classList.toggle('padrao', nav === 'caminhada');
    wb.title = nav === 'caminhada' ? 'Caminhada · padrão do mapa' : 'Caminhada';
    $('map-menu').hidden = !mOpen;
    $('map-walk-menu').hidden = !wOpen;
    $('mm-prev').hidden = !a;
    $('mm-pause').hidden = !on;
    $('mm-def').setAttribute('aria-checked', nav === 'macro' ? 'true' : 'false');
    $('mw-def').setAttribute('aria-checked', nav === 'caminhada' ? 'true' : 'false');
    $('bigmap').classList.toggle('armed', !!mapArmed);
    if (wOpen) { placeWalkMenu(); }
    if (!box) { mapTipOff(); }
    $('map-tip').style.bottom = (box ? box.offsetHeight + 16 : 8) + 'px';
  }
  // o menu da Caminhada abre sobre o seu botão (que muda de lugar com o texto do Macro), sem sair do mapa
  function placeWalkMenu() {
    var m = $('map-walk-menu'), mapbox = m.parentNode, r = mapbox.getBoundingClientRect();
    var bx = $('map-walk').getBoundingClientRect().left - r.left, left = Math.max(6, Math.min(bx, r.width - m.offsetWidth - 6));
    m.style.left = left + 'px'; m.style.setProperty('--seta', (bx - left + 20) + 'px');
  }
  // texto da opção Padrão: com sec fica esse tempo sozinho, porque no toque não existe hover
  function mapTip(b, sec) {
    var t = $('map-tip'); clearTimeout(mapTipT); mapTipT = 0;
    t.textContent = b.dataset.tip; t.hidden = false;
    if (sec) { mapTipT = setTimeout(function () { mapTipT = 0; t.hidden = true; }, sec * 1000); }
  }
  function mapTipOff() { if (!mapTipT) { $('map-tip').hidden = true; } }
  function setMapNav(nav, b, trigger) {
    st.player.mapNav = nav; mapArmed = false; mapMenu = false; save(); mapUi();
    trigger.focus(); // a opção some com o menu: o foco do teclado volta ao botão
    mapTip(b, 4);
  }
  // o mapa grande abre no meio da barra de zoom, centrado em quem joga; 0% mostra o mapa inteiro
  var MAP_OPEN = 50, MINI_ZOOM = 80;
  function openMap() {
    mapArmed = false; mapMenu = false; mapHover = null; mapDrag = null; mapDragged = false; mapCx = st.player.x; mapCz = st.player.z; mapZ = 1;
    clearTimeout(mapTipT); mapTipT = 0; $('map-tip').hidden = true; show('w-map'); mapUi(); mapZoomTo(MAP_OPEN);
  }
  function pauseMacro() {
    if (!macroOn()) { return false; }
    sim.takeControl(st); st.player.macro.stop = isTouch ? 'Macro pausada · marque a área no mapa' : ctrl.active() ? 'Macro pausada · RB para marcar a área' : 'Macro pausada · G para marcar a área';
    return true;
  }

  // papel envelhecido: textura gerada uma vez por tamanho (manchas, fibras e bordas queimadas)
  var parchCache = {};
  // a cor das regiões no mundo inteiro, uma vez só: TINTA_PX pixels por metro, borda esfumada de TINTA_BORDA metros
  var tintaCache = null, TINTA_PX = 3, TINTA_BORDA = 4;
  function tintaRegioes() {
    if (tintaCache) { return tintaCache; }
    var B = world.B, T = B * 2 * TINTA_PX, cv = document.createElement('canvas'); cv.width = cv.height = T;
    var c = cv.getContext('2d');
    c.filter = 'blur(' + TINTA_BORDA * TINTA_PX + 'px)';
    (V.regions || []).forEach(function (r) {
      if (r.kind === 'vila' || !r.poly || !REGIAO[r.kind]) { return; }
      c.fillStyle = REGIAO[r.kind]; c.beginPath();
      r.poly.forEach(function (q, i) { var x = (q[0] + B) * TINTA_PX, z = (q[1] + B) * TINTA_PX; if (i) { c.lineTo(x, z); } else { c.moveTo(x, z); } });
      c.closePath(); c.fill();
    });
    return (tintaCache = cv);
  }
  function parchment(S) {
    if (parchCache[S]) { return parchCache[S]; }
    var cv = document.createElement('canvas'); cv.width = cv.height = S;
    var c = cv.getContext('2d'), seed = 7;
    function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    c.fillStyle = '#e9d6a6'; c.fillRect(0, 0, S, S);
    var i, n = Math.round(S * S / 900);
    for (i = 0; i < n; i++) { // manchas grandes e suaves
      var x = r() * S, y = r() * S, rad = S * (0.04 + r() * 0.12), g = c.createRadialGradient(x, y, 0, x, y, rad);
      var tone = r() < 0.5 ? '150,105,45' : '255,245,215';
      g.addColorStop(0, 'rgba(' + tone + ',' + (0.05 + r() * 0.07) + ')'); g.addColorStop(1, 'rgba(' + tone + ',0)');
      c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (i = 0; i < S * S / 60; i++) { // grão do papel
      c.fillStyle = r() < 0.5 ? 'rgba(110,70,25,' + (r() * 0.09) + ')' : 'rgba(255,250,230,' + (r() * 0.12) + ')';
      c.fillRect(r() * S, r() * S, 1, 1);
    }
    var v = c.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.74); // bordas queimadas
    v.addColorStop(0, 'rgba(120,70,20,0)'); v.addColorStop(0.75, 'rgba(120,70,20,.28)'); v.addColorStop(1, 'rgba(70,35,10,.75)');
    c.fillStyle = v; c.fillRect(0, 0, S, S);
    parchCache[S] = cv; return cv;
  }
  var INK = '#3b2414', INK2 = 'rgba(59,36,20,.55)', WAX = '#8e1c14', GOLD = '#a8730f';
  function compass(c, x, y, R) {
    c.save(); c.translate(x, y);
    c.strokeStyle = INK; c.lineWidth = 1;
    c.beginPath(); c.arc(0, 0, R * 0.62, 0, 7); c.stroke();
    c.beginPath(); c.arc(0, 0, R * 0.56, 0, 7); c.stroke();
    for (var i = 0; i < 8; i++) {
      var long = i % 2 === 0, L = long ? R : R * 0.55, w = long ? R * 0.17 : R * 0.12;
      c.save(); c.rotate(i * Math.PI / 4);
      c.beginPath(); c.moveTo(0, -L); c.lineTo(w, 0); c.lineTo(0, 0); c.closePath(); c.fillStyle = i === 0 ? WAX : INK; c.fill();
      c.beginPath(); c.moveTo(0, -L); c.lineTo(-w, 0); c.lineTo(0, 0); c.closePath(); c.fillStyle = '#f1e2bb'; c.fill(); c.stroke();
      c.restore();
    }
    c.fillStyle = INK; c.font = 'bold ' + Math.round(R * 0.42) + 'px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
    c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillText('N', 0, -R - 1);
    c.restore();
  }
  function label(c, t, x, y, size, italic) {
    c.font = (italic ? 'italic ' : '') + size + 'px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(240,226,190,.9)'; c.lineWidth = 3; c.strokeText(t, x, y);
    c.fillStyle = INK; c.fillText(t, x, y);
  }
  // tinta de cada região e o desenho que se repete dentro dela (só no que está à vista)
  var REGIAO = { vila: 'rgba(160,120,60,.10)', floresta: 'rgba(60,96,36,.16)', rochas: 'rgba(110,100,86,.2)', campina: 'rgba(176,196,84,.14)' };
  var COR_BICHO = { coelho: '#6b4424', veado: '#a8763a', lobo: '#3a3a44', escorpiao: '#8a2a1a', serpente: '#4a6a24' };
  function sorteMapa(i) { var t = Math.sin(i * 12.9898) * 43758.5453; return t - Math.floor(t); }
  // big: mapa grande (zoom da barra, arrastável); senão, o pequeno do canto: zoom fixo, sempre centrado em quem joga
  function drawMap(cv, S, big) {
    var c = cv.getContext('2d'), B = world.B, p = st.player, zm = big ? mapZ : Math.pow(mapZMax, MINI_ZOOM / 100);
    var ox = big ? mapCx : p.x, oz = big ? mapCz : p.z, k = S / (B * 2) * zm, hw = S / 2 / k + 4; // hw: meia janela em metros, com folga
    var u = big ? Math.max(1, Math.min(1.4, S / (cv.clientWidth || S))) : 1; // mapa encolhido (celular): letras maiores
    function X(x) { return (x - ox) * k + S / 2; }
    function Z(z) { return (z - oz) * k + S / 2; }
    function vis(x, z, m) { return Math.abs(x - ox) < hw + (m || 0) && Math.abs(z - oz) < hw + (m || 0); }
    function rect(x0, z0, x1, z1) { c.fillRect(X(x0), Z(z0), (x1 - x0) * k, (z1 - z0) * k); }
    c.setLineDash([]); c.lineCap = 'butt'; c.lineJoin = 'miter';
    c.fillStyle = '#e2cc98'; c.fillRect(0, 0, S, S); // fora do mundo (o pequeno, perto da borda): papel liso
    var pw = S / zm, sx = (ox + B) / (B * 2) * S - pw / 2, sz = (oz + B) / (B * 2) * S - pw / 2; // o papel acompanha o zoom
    var cx0 = Math.max(0, sx), cz0 = Math.max(0, sz), cx1 = Math.min(S, sx + pw), cz1 = Math.min(S, sz + pw), q = S / pw;
    if (cx1 > cx0 && cz1 > cz0) { c.drawImage(parchment(S), cx0, cz0, cx1 - cx0, cz1 - cz0, (cx0 - sx) * q, (cz0 - sz) * q, (cx1 - cx0) * q, (cz1 - cz0) * q); }

    // regiões: floresta com copinhas, pedregal com pedrinhas, campina com tufos de capim. A cor de cada uma, com a borda
    // esfumada (o degradê do chão), vem pronta do mundo inteiro (tintaRegioes) e só se amplia o pedaço à vista, como o
    // papel: assim fica igual em qualquer zoom (o desfoque refeito a cada zoom sumia nos zooms grandes). Os desenhos
    // ficam por dentro do polígono
    var tr = tintaRegioes(), f = tr.width / S;
    if (cx1 > cx0 && cz1 > cz0) { c.drawImage(tr, cx0 * f, cz0 * f, (cx1 - cx0) * f, (cz1 - cz0) * f, (cx0 - sx) * q, (cz0 - sz) * q, (cx1 - cx0) * q, (cz1 - cz0) * q); }
    // os desenhos têm lugar fixo no mundo (um sorteio por quadrado de PASSO metros); o zoom só decide quantos aparecem
    // (densidade: ~1 a cada 26 px), então ao ampliar os que já estavam ficam e outros surgem entre eles. Crescem um pouco
    // com o zoom, até o dobro
    var passo = 5, dens = Math.min(1, Math.pow(passo * k / 26, 2)), cresce = Math.min(2, Math.max(1, k / 6));
    function poli(P) { c.beginPath(); P.forEach(function (q, i) { if (i) { c.lineTo(X(q[0]), Z(q[1])); } else { c.moveTo(X(q[0]), Z(q[1])); } }); c.closePath(); }
    (V.regions || []).forEach(function (r) {
      if (r.kind === 'vila' || !r.poly) { return; }
      var xs = r.poly.map(function (q) { return q[0]; }), zs = r.poly.map(function (q) { return q[1]; });
      var bx0 = Math.min.apply(null, xs), bx1 = Math.max.apply(null, xs), bz0 = Math.min.apply(null, zs), bz1 = Math.max.apply(null, zs);
      if (!vis((bx0 + bx1) / 2, (bz0 + bz1) / 2, Math.max(bx1 - bx0, bz1 - bz0) / 2)) { return; }
      c.save(); poli(r.poly); c.clip();
      var gx0 = Math.floor(Math.max(bx0, ox - hw) / passo), gx1 = Math.ceil(Math.min(bx1, ox + hw) / passo);
      var gz0 = Math.floor(Math.max(bz0, oz - hw) / passo), gz1 = Math.ceil(Math.min(bz1, oz + hw) / passo);
      c.lineWidth = 1; c.strokeStyle = r.kind === 'floresta' ? 'rgba(52,74,30,.4)' : r.kind === 'rochas' ? 'rgba(80,70,60,.45)' : 'rgba(96,120,40,.45)';
      c.beginPath();
      for (var i = gx0; i <= gx1; i++) { for (var j = gz0; j <= gz1; j++) {
        var n = i * 7919 + j * 104729;
        if (sorteMapa(n + 0.7) > dens) { continue; } // longe: só uma parte deles, sempre os mesmos
        var wx = (i + sorteMapa(n)) * passo, wz = (j + sorteMapa(n + 0.5)) * passo;
        if (NZ.distPoligono(r.poly, wx, wz) < 4) { continue; } // perto da divisa o desenho rareia, como o chão
        var x = X(wx), z = Z(wz), s = (3 + sorteMapa(n + 0.3) * 2) * cresce;
        if (r.kind === 'floresta') { c.moveTo(x + s, z); c.arc(x, z, s, 0, 6.3); }
        else if (r.kind === 'rochas') { c.moveTo(x - s, z + s * 0.5); c.lineTo(x - s * 0.2, z - s * 0.6); c.lineTo(x + s, z + s * 0.5); c.closePath(); }
        else { c.moveTo(x - s * 0.6, z - s * 0.8); c.lineTo(x, z); c.lineTo(x + s * 0.6, z - s * 0.8); c.moveTo(x, z - s); c.lineTo(x, z); }
      } }
      c.stroke(); c.restore();
    });
    // fora do limite jogável: papel sombreado, com a borda em tinta
    if (V.limite) {
      c.save(); c.beginPath(); c.rect(-10, -10, S + 20, S + 20);
      V.limite.slice().reverse().forEach(function (q, i) { if (i) { c.lineTo(X(q[0]), Z(q[1])); } else { c.moveTo(X(q[0]), Z(q[1])); } }); c.closePath();
      c.fillStyle = 'rgba(70,58,34,.32)'; c.fill('evenodd');
      poli(V.limite); c.strokeStyle = INK; c.lineWidth = big ? 2 : 1.2; c.stroke(); c.restore();
    }
    // rio: azul com a margem em tinta; a ponte em tábuas e os vaus em pontinhos de pedra
    (V.rios || []).forEach(function (Ri) {
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
      Ri.pts.forEach(function (q, i) { if (i) { c.lineTo(X(q[0]), Z(q[1])); } else { c.moveTo(X(q[0]), Z(q[1])); } });
      c.strokeStyle = INK2; c.lineWidth = Ri.w * k + (big ? 2.4 : 1.4); c.stroke();
      c.strokeStyle = 'rgba(92,140,180,.95)'; c.lineWidth = Ri.w * k; c.stroke(); c.restore();
    });
    (V.travessias || []).forEach(function (t) {
      if (!vis(t.x, t.z)) { return; }
      var a = (t.ang + 90) * Math.PI / 180;
      c.save(); c.translate(X(t.x), Z(t.z)); c.rotate(a);
      if (t.tipo === 'ponte') { c.fillStyle = 'rgba(122,72,34,.9)'; c.fillRect(-t.len / 2 * k, -t.w / 2 * k, t.len * k, t.w * k); c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(-t.len / 2 * k, -t.w / 2 * k, t.len * k, t.w * k); }
      else { c.fillStyle = 'rgba(120,112,98,.95)'; for (var s = -t.len / 2 + 0.5; s < t.len / 2; s += 1) { c.beginPath(); c.arc(s * k, 0, Math.max(1, k * 0.4), 0, 7); c.fill(); } }
      c.restore();
    });
    // estrada: duas linhas de tinta
    var rx0 = X(V.road.x - V.road.w / 2), rx1 = X(V.road.x + V.road.w / 2), rz0 = Z(V.road.z0), rz1 = Z(V.road.z1);
    c.fillStyle = 'rgba(196,160,98,.45)'; c.fillRect(rx0, rz0, rx1 - rx0, rz1 - rz0);
    c.strokeStyle = INK2; c.lineWidth = big ? 1.2 : 0.8;
    c.beginPath(); c.moveTo(rx0, rz0); c.lineTo(rx0, rz1); c.moveTo(rx1, rz0); c.lineTo(rx1, rz1); c.stroke();
    // ruas de terra, a avenida calçada (pedras miúdas), plantações e cercados
    c.fillStyle = 'rgba(196,160,98,.38)';
    V.streets.forEach(function (r) { rect(r.x0, r.z0, r.x1, r.z1); });
    var av = V.avenue;
    if (av) {
      c.fillStyle = 'rgba(176,160,132,.55)'; rect(av.x0, av.z0, av.x1, av.z1);
      c.strokeStyle = INK; c.lineWidth = big ? 1.3 : 0.8; c.beginPath();
      c.moveTo(X(av.x0), Z(av.z0)); c.lineTo(X(av.x1), Z(av.z0)); c.moveTo(X(av.x0), Z(av.z1)); c.lineTo(X(av.x1), Z(av.z1)); c.stroke();
      if (big && k > 4) {
        c.fillStyle = 'rgba(59,36,20,.3)';
        for (var ax = Math.ceil(Math.max(av.x0, ox - hw)); ax < Math.min(av.x1, ox + hw); ax += 1.5) { c.fillRect(X(ax), Z((av.z0 + av.z1) / 2) - 1, 2, 2); }
      }
    }
    function canteiro(x0, x1, z0, z1, tinta, risco) {
      c.fillStyle = tinta; rect(x0, z0, x1, z1);
      if (big) { c.strokeStyle = risco; c.lineWidth = 1; c.beginPath(); for (var y = z0 + 1; y < z1; y += Math.max(2, 6 / k)) { c.moveTo(X(x0) + 2, Z(y)); c.lineTo(X(x1) - 2, Z(y)); } c.stroke(); }
    }
    var TINTA = { trigo: ['rgba(214,168,52,.5)', 'rgba(140,96,20,.55)'], cebola: ['rgba(196,136,56,.42)', 'rgba(110,70,24,.5)'],
      nabo: ['rgba(150,88,142,.34)', 'rgba(90,44,84,.5)'], alho_poro: ['rgba(84,140,108,.42)', 'rgba(36,84,64,.5)'] };
    V.fields.forEach(function (f) {
      (f.strips || [f]).forEach(function (s) { canteiro(f.x0, f.x1, s.z0, s.z1, TINTA[s.kind][0], TINTA[s.kind][1]); });
    });
    var P = V.pasture, cercados = [P].concat(V.folds || []).filter(Boolean);
    cercados.forEach(function (Q) {
      var q0 = Q.x0 + 0.5, q1 = Q.x1 - 0.5, r0 = Q.z0 + 0.5, r1 = Q.z1 - 0.5, g = Q.gate || {};
      c.fillStyle = 'rgba(110,140,50,.2)'; rect(q0, r0, q1, r1);
      c.strokeStyle = INK; c.lineWidth = big ? 1.3 : 0.8; c.beginPath();
      // cada face, aberta na porteira
      [['north', q0, r0, q1, r0], ['east', q1, r0, q1, r1], ['south', q0, r1, q1, r1], ['west', q0, r0, q0, r1]].forEach(function (f) {
        var h = f[2] === f[4]; // face horizontal (ao longo de x)
        if (g.side !== f[0]) { c.moveTo(X(f[1]), Z(f[2])); c.lineTo(X(f[3]), Z(f[4])); return; }
        if (h) { c.moveTo(X(f[1]), Z(f[2])); c.lineTo(X(g.from), Z(f[2])); c.moveTo(X(g.to), Z(f[2])); c.lineTo(X(f[3]), Z(f[2])); }
        else { c.moveTo(X(f[1]), Z(f[2])); c.lineTo(X(f[1]), Z(g.from)); c.moveTo(X(f[1]), Z(g.to)); c.lineTo(X(f[1]), Z(f[4])); }
      });
      c.stroke();
    });
    // praça
    c.fillStyle = 'rgba(196,160,98,.5)'; c.beginPath(); c.arc(X(V.plaza.x), Z(V.plaza.z), V.plaza.r * k, 0, 7); c.fill();
    c.strokeStyle = INK; c.lineWidth = big ? 1.3 : 0.8; c.stroke();
    if (big && V.plaza.r * k > 8) { c.strokeStyle = INK2; c.lineWidth = 0.8; c.beginPath(); c.arc(X(V.plaza.x), Z(V.plaza.z), V.plaza.r * k - 4, 0, 7); c.stroke(); }
    // portão: os dois mourões na estrada
    var pv = V.gate;
    if (pv) { c.fillStyle = INK; [-1, 1].forEach(function (s) { var x = X(pv.x + s * (pv.w / 2 + 0.5)); c.fillRect(x - 2, Z(pv.z) - 2, 4, 4); }); }
    // pedras soltas e moitas
    (V.boulders || []).forEach(function (b) {
      if (!vis(b[0], b[1])) { return; }
      var s = Math.max(1.6, b[2] * k * 0.5); c.fillStyle = 'rgba(120,112,98,.6)'; c.beginPath(); c.arc(X(b[0]), Z(b[1]), s, 0, 7); c.fill();
    });
    c.fillStyle = 'rgba(80,110,44,.55)';
    (V.bushes || []).forEach(function (b) {
      if (!vis(b[0], b[1])) { return; }
      c.beginPath(); c.arc(X(b[0]), Z(b[1]), Math.max(1.2, b[2] * k * 0.6), 0, 7); c.fill();
    });
    // objetos fixos: a mesma tinta das casas
    world.props.forEach(function (o) {
      c.fillStyle = 'rgba(122,72,34,.55)'; c.fillRect(X(o.x - o.w / 2), Z(o.z - o.d / 2), o.w * k, o.d * k);
    });
    // casas: tinta sépia com hachura
    world.buildings.forEach(function (b) {
      var x = X(b.x0), z = Z(b.z0), w = (b.x1 - b.x0) * k, h = (b.z1 - b.z0) * k;
      c.fillStyle = 'rgba(122,72,34,.55)'; c.fillRect(x, z, w, h);
      if (big && k > 3) {
        c.save(); c.beginPath(); c.rect(x, z, w, h); c.clip();
        c.strokeStyle = 'rgba(59,36,20,.35)'; c.lineWidth = 1;
        for (var d = -h; d < w; d += 6) { c.beginPath(); c.moveTo(x + d, z + h); c.lineTo(x + d + h, z); c.stroke(); }
        c.restore();
      }
      c.strokeStyle = INK; c.lineWidth = big ? 1.6 : 0.9; c.strokeRect(x, z, w, h);
    });
    // construções com sala: o piso por dentro das paredes, os móveis que ocupam o chão e o vão da porta aberto na fachada
    var N = world.N;
    world.salas.forEach(function (S) {
      if (!vis(S.b.x, S.b.z, Math.max(S.b.w, S.b.d))) { return; }
      S.cel.forEach(function (i) {
        var cx = i % N - B, cz = Math.floor(i / N) - B;
        c.fillStyle = world.grid[i] ? 'rgba(122,72,34,.7)' : 'rgba(236,214,166,.95)';
        c.fillRect(X(cx) - 0.3, Z(cz) - 0.3, k + 0.6, k + 0.6); // a folga fecha as frestas entre as células
      });
      var dw = S.I.porta[0] / 2, f = S.b.d / 2, a = S.mundo(-dw, f - 0.5), b2 = S.mundo(dw, f - 0.5), a2 = S.mundo(-dw, f + 0.3), b3 = S.mundo(dw, f + 0.3);
      c.fillStyle = 'rgba(236,214,166,.95)'; c.beginPath();
      c.moveTo(X(a.x), Z(a.z)); c.lineTo(X(b2.x), Z(b2.z)); c.lineTo(X(b3.x), Z(b3.z)); c.lineTo(X(a2.x), Z(a2.z)); c.closePath(); c.fill();
      // batentes: dois traços de tinta, um de cada lado do vão
      c.strokeStyle = INK; c.lineWidth = big ? 1.6 : 0.9; c.beginPath();
      c.moveTo(X(a.x), Z(a.z)); c.lineTo(X(a2.x), Z(a2.z)); c.moveTo(X(b2.x), Z(b2.z)); c.lineTo(X(b3.x), Z(b3.z)); c.stroke();
    });
    // árvores e veios (só os que estão à vista)
    world.nodes.forEach(function (n) {
      if (!vis(n.x, n.z)) { return; }
      var alive = st.nodes[n.id].alive, x = X(n.x), z = Z(n.z);
      if (n.rect) { // retalho colhido: terra lisa por cima das fileiras
        if (!alive) { c.fillStyle = 'rgba(120,86,48,.55)'; rect(n.rect.x0, n.rect.z0, n.rect.x1, n.rect.z1); }
        return;
      }
      if (n.kind === 'arvore') {
        var r = Math.max(1.8, k * 0.95 * (n.s || 1));
        if (!alive) { c.fillStyle = 'rgba(59,36,20,.4)'; c.fillRect(x - 1.5, z - 1, 3, 2); return; }
        if (big && k > 3) { c.strokeStyle = INK; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, z); c.lineTo(x, z + r * 1.1); c.stroke(); }
        c.fillStyle = 'rgba(88,104,44,.75)'; c.beginPath(); c.arc(x, z - (big ? r * 0.25 : 0), r, 0, 7); c.fill();
        c.strokeStyle = INK; c.lineWidth = big ? 1.1 : 0.7; c.stroke();
      } else {
        var s2 = Math.max(2.2, k * 0.75);
        c.beginPath(); c.moveTo(x - s2, z + s2 * 0.6); c.lineTo(x - s2 * 0.2, z - s2); c.lineTo(x + s2 * 0.3, z - s2 * 0.3); c.lineTo(x + s2, z + s2 * 0.6); c.closePath();
        c.fillStyle = alive ? 'rgba(120,112,98,.75)' : 'rgba(120,112,98,.25)'; c.fill();
        c.strokeStyle = alive ? INK : INK2; c.lineWidth = big ? 1.1 : 0.7; c.stroke();
      }
    });
    // bichos: cada espécie com a sua tinta; os bravos (lobo, escorpião, serpente) em tons de perigo e um pouco maiores
    st.mobs.forEach(function (m) {
      if (!m.alive || !vis(m.x, m.z)) { return; }
      c.fillStyle = COR_BICHO[m.kind] || '#6b4424';
      c.beginPath(); c.arc(X(m.x), Z(m.z), (big ? 2.4 : 1.4) * (G.monsters[m.kind] && G.monsters[m.kind].aggro ? 1.25 : 1), 0, 7); c.fill();
    });
    // gente: tinta azul
    world.npcs.forEach(function (n) {
      c.fillStyle = '#2c4a7a'; c.strokeStyle = '#f1e2bb'; c.lineWidth = 1;
      c.beginPath(); c.arc(X(n.x), Z(n.z), Math.max(2, k * 0.5), 0, 7); c.fill(); c.stroke();
    });
    // missões diárias disponíveis: o mesmo ! dos NPCs, sobre o quadro de avisos
    if (dailyOpen() && dailyBoard()) { // um mapa sem quadro de avisos (o de teste) não tem o !
      var qd = dailyBoard();
      c.save(); c.font = 'bold ' + (big ? 22 : 15) + 'px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 3; c.strokeStyle = '#f1e2bb'; c.fillStyle = '#a8730f';
      c.strokeText('!', X(qd.x), Z(qd.z)); c.fillText('!', X(qd.x), Z(qd.z)); c.restore();
    }
    if (big) {
      // de perto, os nomes das casas e lugares; de longe, só as regiões (os nomes da vila se atropelariam)
      var perto = k >= 3.2;
      (V.regions || []).forEach(function (r) {
        if (r.kind === 'vila' && perto) { return; }
        var lx = r.label ? r.label[0] : V.plaza.x, lz = r.label ? r.label[1] : V.plaza.z; // vila.json → regions → label
        label(c, r.name, X(lx), Z(lz), Math.round((perto ? 16 : 14) * u), true);
      });
      (V.rios || []).slice(0, 1).forEach(function (Ri) { var q = Ri.pts[Math.floor(Ri.pts.length * 0.62)]; label(c, Ri.name, X(q[0]) + 16, Z(q[1]), Math.round(13 * u), true); });
      if (perto) {
        var NOME = { igreja: 'Igreja', ferreiro: 'Ferreiro', bar: 'Bar', casa_senhor: 'Casa do senhor', padaria: 'Padaria', alfaiate: 'Alfaiate' };
        // o nome fica logo ao norte da pegada, para não cobrir a porta nem o vizinho
        V.buildings.forEach(function (b, i) { if (NOME[b.type]) { label(c, NOME[b.type], X(b.x), Z(world.buildings[i].z0 - 2.2), Math.round(14 * u), false); } });
        var mor = world.buildings.filter(function (b, i) { return V.buildings[i].type === 'moradia'; });
        if (mor.length) {
          var mx0 = Math.min.apply(null, mor.map(function (b) { return b.x0; })), mx1 = Math.max.apply(null, mor.map(function (b) { return b.x1; }));
          var mz0 = Math.min.apply(null, mor.map(function (b) { return b.z0; }));
          label(c, 'Moradias', X((mx0 + mx1) / 2), Z(mz0 - 2.5), Math.round(13 * u), false);
        }
        if (av) { label(c, av.name || 'Avenida', X((V.plaza.x + V.plaza.r + av.x1) / 2), Z((av.z0 + av.z1) / 2), Math.round(12 * u), true); }
        cercados.forEach(function (Q) { label(c, Q.name || 'Pasto', X((Q.x0 + Q.x1) / 2), Z((Q.z0 + Q.z1) / 2), Math.round(13 * u), true); });
        V.fields.forEach(function (f) {
          (f.strips || [f]).forEach(function (s) { label(c, s.name, X((f.x0 + f.x1) / 2), Z((s.z0 + s.z1) / 2), Math.round(12 * u), true); });
        });
        label(c, 'Praça', X(V.plaza.x), Z(V.plaza.z), Math.round(12 * u), true);
        if (pv) { label(c, pv.name || 'Portão', X(pv.x) + 22 + 8 * u, Z(pv.z) + 8 * u, Math.round(11 * u), true); }
      }
      compass(c, S - 36, S - 40, 22);
      // moldura de linha dupla
      c.strokeStyle = INK; c.lineWidth = 1.2; c.strokeRect(5.5, 5.5, S - 11, S - 11);
      c.lineWidth = 0.7; c.strokeRect(9.5, 9.5, S - 19, S - 19);
    }
    // área da macro
    var a = !semMacro() && (macroOn() || st.player.mapNav === 'macro') ? st.player.macro.area : null; // a marca some ao só caminhar
    if (a) {
      c.fillStyle = 'rgba(200,150,40,.12)'; c.beginPath(); c.arc(X(a.x), Z(a.z), a.r * k, 0, 7); c.fill();
      c.strokeStyle = macroOn() ? GOLD : 'rgba(168,115,15,.6)'; c.lineWidth = big ? 2.2 : 1.2; c.stroke();
    }
    var nextMacro = big && mapNext() === 'macro';
    if (nextMacro && (mapArmed || mapHover)) {
      var hv = mapHover || { x: st.player.x, z: st.player.z };
      c.fillStyle = 'rgba(214,160,40,.18)'; c.beginPath(); c.arc(X(hv.x), Z(hv.z), G.settings.macroRadius * k, 0, 7); c.fill();
      c.strokeStyle = '#b07a10'; c.lineWidth = 2.6; c.setLineDash([7, 5]); c.stroke(); c.setLineDash([]);
      c.strokeStyle = INK; c.lineWidth = 1; c.beginPath(); c.moveTo(X(hv.x) - 5, Z(hv.z)); c.lineTo(X(hv.x) + 5, Z(hv.z)); c.moveTo(X(hv.x), Z(hv.z) - 5); c.lineTo(X(hv.x), Z(hv.z) + 5); c.stroke();
    }
    if (big && mapHover && !nextMacro) { c.strokeStyle = WAX; c.lineWidth = 1.5; c.beginPath(); c.arc(X(mapHover.x), Z(mapHover.z), 6, 0, 7); c.stroke(); }
    // destino: um X de lacre
    var gt = st.player.goto;
    if (gt) { var gx = X(gt.x), gz = Z(gt.z), xq = big ? 6 : 3; c.strokeStyle = WAX; c.lineWidth = big ? 3 : 1.8; c.lineCap = 'round'; c.beginPath(); c.moveTo(gx - xq, gz - xq); c.lineTo(gx + xq, gz + xq); c.moveTo(gx + xq, gz - xq); c.lineTo(gx - xq, gz + xq); c.stroke(); c.lineCap = 'butt'; }
    // saque no chão: um saquinho marrom onde o bicho caiu
    (st.saque || []).forEach(function (s) {
      if (!vis(s.x, s.z)) { return; }
      var sx2 = X(s.x), sz2 = Z(s.z), r2 = big ? 4 : 2.6;
      c.fillStyle = '#7a5634'; c.strokeStyle = '#2e1c0c'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(sx2 - r2, sz2 + r2); c.lineTo(sx2 + r2, sz2 + r2); c.lineTo(sx2 + r2 * 0.7, sz2 - r2 * 0.4); c.lineTo(sx2 - r2 * 0.7, sz2 - r2 * 0.4); c.closePath(); c.fill(); c.stroke();
    });
    // objetivo da campanha: uma marca dourada no lugar dele; fora do que o mapa mostra, uma seta na borda apontando para ele
    var ob = alvoRastreado();
    if (ob && Math.hypot(ob.x - p.x, ob.z - p.z) >= (ob.perto || SETA.perto)) {
      var obx = X(ob.x), obz = Z(ob.z), mg = big ? 16 : 9, rr = big ? 6.3 : 4;
      c.strokeStyle = '#5a3a0a'; c.lineWidth = big ? 2 : 1.4; c.fillStyle = '#f0c64e';
      if (obx > mg && obx < S - mg && obz > mg && obz < S - mg) {
        c.beginPath(); c.arc(obx, obz, rr + 3.2, 0, 7); c.fillStyle = 'rgba(240,198,78,.35)'; c.fill();
        c.beginPath(); c.arc(obx, obz, rr, 0, 7); c.fillStyle = '#f0c64e'; c.fill(); c.stroke();
      } else {
        var vx = obx - S / 2, vz = obz - S / 2, h2 = S / 2 - mg, tt = Math.min(h2 / Math.max(1e-6, Math.abs(vx)), h2 / Math.max(1e-6, Math.abs(vz)));
        var L = big ? 11.7 : 8.1;
        c.save(); c.translate(S / 2 + vx * tt, S / 2 + vz * tt); c.rotate(Math.atan2(vx, -vz));
        c.beginPath(); c.moveTo(0, -L); c.lineTo(L * 0.7, L * 0.6); c.lineTo(0, L * 0.25); c.lineTo(-L * 0.7, L * 0.6); c.closePath();
        c.fill(); c.stroke(); c.restore();
      }
    }
    // jogador: seta vermelho-lacre
    var px = X(p.x), pz = Z(p.z), y = view ? view.yaw : p.yaw, r2 = big ? 10 * u : 6.5;
    c.fillStyle = WAX; c.strokeStyle = '#f6ead0'; c.lineWidth = big ? 1.6 : 1.1; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(px + Math.sin(y) * r2, pz + Math.cos(y) * r2);
    c.lineTo(px + Math.sin(y + 2.5) * r2 * 0.75, pz + Math.cos(y + 2.5) * r2 * 0.75);
    c.lineTo(px + Math.sin(y + Math.PI) * r2 * 0.3, pz + Math.cos(y + Math.PI) * r2 * 0.3);
    c.lineTo(px + Math.sin(y - 2.5) * r2 * 0.75, pz + Math.cos(y - 2.5) * r2 * 0.75);
    c.closePath(); c.stroke(); c.fill();
    c.strokeStyle = INK; c.lineWidth = 0.8; c.stroke();
  }
  function mapPoint(e) {
    var cv = $('bigmap'), r = cv.getBoundingClientRect(), h = world.B / mapZ; // client*: a imagem, sem a moldura do canvas
    return { x: mapCx + ((e.clientX - r.left - cv.clientLeft) / cv.clientWidth * 2 - 1) * h, z: mapCz + ((e.clientY - r.top - cv.clientTop) / cv.clientHeight * 2 - 1) * h };
  }

  // ---------- janelas ----------
  function show(id) {
    if (titleOn) { return; } // na tela inicial não se abre janela do jogo
    if (openWin === 'w-cena') { return; } // a fala da história fica até o jogador escolher
    hide(); openWin = id; $(id).hidden = false; keys = {}; pad = {}; guardClicks();
  }
  // caixa das falas da campanha (js/campanha.js): Esc, B e Fechar não a fecham; só as escolhas dela
  function cenaJanela(abre) {
    if (abre) { if (openWin && openWin !== 'w-cena') { hide(); } openWin = 'w-cena'; $('w-cena').hidden = false; keys = {}; pad = {}; guardClicks(); }
    else if (openWin === 'w-cena') { $('w-cena').hidden = true; openWin = null; }
  }
  // o toque que abre uma janela gera, logo depois, um clique fantasma no mesmo ponto;
  // por meio segundo a janela ignora cliques, para ele não escolher uma opção sozinho
  var guardUntil = 0, lastPointer = 'mouse';
  window.addEventListener('pointerdown', function (e) { lastPointer = e.pointerType; }, true);
  function guardClicks() { if (lastPointer === 'touch') { guardUntil = performance.now() + 500; } }
  // tudo: fecha até a caixa da campanha (sair para a tela inicial, passar o jogo a outra aba)
  function hide(tudo) {
    if (titleOn) { titleBack(); return; } // a tela inicial só sai escolhendo um save
    if (openWin === 'w-cena' && !tudo) { return; }
    if (openWin) { $(openWin).hidden = true; }
    closeSell(true); closePop(true); sellShown = null;
    openWin = null; npcOpen = null; if (view) { view.segura(null); } // o morador do menu volta a andar
  }
  function toggle(id, fn) { if (openWin === id) { hide(); } else { if (fn) { fn(); } show(id); } }

  function renderRules() {
    var ol = $('rules'); ol.innerHTML = '';
    st.rules.forEach(function (r, i) {
      var def = G.macro.rules[r.id], li = document.createElement('li');
      if (!r.on) { li.className = 'off'; }
      if (def.teste && !(st[def.teste] && st[def.teste].on)) { li.hidden = true; } // regra de teste: só com o teste ligado
      var label = esc(def.label).replace('{v}', '<input type="number" min="5" max="95" step="5" value="' + r.val + '" aria-label="Porcentagem">');
      li.innerHTML = '<label><input type="checkbox"' + (r.on ? ' checked' : '') + '> <span>' + label + '</span></label>' +
        '<button type="button" data-up aria-label="Subir"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" data-dn aria-label="Descer"' + (i === st.rules.length - 1 ? ' disabled' : '') + '>↓</button>';
      li.querySelector('input[type=checkbox]').onchange = function (e) { r.on = e.target.checked; renderRules(); };
      var num = li.querySelector('input[type=number]');
      if (num) { num.onchange = function () { r.val = Math.max(5, Math.min(95, +num.value || def.val)); }; }
      li.querySelector('[data-up]').onclick = function () { st.rules.splice(i - 1, 0, st.rules.splice(i, 1)[0]); renderRules(); };
      li.querySelector('[data-dn]').onclick = function () { st.rules.splice(i + 1, 0, st.rules.splice(i, 1)[0]); renderRules(); };
      ol.appendChild(li);
    });
  }

  // ---------- personagem: equipamento, bolsa e atributos ----------
  function mult(v) { return '×' + String(v).replace('.', ','); }
  function num(v, d) { var k = Math.pow(10, d === undefined ? 1 : d); return String(Math.round(v * k) / k).replace('.', ','); }
  function pct(v) { return num(v * 100) + '%'; }
  // texto de cada efeito: as mesmas chaves servem aos atributos (attributes.*.per) e aos bônus dos itens (items.*.bonus)
  var EFFECT = {
    melee: function (v) { return '+' + pct(v) + ' de dano corpo a corpo'; },
    ranged: function (v) { return '+' + pct(v) + ' de dano com arco'; },
    crit: function (v) { return '+' + pct(v) + ' de chance de crítico'; },
    critMult: function (v) { return '+' + num(v, 2) + ' no multiplicador do crítico'; },
    hp: function (v) { return '+' + Math.round(v) + ' de vida máxima'; },
    regen: function (v) { return '+' + pct(v) + ' na recuperação de vida'; },
    move: function (v) { return '+' + pct(v) + ' no passo'; },
    haste: function (v) { return '+' + pct(v) + ' no ritmo de ataque'; },
    xp: function (v) { return '+' + pct(v) + ' de experiência'; },
    potion: function (v) { return '+' + pct(v) + ' na cura das poções'; },
    gather: function (v) { return '+' + pct(v) + ' no ritmo de coleta'; },
    bag: function (v) { var n = Math.floor(v + 1e-9); return '+' + n + ' casa' + (n === 1 ? '' : 's') + ' na bolsa'; },
    discount: function (v) { return '−' + pct(v) + ' no preço das compras'; },
    markup: function (v) { return '+' + pct(v) + ' no que os mercadores pagam'; },
    rep: function (v) { return '+' + pct(v) + ' de reputação'; },
    manaRegen: function (v) { return '+' + pct(v) + ' na recuperação de mana'; },
    magiaDano: function (v) { return '+' + pct(v - 1) + ' no dano das magias'; },
    milagre: function (v) { return '+' + pct(v - 1) + ' sobre a chance dos milagres'; }
  };
  function effText(key, v) { return EFFECT[key] ? EFFECT[key](v) : key + ' ' + v; }
  // o que n pontos num atributo dão, com o limite de game.json
  function attrText(id, n) {
    var A = G.attributes[id], out = [];
    for (var k in A.per) {
      var v = n * A.per[k], cap = A.cap && A.cap[k], top = cap !== undefined && v >= cap;
      out.push(effText(k, top ? cap : v) + (top ? ' (máximo)' : ''));
    }
    for (k in (A.mult || {})) { out.push(effText(k, Math.pow(A.mult[k], n))); } // mult: cada ponto sobre o atual
    return out.join(' · ');
  }
  // linhas de descrição de um item: números da arma, armadura, bônus
  // soTexto: sem os números que a tabela de atributos da bolsa já mostra (atributos, abaixo)
  function itemLines(k, soTexto) {
    var it = G.items[k], L = [], c = it.class && G.weaponClasses[it.class];
    if (soTexto && calc.ehPeca(it)) {
      if (c) { L.push(c.name + (c.about ? ' · ' + c.about : '')); }
      if (it.q !== undefined) { L.push(linhaQualidade(it)); }
      if (it.quebrada) { L.push(linhaQuebrada(it)); }
      return L;
    }
    if (it.dmg) {
      L.push((c ? c.name + ' · ' : '') + 'dano ' + it.dmg[0] + '–' + it.dmg[1] + ' · um ataque a cada ' + num(calc.ritmo(world, st.player, it.class), 2) + ' s · alcance ' + num(it.reach) + ' m');
      if (c && c.about) { L.push(c.about); }
    }
    if (it.def) { L.push('Defesa +' + num(it.def)); }
    for (var b in (it.bonus || {})) { L.push(effText(b, it.bonus[b])); }
    for (var g in (it.gather || {})) { L.push(G.nodes[g].name + ': coleta ' + pct(it.gather[g]) + ' mais rápida'); }
    if (it.stack) { L.push('Munição do arco: fica na aljava, fora da bolsa, e cada tiro gasta uma.'); }
    if (calc.ehPeca(it) && it.q !== undefined) {
      L.push(linhaQualidade(it));
      if (it.quebrada) { L.push(linhaQuebrada(it)); }
      else if (it.class) {
        L.push('Chance de quebrar a cada golpe: ' + pctFino(calc.chanceQuebra(world, st.player, k)) +
          ' (maestria de ' + G.weaponClasses[it.class].name.toLowerCase() + ': nível ' + calc.nivelMaestria(world, st.player, it.class).lv + ')');
      } else {
        var du = calc.durabilidade(G, k);
        L.push('Durabilidade: ' + du.resta + ' de ' + du.max + ' (cada golpe recebido gasta um pouco)');
      }
    }
    var pb = it.afia ? it : it.base && G.items[it.base] && G.items[it.base].afia ? G.items[it.base] : null;
    if (pb) {
      L.push('Afia a espada ou o machado da mão: +' + Math.round(pb.afia.mult * 100) + '% de dano nos próximos ' + pb.afia.golpes + ' golpes');
      L.push('Usos: ' + (it.restam || pb.usos) + ' de ' + pb.usos);
    }
    return L;
  }
  function linhaQualidade(it) {
    var gen = it.g || 'm', R = G.raridade.niveis[it.r || 0];
    return 'Qualidade: ' + G.qualidade.niveis[it.q].nome[gen] + ' · raridade: ' + R.nome[gen] + (R.mult !== 1 ? ' (modificadores ' + mult(R.mult) + ')' : '');
  }
  function linhaQuebrada(it) {
    return it.class ? 'Quebrada: não serve até o Ferreiro restaurar.' : 'Quebrada: não protege nem dá bônus até o Ferreiro ou o Alfaiate repararem.';
  }
  // ---------- atributos da peça, comparados com a equipada ----------
  var NOME_BONUS = { melee: 'Dano corpo a corpo', ranged: 'Dano com arco', crit: 'Chance de crítico', critMult: 'Crítico (multiplicador)', hp: 'Vida máxima', regen: 'Recuperação de vida',
    move: 'Passo', haste: 'Ritmo de ataque', xp: 'Experiência', potion: 'Cura das poções', gather: 'Ritmo de coleta', bag: 'Casas na bolsa', discount: 'Desconto nas compras', markup: 'Ganho nas vendas', rep: 'Reputação' };
  // [{ id, nome, v, mostra (texto do valor), f (formato da diferença), menor (menos é melhor) }]. Peça quebrada: os números dela inteira
  function atributos(k) {
    if (G.items[k].quebrada) { k = calc.inteira(G, k); }
    var it = G.items[k], A = [], b;
    function n1(v) { return num(v, 1); } function n2(v) { return num(v, 2); }
    function seg(v) { return num(v, 2) + ' s'; } function m(v) { return num(v, 1) + ' m'; }
    function add(id, nome, v, f, menor, mostra) { A.push({ id: id, nome: nome, v: v, f: f, menor: !!menor, mostra: mostra || f(v) }); }
    if (it.dmg) {
      var med = (it.dmg[0] + it.dmg[1]) / 2;
      add('dmg', 'Dano', med, n1, false, n1(it.dmg[0]) + '–' + n1(it.dmg[1]) + ' · média ' + n1(med));
      add('interval', 'Entre ataques', calc.ritmo(world, st.player, it.class), seg, true);
      add('reach', 'Alcance', it.reach, m);
      add('quebra', 'Chance de quebrar', calc.chanceQuebra(world, st.player, k), pctFino, true);
    }
    if (it.def) { add('def', 'Defesa', it.def, n1); }
    if (calc.ehDefesa(it)) { var du = calc.durabilidade(G, k); add('dur', 'Durabilidade', du.resta, function (v) { return String(Math.round(v)); }, false, du.resta + ' de ' + du.max); }
    for (b in (it.bonus || {})) { add('b:' + b, NOME_BONUS[b] || b, it.bonus[b], b === 'hp' || b === 'bag' ? n1 : b === 'critMult' ? n2 : pct); }
    for (b in (it.gather || {})) { add('g:' + b, 'Coleta: ' + G.nodes[b].name, it.gather[b], pct); }
    return A;
  }
  // cur = a peça equipada na casa (ou nada: sem comparação). Verde = melhor que a equipada, vermelho = pior; igual fica na cor do texto.
  // O que só a equipada tem aparece como zero
  function atributosHtml(k, cur) {
    var A = atributos(k), B = cur ? atributos(cur) : null, tem = {};
    A.forEach(function (a) { tem[a.id] = true; });
    (B || []).forEach(function (b) { if (!tem[b.id]) { A.push({ id: b.id, nome: b.nome, v: 0, f: b.f, menor: b.menor, mostra: b.f(0) }); } });
    return (cur ? '<p class="hint">Comparado com ' + esc(G.items[cur].name.toLowerCase()) + ', que você usa agora:</p>' : '') + '<dl class="cmp">' + A.map(function (a) {
      var cls = '', dif = '';
      if (B) {
        var o = B.filter(function (x) { return x.id === a.id; })[0], d = a.v - (o ? o.v : 0), t = a.f(Math.abs(d));
        if (t === a.f(0)) { dif = ' <i>(=)</i>'; } // igual no que a tela mostra
        else { cls = (d > 0) !== a.menor ? 'melhor' : 'pior'; dif = ' <i>(' + (d > 0 ? '+' : '−') + esc(t) + ')</i>'; }
      }
      return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + esc(a.nome) + '</dt><dd>' + esc(a.mostra) + dif + '</dd></div>';
    }).join('') + '</dl>';
  }
  // a chance de quebrar é pequena: mostra com duas casas
  function pctFino(v) { return (Math.round(v * 10000) / 100).toLocaleString('pt-BR') + '%'; }
  // a cor da raridade (comum fica na cor do texto)
  function corRar(k) { var it = G.items[k]; return it && it.r ? G.raridade.niveis[it.r].cor : ''; }
  function rarStyle(k, prop) { var c = corRar(k); return c ? ' style="' + (prop || 'color') + ':' + c + '"' : ''; }
  function linesHtml(L) { return L.length ? '<ul class="pop-lines">' + L.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : ''; }
  function itemName(k, n) { var it = G.items[k]; return n === undefined || n === 1 ? it.name : (it.plural || it.name); }
  // quem na vila vende ou compra o item (para as dicas)
  function npcsWith(type, test) {
    return Object.keys(G.npcs).filter(function (id) { return G.npcs[id].services.some(function (s) { return s.type === type && (s.items || []).concat(s.fixos || [], s.rotativos || []).some(test); }); })
      .map(function (id) { return G.npcs[id].name; });
  }

  var charTab = 'equip', charSig = '', attrAdd = {};
  var bagSub = 'equip', destSub = 'maestria', mestIdx = 0, linSel = null; // subabas da bolsa e do Destino
  function openChar(tab) {
    if (openWin === 'w-char' && (!tab || tab === charTab)) { hide(); return; }
    if (openWin !== 'w-char') { attrAdd = {}; show('w-char'); $('iv-res').textContent = ''; }
    setTab(tab || charTab);
  }
  function setTab(tab) {
    charTab = tab; charSig = '';
    ['equip', 'bag', 'attr'].forEach(function (t) {
      $('pn-' + t).hidden = t !== tab; $('tab-' + t).setAttribute('aria-selected', t === tab ? 'true' : 'false');
    });
    renderChar();
  }
  // LB e RB (controle): a divisão de dentro da aba aberta, em volta
  function trocaDivisao(d) {
    if (charTab === 'bag') { var B = ['equip', 'itens', 'chave']; bagSub = B[(B.indexOf(bagSub) + d + 3) % 3]; }
    else if (charTab === 'attr') { var D = ['maestria', 'attr', 'linhagem']; destSub = D[(D.indexOf(destSub) + d + 3) % 3]; }
    else { var eb = document.querySelector('#pn-equip .eq-subs'); if (!eb || !eb.offsetParent) { return false; } var num = !$('pn-equip').classList.contains('ver-num'); document.querySelector('[data-esub="' + (num ? 'num' : 'pecas') + '"]').click(); return true; }
    charSig = ''; renderChar(); return true;
  }
  function mestVisivel() { return openWin === 'w-char' && charTab === 'attr' && destSub === 'maestria'; }
  function attrSpent() { var n = 0; for (var k in attrAdd) { n += attrAdd[k]; } return n; }
  // o jogo segue rodando com a janela aberta: as barras andam sempre, e o resto só se refaz quando algo muda,
  // senão o foco do teclado e do controle se perderia a cada 150 ms
  function renderChar() {
    var p = st.player, s = calc.stats(world, p), need = p.lv * G.player.xpPerLevel;
    $('ch-name').textContent = p.name || 'Personagem';
    $('ch-xp-bar').style.width = Math.min(100, p.xp / need * 100) + '%';
    $('ch-lv').textContent = 'Nível ' + p.lv + ' · ' + p.xp + '/' + need + ' XP · ' + p.rep + ' rp';
    $('tab-pts').hidden = !p.pts; $('tab-pts').textContent = p.pts;
    var sig = JSON.stringify([charTab, p.equip, p.inv, p.attr, p.pts, p.stance, p.lv, attrAdd, st.quests, bagSub, destSub, mestIdx, linSel, p.maestria, p.lin, p.linExtra, st.magias && st.magias.barra]);
    if (sig === charSig) { return; }
    charSig = sig;
    var w = $('w-char'), at = document.activeElement, key = at && w.contains(at) && at.dataset.k; // devolve o foco a quem estava nele
    escondeTip();
    if (charTab === 'equip') { renderEquip(s); } else if (charTab === 'bag') { renderBagTab(s); fitBag(); } else { renderDestino(); }
    if (key && !w.contains(document.activeElement)) { var el = w.querySelector('[data-k="' + key + '"]'); if (el && !el.disabled) { el.focus(); } }
  }
  function slotIcon(sl) {
    var t = G.equipSlots[sl].type, k = Object.keys(G.items).filter(function (x) { return G.items[x].slot === t; })[0];
    return ITEM_ICONS['_' + t] ? svgIcon(ITEM_ICONS['_' + t]) : k ? itemIcon(k) : '';
  }
  function renderEquip(s) {
    var p = st.player, wc = p.equip.arma && G.items[p.equip.arma].class, S = G.stances[p.stance], sd = S.dmg;
    $('eq-grid').innerHTML = calc.keys(G.equipSlots).map(function (sl) {
      var D = G.equipSlots[sl], k = p.equip[sl], it = k && G.items[k], off = D.only && wc !== D.only;
      return '<button type="button" class="eq-cell' + (it ? '' : ' empty') + (off ? ' off' : '') + (it && it.quebrada ? ' quebrada' : '') + '" data-slot="' + sl + '" data-k="slot:' + sl + '" style="grid-area:' + sl + '"' +
        ' aria-label="' + esc(D.name + ': ' + (it ? it.name + (it.stack ? ', ' + (p.inv[k] || 0) : '') : 'vazio')) + '">' +
        '<span class="ic">' + (it ? itemIcon(k) : slotIcon(sl)) + (it && it.stack ? '<span class="n">' + (p.inv[k] || 0) + '</span>' : '') + '</span>' +
        '<span class="eq-t"><small>' + esc(D.name) + '</small><b' + (it ? rarStyle(k) : '') + '>' + esc(it ? it.name : off ? 'só com arco' : 'vazio') + '</b></span></button>';
    }).join('');
    var avg = (s.min + s.max) / 2 * sd * (1 + s.crit * (s.critMult - 1)), cut = calc.armorCut(world, s.def);
    var arma = s.weapon ? G.items[s.weapon].name : G.player.unarmed.name + (s.noAmmo ? ' (o arco está sem flechas)' : '');
    var rows = [
      ['Arma', arma],
      ['Dano', Math.round(s.min * sd) + '–' + Math.round(s.max * sd) + ' por golpe' + (s.ranged ? ', de longe' : '') + ' (postura ' + S.name.toLowerCase() + ' ' + mult(sd) + ')'],
      ['Ritmo', 'um golpe a cada ' + num(s.interval, 2) + ' s · cerca de ' + num(avg / s.interval) + ' de dano por segundo'],
      ['Alcance', num(s.reach) + ' m'],
      ['Crítico', pctFino(s.crit) + ' de chance, dano ' + mult(num(s.critMult, 2)) + (s.cls && calc.maestria(world, p, s.cls) ?
        ' (a maestria dá +' + pctFino(calc.critMaestria(world, p, s.cls, false)) + ', ou +' + pctFino(calc.critMaestria(world, p, s.cls, true)) + ' na macro)' : '')],
      ['Defesa', num(s.def) + ' · a armadura tira ' + pct(cut) + ' do dano, e a postura deixa passar ' + mult(S.taken)],
      ['Passo', pct(s.move) + ' do normal'],
      ['Coleta', calc.keys(G.nodes).map(function (n) { return G.nodes[n].name + ' ' + num(calc.gatherSec(world, p, n)) + ' s'; }).join(' · ')],
      ['Bolsa', s.bag + ' casas'],
      ['Maestria', calc.keys(G.weaponClasses).map(function (c) {
        var m = calc.nivelMaestria(world, p, c);
        return G.weaponClasses[c].name + ' nível ' + m.lv + (m.falta ? ' (' + Math.floor(m.tem).toLocaleString('pt-BR') + ' de ' + (m.tem + m.falta).toLocaleString('pt-BR') + ' ataques)' : ' (completa)');
      }).join(' · ')]
    ];
    if (s.weapon && G.weaponClasses[s.cls].acerto) {
      var ch = calc.chances(G.weaponClasses[s.cls].acerto, calc.maestria(world, p, s.cls));
      rows.splice(3, 0, ['Acerto', pct(ch.cheio) + ' em cheio · ' + pct(ch.raspao) + ' de raspão (' + pct(G.weaponClasses[s.cls].fraco) + ' do dano) · ' + pct(ch.erra) + ' erra']);
    }
    if (calc.temMagia(world, p)) {
      rows.push(['Proficiência', Object.keys(G.magias.lista).map(function (id) {
        var m = calc.nivelMagia(world, p, id), c = calc.chances(G.magias.acerto, calc.proficiencia(world, p, id));
        return G.magias.lista[id].name + ' nível ' + m.lv + ' (' + Math.floor(m.tem).toLocaleString('pt-BR') + ' de ' + (m.tem + m.falta).toLocaleString('pt-BR') + ', falha ' + pct(c.erra) + ')';
      }).join(' · ')]);
    }
    if (s.weapon) { rows.splice(1, 0, ['Quebra', pctFino(calc.chanceQuebra(world, p, s.weapon, s.cls)) + ' de chance a cada golpe']); }
    if (p.afiada && p.afiada.arma === s.weapon) { rows.splice(2, 0, ['Afiada', '+' + Math.round(p.afiada.mult * 100) + '% de dano por mais ' + p.afiada.n + ' golpe' + (p.afiada.n === 1 ? '' : 's')]); }
    $('eq-stats').innerHTML = rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-stance]'), function (b) {
      var id = b.dataset.stance;
      if (!b.textContent) { b.textContent = G.stances[id].name; }
      b.setAttribute('aria-pressed', id === p.stance ? 'true' : 'false');
    });
    $('iv-stance').textContent = 'Dano causado ' + mult(S.dmg) + ' · dano recebido ' + mult(S.taken);
    var n = p.inv.pocao || 0;
    $('iv-pots').textContent = n + ' ' + (n === 1 ? 'poção' : 'poções') + ' · cada uma cura ' + calc.potionHeal(world, p);
    $('iv-drink').disabled = !n;
  }
  function renderBagTab(s) {
    var p = st.player, cap = s.bag, used = calc.bagCount(world, p), cells = [], n = 0;
    var cont = { equip: 0, itens: 0, chave: 0 };
    for (var k in p.inv) {
      var it = G.items[k]; if (!(p.inv[k] > 0) || !it || it.noBag) { continue; }
      cont[bagTipo(k)]++;
      if (bagTipo(k) !== bagSub) { continue; }
      var res = Math.min(p.inv[k], sim.reserved(st, k)); n++;
      cells.push('<button type="button" class="sell-cell' + (corRar(k) ? ' rar' : '') + (it.quebrada ? ' quebrada' : '') + '"' + rarStyle(k, '--rar') + ' data-item="' + k + '" data-k="bag:' + k + '" title="' + esc(it.name) + '" aria-label="' + esc(it.name + ': ' + p.inv[k] + (res ? ', ' + res + ' para missão' : '')) + '">' +
        itemIcon(k) + '<span class="n">' + p.inv[k] + '</span>' + (res ? '<i class="res" aria-hidden="true"></i>' : '') + '</button>');
    }
    $('bg-board').innerHTML = cells.join(''); bagN = n;
    var total = cont.equip + cont.itens + cont.chave;
    $('bg-empty').hidden = !!total || false;
    Array.prototype.forEach.call(document.querySelectorAll('[data-bsub]'), function (b) {
      var id = b.dataset.bsub; b.setAttribute('aria-pressed', id === bagSub ? 'true' : 'false');
      b.firstElementChild.textContent = (id === 'equip' ? 'Equipamento' : id === 'itens' ? 'Itens' : 'Itens-chave') + ' (' + cont[id] + ')';
    });
    $('bg-cap').textContent = 'Ocupado: ' + used + ' de ' + cap;
    $('bg-coins').textContent = 'Moedas: ' + (p.inv.moeda || 0);
    $('bg-bar').style.width = Math.min(100, used / cap * 100) + '%';
    $('bg-bar').parentNode.classList.toggle('full', used >= cap);
    var ex = ['Poções: ' + (p.inv.pocao || 0)], tools = calc.keys(G.items).filter(function (x) { return G.items[x].tool && p.inv[x] > 0; });
    if (tools.length) { ex.push('Ferramentas: ' + tools.map(function (x) { return G.items[x].name.toLowerCase(); }).join(', ')); }
    calc.keys(G.items).forEach(function (x) { if (G.items[x].stack && p.inv[x] > 0) { ex.push('Na aljava: ' + p.inv[x] + ' ' + itemName(x, p.inv[x]).toLowerCase()); } });
    if (total && !n) { ex.unshift(bagSub === 'chave' ? 'Nenhum item-chave ainda' : 'Nada nesta divisão'); }
    $('bg-extra').textContent = ex.join(' · ') + '. Toque ou clique num item para ver, equipar ou soltar.'.replace('Toque ou clique', isTouch ? 'Toque' : 'Clique');
  }
  // a bolsa não rola: escolhe quantas colunas fazem todas as casas caberem na altura que sobra, com a maior casa possível
  var bagN = 0;
  function fitBag() {
    var pn = $('pn-bag'), b = $('bg-board'); if (pn.hidden || !pn.clientHeight) { return; }
    Array.prototype.slice.call(b.querySelectorAll('.sell-cell.empty')).forEach(function (e) { b.removeChild(e); });
    var outros = 0;
    Array.prototype.forEach.call(pn.children, function (c) { if (c !== b && !c.hidden) { var cs = getComputedStyle(c); outros += c.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom); } });
    var ps = getComputedStyle(pn), N = Math.max(bagN, SELL_ROWS * SELL_COLS), H = pn.clientHeight - parseFloat(ps.paddingTop) - parseFloat(ps.paddingBottom) - outros - 16, W = pn.clientWidth - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight) - 8, best = -1, bc = SELL_COLS;
    for (var c = SELL_COLS; c <= Math.max(SELL_COLS, N); c++) {
      var r = Math.ceil(N / c), cel = Math.min(84, (W - c - 1) / c, (H - r - 1) / r);
      if (cel > best + 0.5) { best = cel; bc = c; }
    }
    for (var i = bagN; i < Math.ceil(N / bc) * bc; i++) { var e = document.createElement('span'); e.className = 'sell-cell empty'; b.appendChild(e); }
    b.style.setProperty('--bcols', bc); b.style.setProperty('--bcel', Math.max(24, Math.floor(best)) + 'px');
  }
  function renderAttr() {
    var p = st.player, spent = attrSpent(), left = p.pts - spent, ppl = G.player.pointsPerLevel;
    $('at-pts').innerHTML = left ? '<b>' + left + '</b> ponto' + (left === 1 ? '' : 's') + ' para distribuir. Escolha com + e −, e confirme.'
      : p.pts ? 'Todos os pontos escolhidos: confirme para valer.' : 'Sem pontos para distribuir. Cada nível dá ' + ppl + '.';
    if (!G.attributes[atSel]) { atSel = calc.keys(G.attributes)[0]; }
    $('at-list').innerHTML = calc.keys(G.attributes).map(function (id) {
      var A = G.attributes[id], v = p.attr[id] || 0, add = attrAdd[id] || 0;
      return '<li data-at="' + id + '"' + (id === atSel ? ' class="sel"' : '') + '><div class="at-head"><b>' + esc(A.name) + '</b><span class="at-v">' + v + (add ? ' <i>+' + add + '</i>' : '') + '</span>' +
        '<button type="button" data-sub="' + id + '" data-k="sub:' + id + '" aria-label="Tirar um ponto de ' + esc(A.name) + '"' + (add ? '' : ' disabled') + '>−</button>' +
        '<button type="button" data-add="' + id + '" data-k="add:' + id + '" aria-label="Pôr um ponto em ' + esc(A.name) + '"' + (left ? '' : ' disabled') + '>+</button></div>' +
        '<p class="hint">' + esc(A.desc) + '</p>' +
        '<p class="at-eff">' + (v ? 'Agora: ' + esc(attrText(id, v)) : 'Agora: nenhum efeito') + (add ? '<br>Depois: ' + esc(attrText(id, v + add)) : '') + '</p></li>';
    }).join('');
    $('at-undo').disabled = $('at-confirm').disabled = !spent;
    $('at-undo').parentNode.hidden = !p.pts;
    atDesc();
  }
  // tela baixa: a descrição e o efeito ficam numa linha só, a do atributo tocado ou com o foco (o CSS esconde as de cada um)
  var atSel = '';
  function atDesc() {
    var p = st.player, A = G.attributes[atSel], v = p.attr[atSel] || 0, add = attrAdd[atSel] || 0; if (!A) { return; }
    $('at-desc').innerHTML = '<b>' + esc(A.name) + ':</b> ' + esc(A.desc) + ' ' + (v ? 'Agora: ' + esc(attrText(atSel, v)) : 'Agora: nenhum efeito') + (add ? ' · Depois: ' + esc(attrText(atSel, v + add)) : '');
    Array.prototype.forEach.call($('at-list').children, function (li) { li.classList.toggle('sel', li.dataset.at === atSel); });
  }

  // ---------- bolsa: tipo, ordenar e a dica que aparece com o mouse ----------
  // equipamento = o que se veste ou empunha; item-chave = o que o jogo marca com chave:true (missões); o resto são itens
  function bagTipo(k) { var it = G.items[k]; return it.chave ? 'chave' : calc.ehPeca(it) ? 'equip' : 'itens'; }
  var TIPO_ORDEM = { itens: 0, equip: 1, chave: 2 };
  // Ordenar: por tipo (itens, equipamento, itens-chave) e, dentro, por nome (equipamento: antes pela casa onde se veste)
  function ordenaBolsa() {
    var inv = st.player.inv, ks = Object.keys(inv), saved = {};
    function chave(k) { var it = G.items[k]; return it ? [it.noBag ? -1 : TIPO_ORDEM[bagTipo(k)], bagTipo(k) === 'equip' ? it.slot || '' : '', it.name || k] : [-2, '', k]; }
    ks.sort(function (a, b) {
      var x = chave(a), y = chave(b);
      return x[0] - y[0] || x[1].localeCompare(y[1], 'pt-BR') || x[2].localeCompare(y[2], 'pt-BR');
    });
    ks.forEach(function (k) { saved[k] = inv[k]; delete inv[k]; });
    ks.forEach(function (k) { inv[k] = saved[k]; }); // no mesmo objeto, para quem o guardou continuar a vê-lo
    save(); charSig = ''; renderChar(); toast('Bolsa ordenada.');
  }
  var tipEl = null;
  function escondeTip() { if (tipEl) { tipEl.hidden = true; } }
  function mostraTip(k, x, y) {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'tip'; $('app').appendChild(tipEl); }
    var it = G.items[k]; if (!it) { return; }
    tipEl.innerHTML = '<b' + rarStyle(k) + '>' + esc(it.name) + '</b>' + linesHtml(itemLines(k));
    tipEl.hidden = false;
    var r = tipEl.getBoundingClientRect();
    tipEl.style.left = Math.max(4, Math.min(x + 14, window.innerWidth - r.width - 4)) + 'px';
    tipEl.style.top = Math.max(4, Math.min(y + 14, window.innerHeight - r.height - 4)) + 'px';
  }
  function tipItem(el) { // a chave do item sob o mouse: casa do equipamento ou item da bolsa
    if (el.dataset.slot) { return st.player.equip[el.dataset.slot]; }
    return el.dataset.item;
  }

  // ---------- Destino: maestria (carrossel), atributos e linhagem ----------
  function renderDestino() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-dsub]'), function (b) { b.setAttribute('aria-pressed', b.dataset.dsub === destSub ? 'true' : 'false'); });
    $('dt-maestria').hidden = destSub !== 'maestria'; $('dt-attr').hidden = destSub !== 'attr'; $('dt-linhagem').hidden = destSub !== 'linhagem';
    if (destSub === 'maestria') { renderMaestria(); } else if (destSub === 'attr') { renderAttr(); } else { renderLinhagem(); }
  }
  // carrossel infinito: depois da última tela volta à primeira. Cada milagre tem a sua tela (mil); as outras categorias, uma tela cada
  function mestTelas() {
    var T = [];
    G.destino.categorias.forEach(function (c) {
      var mils = c.milagres ? c.milagres.filter(function (id) { return G.milagres.lista[id]; }) : [];
      if (mils.length) { mils.forEach(function (id) { T.push({ c: c, mil: id, nome: G.milagres.lista[id].name }); }); } else { T.push({ c: c, nome: c.nome }); }
    });
    return T;
  }
  // modo desenvolvedor: em cada carta, subir 1 nível daquela classe de arma ou magia (para sentir a progressão)
  function botaoSobe(tipo, id, falta) { return devOn && falta ? '<button type="button" class="mst-dev" data-mst-sobe="' + tipo + ':' + id + '">+1 nível (teste)</button>' : ''; }
  function sobeMaestria(chave) {
    var q = chave.split(':'), p = st.player, m;
    if (q[0] === 'arma') { m = calc.nivelMaestria(world, p, q[1]); p.maestria[q[1]] = (p.maestria[q[1]] || 0) + m.falta; toast(G.weaponClasses[q[1]].name + ': nível ' + calc.nivelMaestria(world, p, q[1]).lv, 1.6); }
    else { m = calc.nivelMagia(world, p, q[1]); p.prof[q[1]] = (p.prof[q[1]] || 0) + m.falta; toast(G.magias.lista[q[1]].name + ': nível ' + calc.nivelMagia(world, p, q[1]).lv, 1.6); }
    charSig = ''; renderChar();
  }
  function mestCorpo(tela) {
    var p = st.player, M = G.maestria, c = tela.c, body;
    if (c.magias) { // magias: a proficiência é de cada magia (p.prof), com a mesma escada da maestria
      body = c.magias.filter(function (id) { return G.magias.lista[id]; }).map(function (id) {
        var m = calc.nivelMagia(world, p, id), ch = calc.chances(G.magias.acerto, calc.proficiencia(world, p, id));
        return '<div class="mst-mag"><h4>' + esc(G.magias.lista[id].name) + '</h4><p class="lv">Nível <b>' + m.lv + '</b> de ' + M.niveis + '</p>' +
          '<div class="bar"><i style="width:' + (m.falta ? Math.min(100, m.tem / (m.tem + m.falta) * 100) : 100) + '%"></i></div>' +
          '<p class="hint">' + (m.falta ? Math.floor(m.tem).toLocaleString('pt-BR') + ' de ' + (m.tem + m.falta).toLocaleString('pt-BR') + ' usos para o próximo nível' : 'Proficiência completa') + '</p>' +
          '<button type="button" class="mst-barra" data-barra="' + id + '" aria-pressed="' + (st.magias.barra.indexOf(id) >= 0) + '">' + (st.magias.barra.indexOf(id) >= 0 ? 'Na barra rápida ✓' : 'Pôr na barra rápida') + '</button>' +
          (calc.sabeMagia(world, p, id) ? '' : '<p class="hint mst-bloq">Ainda não aprendida: compre o nó ' + esc(G.magias.lista[id].name) + ' na Linhagem.</p>') +
          '<ul><li>' + esc('Acerto: ' + pct(ch.cheio) + ' inteira · ' + pct(ch.raspao) + ' fraca (' + pct(G.magias.fraco) + ' do efeito) · ' + pct(ch.erra) + ' falha') + '</li></ul>' +
          botaoSobe('magia', id, m.falta) + '</div>';
      }).join('');
    } else if (tela.mil) { // milagre: sem maestria, só a Fé decide
      var chm = calc.chanceMilagre(world, p);
      body = [tela.mil].map(function (id) {
        var d = G.milagres.lista[id];
        var naBarra = st.magias.barra.indexOf(id) >= 0, sabe = calc.sabeMilagre(world, p, id);
        return '<div class="mst-mag"><p class="hint">' + esc(d.desc) + '</p>' +
          '<button type="button" class="mst-barra" data-barra="' + id + '" aria-pressed="' + naBarra + '">' + (naBarra ? 'Na barra rápida ✓' : 'Pôr na barra rápida') + '</button>' +
          (sabe ? '' : '<p class="hint mst-bloq">Ainda não aprendido: compre o nó ' + esc(d.name) + ' na Linhagem.</p>') +
          '<ul><li>' + esc('Chance: ' + pct(chm) + ' (pela Fé) · sem meio-termo' + (d.tipo === 'apagar' ? ', vezes o multiplicador da criatura e a diferença de nível (mais abaixo de você, mais fácil):' : '')) + '</li>' +
          (d.tipo === 'apagar' ? chancesMilagre(p) : '') + '<li>' + esc('Cada tentativa esgota: espera de ' + d.espera + ' s') + '</li></ul></div>';
      }).join('');
    } else if (c.breve || !G.weaponClasses[c.id]) {
      body = '<div class="breve" aria-hidden="true">?</div><p class="hint">Em breve</p>';
    } else {
      var W = G.weaponClasses[c.id], m = calc.nivelMaestria(world, p, c.id), e = calc.maestria(world, p, c.id), ch = W.acerto ? calc.chances(W.acerto, e) : null, L = [];
      L.push('Ritmo: um ataque a cada ' + num(calc.ritmo(world, p, c.id), 2) + ' s (sem velocidade extra)');
      L.push('Crítico: +' + pctFino(calc.critMaestria(world, p, c.id, false)) + ' (na macro, +' + pctFino(calc.critMaestria(world, p, c.id, true)) + ')');
      L.push('A arma quebra ' + pct(1 - M.corte * e) + ' do que quebraria sem maestria');
      if (ch) { L.push('Acerto: ' + pct(ch.cheio) + ' em cheio · ' + pct(ch.raspao) + ' de raspão (' + pct(W.fraco) + ' do dano) · ' + pct(ch.erra) + ' erra'); }
      body = '<p class="lv">Nível <b>' + m.lv + '</b> de ' + M.niveis + '</p>' +
        '<div class="bar"><i style="width:' + (m.falta ? Math.min(100, m.tem / (m.tem + m.falta) * 100) : 100) + '%"></i></div>' +
        '<p class="hint">' + (m.falta ? Math.floor(m.tem).toLocaleString('pt-BR') + ' de ' + (m.tem + m.falta).toLocaleString('pt-BR') + ' ataques para o próximo nível' : 'Maestria completa') + '</p>' +
        '<ul>' + L.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' + botaoSobe('arma', c.id, m.falta);
    }
    return '<h3>' + esc(tela.nome) + '</h3><div class="fam">' + (tela.mil ? 'Milagre · ' + esc(c.familia) : 'Família: ' + esc(c.familia)) + '</div>' + body;
  }
  // as cartas: a do meio inteira; as vizinhas menores dos dois lados, e as mais distantes agrupadas nas pontas.
  // A carta de fora mostra o conteúdo mas não se mexe nele (inert): tocar nela traz a carta para o meio
  var MST_POS = [[0, 1], [27, 0.8], [39, 0.64], [45, 0.52]];
  function renderMaestria() {
    var T = mestTelas(), n = T.length;
    mestIdx = ((mestIdx % n) + n) % n;
    var box = $('dt-maestria'), palco = box.querySelector('.mst-palco');
    if (!palco || palco.children.length !== n) {
      box.innerHTML = '<div class="mst"><div class="mst-palco"></div><div class="mst-dots"></div></div>';
      palco = box.querySelector('.mst-palco');
      palco.innerHTML = T.map(function () { return '<div class="mst-card"><div class="mst-in"></div></div>'; }).join('');
    }
    T.forEach(function (tela, i) {
      var d = i - mestIdx; if (d > n / 2) { d -= n; } else if (d < -n / 2) { d += n; } // o caminho mais curto: o carrossel não tem fim
      var a = Math.abs(d), q = MST_POS[Math.min(a, 3)], x = q[0] + Math.max(0, a - 3) * 1.6, sc = q[1] - Math.max(0, a - 3) * 0.03;
      var card = palco.children[i], inn = card.firstElementChild;
      card.style.setProperty('--x', (d < 0 ? -x : x)); card.style.setProperty('--s', sc); card.style.zIndex = 20 - a;
      card.classList.toggle('atual', !d); card.classList.toggle('longe', a > 5);
      if (d) { card.dataset.mest = d; card.setAttribute('aria-hidden', 'true'); inn.setAttribute('inert', ''); } else { delete card.dataset.mest; card.removeAttribute('aria-hidden'); inn.removeAttribute('inert'); }
      inn.innerHTML = mestCorpo(tela);
    });
    box.querySelector('.mst-dots').innerHTML = T.map(function (x, i) {
      return '<button type="button" class="mst-dot' + (i === mestIdx ? ' on' : '') + '" data-mest="' + (i - mestIdx) + '" aria-label="' + esc(x.nome) + '"' + (i === mestIdx ? ' aria-current="true"' : '') + '></button>';
    }).join('');
  }
  // ---------- Linhagem: grafo de nós estilo Path of Exile (teste). Arraste para andar, pinça ou roda para o zoom, toque num nó para ver e comprar ----------
  // os nós não mostram a linhagem pela cor: todos dourados, para o jogador pensar no que compra
  var LIN_COR_NO = '#e6c26a', linVis = null, linPtrs = {}, linMoved = false;
  function linL() { return G.destino.linhagem; }
  function linZona(i) { return linL().zonas[i]; }
  function linVB() { // enquadramento: centro e largura, no estado linVis
    if (!linVis) {
      var sv = $('lin-svg'), asp = sv && sv.getBoundingClientRect().height ? sv.getBoundingClientRect().width / sv.getBoundingClientRect().height : 1.8;
      linVis = { cx: 0, cy: 0, w: 780 * Math.max(1, asp) }; // abre perto do centro (o ponto do personagem); o resto se vê arrastando ou com o zoom
    }
    return linVis;
  }
  function linAplicaVB() {
    var svg = $('lin-svg'); if (!svg) { return; }
    var v = linVB(), box = svg.getBoundingClientRect(), h = v.w * (box.height || 360) / (box.width || 640);
    svg.setAttribute('viewBox', (v.cx - v.w / 2).toFixed(1) + ' ' + (v.cy - h / 2).toFixed(1) + ' ' + v.w.toFixed(1) + ' ' + h.toFixed(1));
  }
  function linZoom(f, ox, oy) { // ox, oy: ponto do mundo que fica parado (padrão: o centro da tela)
    var v = linVB(), nw = Math.max(160, Math.min(2600, v.w * f)), k = nw / v.w;
    if (ox === undefined) { ox = v.cx; oy = v.cy; }
    v.cx = ox + (v.cx - ox) * k; v.cy = oy + (v.cy - oy) * k; v.w = nw; linAplicaVB();
  }
  function renderLinhagem() {
    var L = linL(), p = st.player, pts = calc.linhagem.pontos(world, p), svg = '';
    var disp = {}, tem = function (id) { return calc.linhagem.tem(world, p, id); };
    Object.keys(L.nos).forEach(function (id) { disp[id] = !calc.linhagem.pode(world, p, id); });
    svg += '<g class="lin-lig">' + L.liga.map(function (e) {
      var A = L.nos[e[0]], B = L.nos[e[1]], on = tem(e[0]) && tem(e[1]);
      return '<line x1="' + A.x + '" y1="' + A.y + '" x2="' + B.x + '" y2="' + B.y + '"' + (on ? ' class="on"' : '') + '/>';
    }).join('') + '</g><g class="lin-nos">';
    Object.keys(L.nos).forEach(function (id) {
      var n = L.nos[id], r = { s: 13, p: 7, n: 11, k: 15, h: 11 }[n.t], bought = tem(id);
      svg += '<g data-no="' + id + '" class="no ' + n.t + (bought ? ' on' : disp[id] ? ' avail' : '') + (linSel === id ? ' sel' : '') + '" style="--c:' + LIN_COR_NO + '">' +
        '<circle class="hit" cx="' + n.x + '" cy="' + n.y + '" r="' + (r + 8) + '"/>' +
        (n.t === 'h' ? '<polygon class="dot" points="' + [[0, -r], [r, 0], [0, r], [-r, 0]].map(function (q) { return (n.x + q[0]) + ',' + (n.y + q[1]); }).join(' ') + '"/>' // habilidade: losango
          : '<circle class="dot" cx="' + n.x + '" cy="' + n.y + '" r="' + r + '"/>') +
        (n.t === 'k' ? '<circle class="anel" cx="' + n.x + '" cy="' + n.y + '" r="' + (r + 4) + '"/>' : '') + '</g>';
    });
    svg += '</g>';
    $('dt-linhagem').innerHTML = '<div class="lin-topo"><span><b>' + pts.livre + '</b> de ' + pts.total + ' pontos livres' + (pts.gasto ? ' · ' + Object.keys(p.lin).length + ' nós' : '') + '</span>' +
      '<span class="lin-btns"><button type="button" data-linz="0.7" aria-label="Aproximar">+</button><button type="button" data-linz="1.4" aria-label="Afastar">−</button>' +
      '<button type="button" data-linz="c">Centrar</button><button type="button" data-linz="r"' + (pts.gasto ? '' : ' disabled') + '>Devolver tudo</button></span></div>' +
      '<svg id="lin-svg" class="lin-grafo" role="group" aria-label="' + esc(L.nome) + '" preserveAspectRatio="xMidYMid meet">' + svg + '</svg><div id="lin-info"></div>';
    linAplicaVB(); linInfo();
  }
  // a carta da linhagem: a arte (art/cartas/<id>.png, quando houver) ou, por enquanto, o símbolo; def = uma zona, o bobo ou null (indefinida)
  function linCarta(def) {
    var c = def ? def.carta : { lema: 'O caminho ainda não disse quem você é', simbolo: '?' }; // indefinida: sem número nem nome, a linha de baixo já diz
    return '<div class="lin-carta">' + (c.arte ? '<img class="arte" src="' + esc(c.arte) + '" alt="">' : '<div class="arte simb" aria-hidden="true">' + c.simbolo + '</div>') +
      (c.num ? '<div class="num">' + esc(c.num) + '</div>' : '') + (c.nome ? '<b>' + esc(c.nome) + '</b>' : '') + '<small>' + esc(c.lema) + '</small></div>';
  }
  function linInfo() {
    var L = linL(), p = st.player, box = $('lin-info'); if (!box) { return; }
    var af = calc.linhagem.afinidade(world, p), def = af.zona === null ? null : af.zona < 0 ? L.bobo : linZona(af.zona);
    var A = L.afinidade || { nos: 5 };
    var nome = '<p class="lin-nome">Linhagem: <b>' + (def ? esc(def.nome) : 'indefinida') + '</b>' +
      (af.falta ? '<small>' + af.nos + ' de ' + A.nos + ' nós: ela aparece com ' + A.nos + '</small>' : '') + '</p>';
    var desc, acao = '';
    if (!linSel || !L.nos[linSel]) {
      var b = calc.linhagem.bonus(world, p), ks = Object.keys(b);
      desc = '<p class="hint">Toque num nó aceso (com anel) para ver e comprar. ' + (isTouch ? 'Arraste para andar, pinça para o zoom.' : 'Arraste para andar, roda do mouse para o zoom.') + '</p>' +
        (ks.length ? '<p class="lin-soma"><b>Bônus da linhagem:</b> ' + ks.map(function (e) { return esc(effText(e, b[e])); }).join(' · ') + '</p>' : '');
    } else {
      var n = L.nos[linSel], bought = p.lin[linSel] !== undefined, why = calc.linhagem.pode(world, p, linSel), custo = calc.linhagem.custo(world, p, linSel);
      var tipo = { s: 'O seu ponto', p: 'Nó menor', n: 'Nó notável', k: 'Pedra-chave', h: 'Habilidade' }[n.t], efs = Object.keys(n.ef || {}).map(function (e) { return '<li>' + esc(effText(e, n.ef[e])) + '</li>'; }).join('');
      desc = '<b>' + esc(n.n || (n.ef ? Object.keys(n.ef).map(function (e) { return effText(e, n.ef[e]); })[0] : 'Nó')) + '</b>' +
        '<small>' + tipo + '</small>' + // a linhagem do nó não aparece: o jogador descobre pelo que compra
        (n.d ? '<p class="lin-hab">' + esc(n.d) + '</p>' : '') + // habilidade: só a descrição, o efeito vem depois
        (n.milagre && G.milagres && G.milagres.lista[n.milagre] ? '<p class="hint">' + (bought ? 'Milagre aprendido: está na barra de magias.' : 'Comprar libera este milagre na barra de magias.') + '</p>' : '') +
        (n.magia && G.magias.lista[n.magia] ? '<p class="hint">' + (bought ? 'Magia aprendida: está na barra de magias.' : 'Comprar libera esta magia na barra de magias.') + '</p>' : '') +
        (efs ? '<ul class="pop-lines">' + efs + '</ul>' : n.t === 'h' ? '' : '<p class="hint">' + (n.t === 's' ? 'Todo personagem começa aqui: compre para fora, encostando no que já tem.' : 'Sem efeito.') + '</p>') +
        (n.t === 's' ? '' : '<p class="hint">' + (bought ? 'Comprado (pagou ' + p.lin[linSel] + ').' : why || 'Custa ' + custo + (custo === 1 ? ' ponto.' : ' pontos.')) + '</p>');
      acao = n.t === 's' ? '' : (bought ? '<button type="button" data-lin="devolve"' + (calc.linhagem.podeDevolver(world, p, linSel) ? '' : ' disabled') + '>Devolver</button>' + (calc.linhagem.podeDevolver(world, p, linSel) ? '' : ' <span class="hint">Outros nós dependem dele.</span>') :
          '<button type="button" class="main" data-lin="compra"' + (why ? ' disabled' : '') + '>Comprar</button>');
    }
    box.innerHTML = linCarta(def) + nome + '<div class="lin-txt">' + desc + '</div>' + (acao ? '<div class="lin-acao">' + acao + '</div>' : ''); // o botão fica fora da parte que rola
  }
  function linAcao(a) {
    var p = st.player, ok = false;
    if (a === 'compra') { ok = calc.linhagem.compra(world, p, linSel); } else if (a === 'devolve') { ok = calc.linhagem.devolve(world, p, linSel); }
    if (ok) { save(); } charSig = ''; renderChar();
  }
  function bindLinhagem() {
    var dl = $('dt-linhagem'), tap = null;
    dl.addEventListener('click', function (e) {
      var z = e.target.closest('[data-linz]'), a = e.target.closest('[data-lin]');
      if (a) { linAcao(a.dataset.lin); return; }
      if (!z) { return; }
      if (z.dataset.linz === 'c') { linVis = null; linAplicaVB(); } else if (z.dataset.linz === 'r') { calc.linhagem.zera(st.player); linSel = null; save(); charSig = ''; renderChar(); } else { linZoom(+z.dataset.linz); }
    });
    // arrastar e pinça (ponteiros) no grafo; toque curto num nó = escolher o nó
    dl.addEventListener('pointerdown', function (e) {
      if (!e.target.closest('#lin-svg')) { return; }
      linPtrs[e.pointerId] = { x: e.clientX, y: e.clientY }; linMoved = false; tap = e.target.closest('[data-no]');
      if (Object.keys(linPtrs).length > 1) { linMoved = true; }
      try { $('lin-svg').setPointerCapture(e.pointerId); } catch (err) { /* sem captura: o arrasto só para ao sair do grafo */ }
    });
    dl.addEventListener('pointermove', function (e) {
      var q = linPtrs[e.pointerId]; if (!q) { return; }
      var svg = $('lin-svg'), box = svg.getBoundingClientRect(), v = linVB(), k = v.w / box.width, ids = Object.keys(linPtrs);
      if (ids.length >= 2) {
        var o = linPtrs[ids[0] === String(e.pointerId) ? ids[1] : ids[0]], d0 = Math.hypot(q.x - o.x, q.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (d0 > 8 && d1 > 8) { linZoom(d0 / d1); }
      } else {
        var dx = e.clientX - q.x, dy = e.clientY - q.y;
        if (!linMoved && Math.hypot(dx, dy) < 6) { return; }
        linMoved = true; v.cx -= dx * k; v.cy -= dy * k; linAplicaVB();
      }
      q.x = e.clientX; q.y = e.clientY;
    });
    function fim(e) {
      if (!linPtrs[e.pointerId]) { return; }
      delete linPtrs[e.pointerId];
      if (!linMoved && tap && e.type === 'pointerup') { linSel = tap.dataset.no; charSig = ''; renderChar(); }
      tap = null;
    }
    dl.addEventListener('pointerup', fim); dl.addEventListener('pointercancel', fim);
    dl.addEventListener('wheel', function (e) {
      var svg = $('lin-svg'); if (!svg || !e.target.closest('#lin-svg')) { return; }
      e.preventDefault();
      var box = svg.getBoundingClientRect(), v = linVB(), h = v.w * box.height / box.width;
      linZoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, v.cx - v.w / 2 + (e.clientX - box.left) / box.width * v.w, v.cy - h / 2 + (e.clientY - box.top) / box.height * h);
    }, { passive: false });
  }
  function attrStep(id, d) {
    var p = st.player, cur = attrAdd[id] || 0;
    if (d > 0 && attrSpent() >= p.pts) { return; }
    cur = Math.max(0, cur + d); if (cur) { attrAdd[id] = cur; } else { delete attrAdd[id]; }
    renderChar();
  }
  function attrConfirm() {
    var n = attrSpent();
    if (n && sim.spend(st, attrAdd)) { attrAdd = {}; save(); handleEvents(); toast(n + ' ponto' + (n === 1 ? '' : 's') + ' distribuído' + (n === 1 ? '' : 's') + '.'); }
    renderChar();
    if (document.activeElement === document.body || !document.activeElement || document.activeElement.disabled) { $('tab-attr').focus(); }
  }

  // ---------- janela por cima (casa do equipamento, item da bolsa, compra) ----------
  // a mesma moldura do submenu de venda; o controle a enxerga pela mesma porta (ctrlApi.sell)
  var pop = null;
  function svgIcon(body) { return '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">' + body + '</svg>'; }
  function popHead(icon, title, sub, cor) {
    return '<div class="sell-id"><span class="ic">' + icon + '</span><span class="nm"><b' + (cor ? ' style="color:' + cor + '"' : '') + '>' + esc(title) + '</b><small>' + esc(sub) + '</small></span>' +
      '<button type="button" class="x" data-x>Fechar</button></div>';
  }
  function openPop(label, inner) {
    closePop(true);
    var back = document.createElement('div'), downOut = false, from = document.activeElement;
    back.className = 'sell-back';
    back.innerHTML = '<div class="sell-pop" role="dialog" tabindex="-1" aria-label="' + esc(label) + '">' + inner + '<p class="sell-note" data-msg hidden></p></div>';
    back.onpointerdown = function (e) { downOut = e.target === back; };
    back.onclick = function (e) { if (e.target === back && downOut) { closePop(); } };
    $('app').appendChild(back);
    pop = { back: back, pop: back.firstChild, key: from && from.dataset ? from.dataset.k : null };
    back.querySelector('[data-x]').onclick = function () { closePop(); };
    pop.pop.focus();
    return pop;
  }
  function popMsg(t) { var m = pop && pop.pop.querySelector('[data-msg]'); if (m) { m.textContent = t; m.hidden = !t; } }
  function closePop(noFocus) {
    var P = pop; if (!P) { return; }
    pop = null; P.back.parentNode.removeChild(P.back);
    var el = !noFocus && P.key && document.querySelector('[data-k="' + P.key + '"]');
    if (el && !el.disabled) { el.focus(); }
  }
  function gearDone(msg) { save(); handleEvents(); charSig = ''; closePop(); renderChar(); if (msg) { toast(msg, 3); } }
  // casa do equipamento: o que está nela e o que da bolsa serve
  function openSlot(sl) {
    var p = st.player, D = G.equipSlots[sl], k = p.equip[sl], it = k && G.items[k], wc = p.equip.arma && G.items[p.equip.arma].class;
    var fits = Object.keys(p.inv).filter(function (x) { var d = G.items[x]; return d && d.slot === D.type && p.inv[x] > 0 && x !== k; });
    var sellers = npcsWith('shop', function (x) { return G.items[x].slot === D.type; });
    var html = popHead(it ? itemIcon(k) : slotIcon(sl), it ? it.name : D.name, it ? D.name + (it.stack ? ' · ' + (p.inv[k] || 0) + ' na aljava' : '') : 'Casa vazia', it ? corRar(k) : '');
    if (it) { html += linesHtml(itemLines(k)) + '<button type="button" data-un>Tirar</button>'; }
    if (D.only && wc !== D.only) { html += '<p class="sell-note">Esta casa só vale com ' + esc(G.weaponClasses[D.only].name.toLowerCase()) + ' na mão.</p>'; }
    if (fits.length) {
      html += '<h3>Da bolsa</h3>' + fits.map(function (x) {
        return '<button type="button" class="pop-item" data-eq="' + x + '">' + itemIcon(x) + '<span><b' + rarStyle(x) + '>' + esc(G.items[x].name) + (G.items[x].stack ? ' · ' + p.inv[x] : '') + '</b><small>' + esc(itemLines(x)[0] || '') + '</small></span></button>';
      }).join('');
    } else {
      html += '<p class="hint">' + (sellers.length ? 'Nada na bolsa serve aqui. Quem vende: ' + esc(sellers.join(', ')) + '.' : 'Ainda não existe nada para esta casa.') + '</p>';
    }
    var P = openPop(D.name, html);
    var un = P.pop.querySelector('[data-un]');
    if (un) { un.onclick = function () { var m = sim.unequip(st, sl); if (p.equip[sl]) { popMsg(m); } else { gearDone(m); } }; }
    Array.prototype.forEach.call(P.pop.querySelectorAll('[data-eq]'), function (b) { b.onclick = function () { gearDone(sim.equip(st, b.dataset.eq, sl)); }; });
  }
  // item da bolsa: o que é, para que serve, quem compra; equipar se for de vestir
  function openBagItem(k) {
    var p = st.player, it = G.items[k], res = Math.min(p.inv[k] || 0, sim.reserved(st, k)), slot = it.slot && !it.stack ? sim.slotFor(st, k) : null;
    var buyers = Object.keys(G.npcs).filter(function (id) { return G.npcs[id].services.some(function (s) { return s.type === 'sell' && s.items.indexOf(it.base || k) >= 0; }); });
    var html = popHead(itemIcon(k), it.name, (p.inv[k] || 0) + ' na bolsa' + (res ? ' · ' + res + ' para missão' : ''), corRar(k)) +
      linesHtml(itemLines(k, true)) + (slot ? atributosHtml(k, p.equip[slot]) : '');
    if (buyers.length) { html += '<p class="hint">Quem compra: ' + esc(buyers.map(function (id) { return G.npcs[id].name; }).join(', ')) + ' (' + coins(calc.sellPrice(world, p, k, 1)) + ' cada).</p>'; }
    if (slot) {
      var cur = p.equip[slot];
      html += '<button type="button" class="main" data-eq>Equipar' + (cur ? ' no lugar de ' + esc(G.items[cur].name.toLowerCase()) : '') + '</button>';
    }
    if (it.afia || (it.base && G.items[it.base] && G.items[it.base].afia)) { html += '<button type="button" class="main" data-afia>Afiar a arma da mão</button>'; }
    // soltar no chão: com mais de um, a mesma barra de quantidade da compra
    var tem = p.inv[k] || 0, min = Math.round(((G.saque && G.saque.dura) || 300) / 60);
    html += '<h3>Soltar no chão</h3>';
    if (tem > 1) {
      html += '<div class="sell-qty"><input type="range" min="1" max="' + tem + '" step="1" value="' + tem + '" aria-label="Quantos soltar">' +
        '<input type="text" class="num" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Quantos soltar" value="' + tem + '"><small>de ' + tem + '</small></div>';
    }
    html += '<p class="hint">Fica no chão, à sua frente, por ' + min + ' minuto' + (min === 1 ? '' : 's') + '; dá para pegar de volta.' +
      (res ? ' ' + res + ' ' + (res === 1 ? 'é' : 'são') + ' para missão.' : '') + '</p><button type="button" data-drop></button>';
    var P = openPop(it.name, html), b = P.pop.querySelector('[data-eq]'), q = function (sel) { return P.pop.querySelector(sel); };
    if (b) { b.onclick = function () { gearDone(sim.equip(st, k, slot)); }; }
    var af = q('[data-afia]'); if (af) { af.onclick = function () { gearDone(sim.afia(st, k)); }; }
    var nd = tem, range = q('[type=range]'), box = q('.num'), drop = q('[data-drop]');
    function paintDrop() {
      drop.textContent = 'Soltar ' + nd + ' ' + itemName(k, nd).toLowerCase();
      if (range) { range.value = nd; range.style.setProperty('--p', (tem > 1 ? (nd - 1) / (tem - 1) * 100 : 100) + '%'); if (box.value !== String(nd) && document.activeElement !== box) { box.value = nd; } }
    }
    function setDrop(v) { nd = Math.max(1, Math.min(tem, v || 1)); paintDrop(); }
    if (range) {
      range.oninput = function () { setDrop(+range.value); };
      box.oninput = function () { var d = box.value.replace(/\D/g, ''); if (d) { setDrop(parseInt(d, 10)); } };
      box.onblur = function () { box.value = nd; };
      box.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); drop.focus(); } };
    }
    drop.onclick = function () { gearDone(sim.solta(st, k, nd)); };
    paintDrop();
  }
  // loja: comprar um item (feixe de flechas com quantidade) e, se for de vestir, já equipar
  function lotOf(s, k) { return (s.lots && s.lots[k]) || 1; }
  function openBuy(id, s, k) {
    var p = st.player, it = G.items[k], lot = lotOf(s, k), unit = calc.buyPrice(world, p, k, lot), slot = it.slot && !it.stack ? sim.slotFor(st, k) : null;
    var noEstoque = s.items.indexOf(k) < 0 ? (sim.estoque(st, s).itens[k] || 0) : 20; // do estoque: só o que a loja tem
    var max = Math.max(1, Math.min(noEstoque, 20, Math.floor((p.inv.moeda || 0) / unit))), cur = slot && p.equip[slot];
    var html = popHead(itemIcon(k), it.name, coins(unit) + (lot > 1 ? ' o feixe de ' + lot : '')) + linesHtml(itemLines(k));
    if (cur) { html += '<p class="hint">Hoje em ' + esc(G.equipSlots[slot].name.toLowerCase()) + ': ' + esc(G.items[cur].name) + (itemLines(cur)[0] ? ' (' + esc(itemLines(cur)[0]) + ')' : '') + '.</p>'; }
    if (lot > 1) {
      html += '<div class="sell-qty"><input type="range" min="1" max="' + max + '" step="1" value="1" aria-label="Feixes"' + (max < 2 ? ' disabled' : '') + '>' +
        '<input type="text" class="num" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Feixes" value="1"><small>de ' + max + '</small></div>';
    }
    html += '<button type="button" class="main" data-buy></button>' + (slot ? '<button type="button" data-buyeq>Comprar e equipar</button>' : '');
    var P = openPop('Comprar ' + it.name.toLowerCase(), html), n = 1, q = function (sel) { return P.pop.querySelector(sel); };
    var range = q('[type=range]'), box = q('.num'), ok = q('[data-buy]'), eq = q('[data-buyeq]');
    function paint() {
      var cost = calc.buyPrice(world, p, k, lot * n), poor = (p.inv.moeda || 0) < cost;
      ok.textContent = 'Comprar' + (lot > 1 ? ' ' + n * lot + ' ' + itemName(k, 2).toLowerCase() : '') + ' por ' + cost;
      ok.disabled = poor; if (eq) { eq.disabled = poor; }
      popMsg(poor ? 'Moedas insuficientes: você tem ' + (p.inv.moeda || 0) + '.' : '');
      if (range) { range.value = n; range.style.setProperty('--p', (max > 1 ? (n - 1) / (max - 1) * 100 : 100) + '%'); if (box.value !== String(n) && document.activeElement !== box) { box.value = n; } }
    }
    function set(v) { n = Math.max(1, Math.min(max, v || 1)); paint(); }
    if (range) {
      range.oninput = function () { set(+range.value); };
      box.oninput = function () { var d = box.value.replace(/\D/g, ''); if (d) { set(parseInt(d, 10)); } };
      box.onblur = function () { box.value = n; };
      box.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); ok.focus(); } };
    }
    function buy(equip) { var m = sim.service(st, id, s, { item: k, n: n, equip: equip }); save(); handleEvents(); npcDone(id, m); closePop(); }
    ok.onclick = function () { buy(false); };
    if (eq) { eq.onclick = function () { buy(true); }; }
    paint();
  }
  function shopBox(id, s) {
    var p = st.player, wrap = document.createElement('div'), board = document.createElement('div');
    wrap.className = 'sell'; board.className = 'sell-board';
    wrap.innerHTML = '<div class="sell-top"><h3>Comprar</h3><span>Moedas: ' + (p.inv.moeda || 0) + '</span></div>';
    var V = sim.vitrine(st, s); // consumíveis, e o estoque do dia (fixos, rotativos, únicos)
    V.forEach(function (o) {
      var k = o.item, it = G.items[k], lot = lotOf(s, k), price = calc.buyPrice(world, p, k, lot), b = document.createElement('button');
      b.type = 'button'; b.className = 'sell-cell' + ((p.inv.moeda || 0) >= price ? '' : ' off') + (corRar(k) ? ' rar' : ''); b.dataset.k = 'buy:' + k;
      if (corRar(k)) { b.style.setProperty('--rar', corRar(k)); }
      b.title = it.name + ' · ' + coins(price) + (o.n ? ' · ' + o.n + ' em estoque' : '');
      b.setAttribute('aria-label', 'Comprar ' + it.name + (lot > 1 ? ', feixe de ' + lot : '') + ': ' + coins(price));
      b.innerHTML = itemIcon(k) + '<span class="n price">' + price + '</span>' + (lot > 1 ? '<span class="lot">×' + lot + '</span>' : o.n > 1 ? '<span class="lot">' + o.n + '</span>' : '');
      b.onclick = function () { openBuy(id, s, k); };
      board.appendChild(b);
    });
    for (var i = V.length; i < Math.ceil(V.length / SELL_COLS) * SELL_COLS; i++) { var e = document.createElement('span'); e.className = 'sell-cell empty'; board.appendChild(e); }
    wrap.appendChild(board);
    return wrap;
  }

  function drinkPotion() {
    var p = st.player, msg;
    if (sim.drink(st)) { msg = 'Bebeu uma poção (+' + calc.potionHeal(world, p) + ' de vida).'; }
    else if (!(p.inv.pocao > 0)) { msg = 'Sem poções. O Padre vende.'; }
    else if (p.hp >= calc.maxHp(world, p)) { msg = 'A vida já está cheia.'; }
    else { msg = 'Agora não: espere um instante.'; }
    handleEvents();
    if (openWin === 'w-char') { $('iv-res').textContent = msg; renderChar(); } else { toast(msg); }
  }
  function setStance(id) {
    var p = st.player; p.stance = id || (p.stance === 'ofensiva' ? 'defensiva' : 'ofensiva');
    if (openWin === 'w-char') { renderChar(); $('iv-res').textContent = ''; }
    else { toast('Postura ' + G.stances[p.stance].name.toLowerCase() + '.'); }
  }

  function qty(n, k) { var it = G.items[k]; return n + ' ' + (n === 1 ? it.name : (it.plural || it.name)).toLowerCase(); }
  function fill(t) { return String(t).replace(/\{nome\}/g, st.player.name); }

  // ---------- conversa: árvore de diálogo, missões e serviços ----------
  function openNpc(id) {
    show('w-npc'); npcOpen = id;
    $('npc-name').textContent = G.npcs[id].name; $('npc-res').textContent = ''; $('npc-rosto').hidden = true; // objeto: sem rosto
    talk(id);
  }
  function setTalk(text, opts, prog) {
    guardClicks();
    $('npc-text').textContent = fill(text);
    var pr = $('npc-prog'); pr.hidden = !prog; pr.textContent = prog || '';
    var box = $('npc-opts'); box.innerHTML = '';
    (opts || []).forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.className = o.cls || 'opt'; b.textContent = fill(o.text);
      b.onclick = o.fn; box.appendChild(b);
    });
  }
  // ---------- missões diárias: reinício, quadro de avisos e baú ----------
  function dailyOffset() { return (G.daily.resetHour * 60 + G.daily.resetMinute) * 60000; }
  function dayKey(off) { var d = new Date(clockNow() - off); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function nextAt(h, m) {
    var n = new Date(clockNow()); n.setHours(h, m, 0, 0);
    if (n.getTime() <= clockNow()) { n.setDate(n.getDate() + 1); }
    return n.getTime();
  }
  function nextReset() { return nextAt(G.daily.resetHour, G.daily.resetMinute); }
  // dois horários: à meia-noite paga as entregas incompletas; no reinício as missões renovam
  function dailyTick() {
    if (clockNow() < dailyNext && dailyNext - clockNow() <= 86400000) { return; } // mais de um dia à frente: o relógio voltou
    dailyNext = Math.min(nextAt(0, 0), nextReset());
    var paid = sim.dailySettle(st, dayKey(0)), fresh = sim.dailyCheck(st, dayKey(dailyOffset()));
    if (paid || fresh) { handleEvents(); save(); if (npcOpen && G.npcs[npcOpen] && G.npcs[npcOpen].daily) { talk(npcOpen); } }
  }
  function dailyLeftText() {
    var m = Math.ceil((nextReset() - clockNow()) / 60000), h = Math.floor(m / 60);
    return 'Novas missões em ' + (h ? h + ' h ' : '') + (m % 60) + ' min.';
  }
  function dailyBoard() { return world.props.filter(function (o) { return o.npc === 'quadro'; })[0]; }
  function dailyOpen() { return Object.keys(G.daily.quests).some(function (q) { return sim.dailyState(st, q) === 'available'; }); }
  function dailyProg(id) { var Q = G.daily.quests[id]; return G.items[Q.item].name.toLowerCase() + ' ' + sim.dailyGot(st, id) + '/' + Q.n; }
  function dailyTalk(id) {
    var D = G.daily, ids = Object.keys(D.quests), act = sim.dailyActive(st);
    var state = function (q) { return sim.dailyState(st, q); };
    if (G.npcs[id].daily === 'bau') {
      if (ids.every(function (q) { return state(q) === 'done'; })) { setTalk(D.textos.completo); }
      else if (!act.length) { setTalk(D.textos.verificar); }
      else { setTalk(D.textos.entrega, [], act.map(dailyProg).join(' · ')); }
      return;
    }
    setTalk(D.textos.quadro, ids.map(function (q) {
      var s = state(q), tag = s === 'active' ? ' · ' + dailyProg(q) : s === 'done' ? ' · concluída' : s === 'closed' ? ' · encerrada' : '';
      return { text: D.quests[q].title + tag, fn: function () { dailyShow(id, q); } };
    }), dailyLeftText());
  }
  function dailyShow(id, q) {
    var Q = G.daily.quests[q], r = sim.dailyReward(q, 0, st), s = sim.dailyState(st, q), back = { text: 'Voltar', fn: function () { dailyTalk(id); } };
    setTalk(Q.text, s === 'available' ? [{ text: 'Aceitar: ' + Q.title, cls: 'main', fn: function () { sim.dailyAccept(st, q); handleEvents(); save(); avisoMissao(Q.title); dailyTalk(id); } }, back] : [back],
      s === 'active' ? 'Missão: ' + Q.title + ' · ' + dailyProg(q) : s === 'done' ? 'Concluída hoje.' : s === 'closed' ? 'Encerrada até o reinício.' :
      'Recompensa: ' + r.moedas + ' moedas, ' + r.xp + ' XP e ' + r.rp + ' rp.');
  }
  // ---------- gente: menu Conversar / Negociar / Fechar ----------
  // o protagonista é da vila e não ataca os moradores: a opção Atacar saiu do jogo (ver LORE.md, "O protagonista")
  // vale para os NPCs parados e para os moradores que andam, pelo id; o quadro e o baú são objetos e abrem direto (openNpc)
  function persona(id) { return G.pessoas[id] || {}; }
  // falas em rodízio: cada pessoa (e cada assunto dela) diz a fala 1, depois a 2, e volta à 1. O contador fica no save
  function alterna(chave, l, alt) {
    if (!l || !l.length) { return alt || ''; }
    var R = st.falas = st.falas || {}, k = R[chave] || 0;
    R[chave] = (k + 1) % l.length;
    return l[k % l.length];
  }
  function personName(id) { return world.personById[id].name; }
  function personPos(id) {
    var q = world.personById[id]; if (!q) { return null; }
    if (q.fixed) { return q; }
    var a = view.amb[id]; return a ? { x: a.o.pos[0], z: a.o.pos[2] } : null;
  }
  function hasTrade(id) {
    var def = G.npcs[id];
    return !!(def && world.personById[id].fixed && def.services.some(function (s) { return /^(shop|sell|buy|heal)$/.test(s.type); }));
  }
  // tem missão ou conversa nova para dar ('!') ou missão pronta para entregar ('?')
  function pending(id) {
    var def = G.npcs[id], dlg = def && def.dialogue && G.dialogues[def.dialogue], q = def && sim.npcQuest(st, id);
    if (dlg && !st.flags[dlg.flag]) { return '!'; }
    return q && q.state === 'available' ? '!' : q && q.state === 'ready' ? '?' : '';
  }
  function openPerson(id) {
    show('w-npc'); npcOpen = id;
    if (!world.personById[id].fixed) { view.segura(id); } // quem anda para e espera a conversa acabar
    $('npc-name').textContent = personName(id);
    var ro = $('npc-rosto'), img = view.retrato(id); ro.hidden = !img; if (img) { ro.src = img; } // a cabeça de quem fala
    personMenu(id);
  }
  function personMenu(id, said) {
    $('npc-acts').innerHTML = ''; sellShown = null; $('npc-res').textContent = '';
    var mk = pending(id), opts = [];
    opts.push({ text: 'Conversar' + (mk === '!' ? ' (!)' : mk === '?' ? ' (?)' : ''), fn: function () { talk(id); } });
    if (hasTrade(id)) { opts.push({ text: 'Negociar', fn: function () { negotiate(id); } }); }
    opts.push({ text: 'Fechar', fn: hide });
    setTalk(said || alterna('ola:' + id, persona(id).ola, (G.npcs[id] && G.npcs[id].idle) || 'Bom dia.'), opts);
  }
  function backTo(id) { return { text: 'Voltar', fn: function () { personMenu(id); } }; }
  // Negociar: a loja e os serviços de sempre, abaixo da fala
  function negotiate(id) {
    var def = G.npcs[id];
    setTalk(def.idle || alterna('ola:' + id, persona(id).ola), [backTo(id)]);
    renderNpcActs(id);
  }
  // assuntos: cada pergunta tira uma das respostas, e as perguntas continuam ali
  function topics(id, text) {
    var T = persona(id).temas || [];
    setTalk(text, T.map(function (t, i) { return { text: t.p, fn: function () { topics(id, alterna('tema:' + id + ':' + i, t.r)); } }; }).concat([backTo(id)]));
  }
  // Conversar: primeiro a conversa marcada (Anselmo), depois a missão, e por fim os assuntos de cada um
  function talk(id, said) {
    var def = G.npcs[id], dlg = def && def.dialogue && G.dialogues[def.dialogue];
    if (def && def.daily) { dailyTalk(id); renderNpcActs(id); return; }
    $('npc-acts').innerHTML = ''; sellShown = null;
    if (dlg && !st.flags[dlg.flag]) { dialogueNode(id, dlg, dlg.start); return; }
    var q = def && sim.npcQuest(st, id), back = backTo(id);
    if (said) { setTalk(said, [back]); }
    else if (q && q.state === 'available') {
      var Q = G.quests[q.id];
      setTalk(Q.offer, [
        { text: 'Aceitar: ' + Q.title, fn: function () { sim.acceptQuest(st, q.id); handleEvents(); save(); avisoMissao(Q.title); talk(id, Q.active); } },
        { text: 'Agora não', fn: function () { personMenu(id); } }
      ]);
    } else if (q && q.state === 'ready') {
      var R = G.quests[q.id];
      setTalk(R.active, [{ text: 'Entregar ' + objText(q.id, true), cls: 'main', fn: function () {
        sim.turnInQuest(st, q.id); handleEvents(); save(); talk(id, R.done + rewardText(R));
      } }, back], progText(q.id));
    } else if (q && q.state === 'active') {
      setTalk(G.quests[q.id].active, [back], progText(q.id));
    } else { topics(id, (def && def.after) || alterna('ola:' + id, persona(id).ola, (def && def.idle) || '')); }
  }
  function dialogueNode(id, dlg, nodeId) {
    var node = dlg.nodes[nodeId];
    setTalk(node.text, node.options.map(function (o) {
      return { text: o.text, fn: function () {
        if (o.next) { dialogueNode(id, dlg, o.next); return; }
        if (o.end) { st.flags[dlg.flag] = true; save(); hide(); }
      } };
    }));
  }
  function objText(qid, plain) {
    return G.quests[qid].objectives.map(function (o) {
      var name = o.type === 'collect' ? G.items[o.item].name.toLowerCase() : G.monsters[o.target].name.toLowerCase();
      if (plain) { return o.type === 'collect' ? qty(o.n, o.item) : o.n + ' ' + name; }
      return name + ' ' + sim.objProgress(st, qid, o) + '/' + o.n;
    }).join(', ');
  }
  function progText(qid) { return 'Missão: ' + G.quests[qid].title + ' · ' + objText(qid); }
  function rewardText(Q) {
    var r = Q.reward || {}, parts = [];
    for (var k in (r.items || {})) { parts.push(qty(r.items[k], k)); }
    if (r.xp) { parts.push(Math.round(r.xp * calc.stats(world, st.player).xp) + ' de experiência'); }
    return parts.length ? ' (Recebeu ' + parts.join(', ') + '.)' : '';
  }
  // a escolha de recolher a lista vale para este navegador, como os controles; fora do save
  var QUESTS_KEY = 'zg-vila-missoes', questsClosed = true;
  // a lista começa fechada (o aviso de missão nova já mostra o objetivo); abre quando o jogador abrir, e lembra
  try { questsClosed = localStorage.getItem(QUESTS_KEY) !== '0'; } catch (e) { /* sem armazenamento: começa fechada */ }
  function toggleQuests() {
    questsClosed = !questsClosed;
    try { localStorage.setItem(QUESTS_KEY, questsClosed ? '1' : '0'); } catch (e) { /* sem armazenamento: vale até fechar */ }
    renderQuests();
  }
  // ---------- missões: a lista, a descrição e o rastreio ----------
  // ids: 'camp' (a campanha), 'q:<id>' (missão de um morador, game.json → quests), 'd:<id>' (missão do quadro, daily).
  // st.rastreio: a missão que a seta e o mapa seguem. undefined = a primeira da lista (a campanha vem antes);
  // null = nenhuma (o jogador desligou); um id que acabou volta para a primeira
  function breve(t) { // a descrição curta: as primeiras frases, até uns 170 caracteres
    var F = String(t || '').match(/[^.!?]+[.!?]+/g) || [String(t || '')], out = '';
    for (var i = 0; i < F.length && (out + F[i]).length <= 170; i++) { out += F[i]; }
    return (out || F[0]).trim();
  }
  function missoesAtivas() {
    var L = [], cm = camp.missao();
    if (cm) {
      var D = G.campanha.missoesDesc || {}, k = Object.keys(G.campanha.missoes).filter(function (n) { return G.campanha.missoes[n] === cm.t; })[0];
      L.push({ id: 'camp', cls: 'active camp', t: cm.t, p: cm.p || '', desc: (k && D[k]) || '' });
    }
    sim.dailyActive(st).forEach(function (id) {
      var Q = G.daily.quests[id];
      L.push({ id: 'd:' + id, cls: 'active', t: Q.title, p: dailyProg(id), desc: breve(Q.text) });
    });
    Object.keys(st.quests).forEach(function (id) {
      var s = sim.questState(st, id); if (s !== 'active' && s !== 'ready') { return; }
      var Q = G.quests[id];
      L.push({ id: 'q:' + id, cls: s, t: Q.title, p: s === 'ready' ? 'entregar a ' + G.npcs[Q.giver].name : objText(id), desc: breve(Q.offer) });
    });
    return L;
  }
  function rastreada(L) {
    if (st.rastreio === null) { return null; }
    L = L || missoesAtivas();
    if (st.rastreio && L.some(function (m) { return m.id === st.rastreio; })) { return st.rastreio; }
    return L.length ? L[0].id : null;
  }
  // onde fica o que a missão pede agora: o objetivo da cena (campanha); quem deu a missão, se já dá para entregar; a fonte
  // mais perto do que falta (árvore, veio, bicho); o baú do quadro quando o material do celeiro já está na bolsa
  function fonteDe(item) {
    var p = st.player, best = null, bd = 1e9;
    function ve(x, z) { var d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; best = { x: x, z: z, y: 1.2 }; } }
    function solta(D) { return (D || []).some(function (q) { return q.item === item; }); }
    world.nodes.forEach(function (n) { var N = G.nodes[n.kind]; if (N && solta(N.drops) && st.nodes[n.id] && st.nodes[n.id].alive) { ve(n.x, n.z); } });
    st.mobs.forEach(function (m) { var M = G.monsters[m.kind]; if (m.alive && M && solta(M.drops)) { ve(m.x, m.z); } });
    return best;
  }
  function alvoMissao(id) {
    if (id === 'camp') { return camp.objetivo(); }
    var p = st.player, k = id.slice(2), q = null;
    if (id.charAt(0) === 'd') {
      var D = G.daily.quests[k], quadro = dailyBoard(), falta = D.n - sim.dailyGot(st, k), bq = quadro ? { x: quadro.x, z: quadro.z, y: 1.6 } : null;
      return (p.inv[D.item] || 0) >= falta ? bq : (fonteDe(D.item) || bq);
    }
    var Q = G.quests[k], dono = personPos(Q.giver), bd = dono ? { x: dono.x, z: dono.z, y: 2.1 } : null;
    if (sim.questState(st, k) === 'ready') { return bd; }
    var o = Q.objectives.filter(function (b) { return sim.objProgress(st, k, b) < b.n; })[0];
    if (o && o.type === 'collect') { q = fonteDe(o.item); }
    if (o && o.type === 'kill') {
      var md = 1e9;
      st.mobs.forEach(function (m) { var d = Math.hypot(m.x - p.x, m.z - p.z); if (m.alive && m.kind === o.target && d < md) { md = d; q = { x: m.x, z: m.z, y: 1 }; } });
    }
    return q || bd;
  }
  var alvoMemo = { t: -1, id: null, a: null };
  function alvoRastreado() { // o mesmo cálculo serve à seta e aos dois mapas no mesmo tique da simulação
    var id = rastreada();
    if (alvoMemo.t !== st.t || alvoMemo.id !== id) { alvoMemo = { t: st.t, id: id, a: id ? alvoMissao(id) : null }; }
    return alvoMemo.a;
  }
  var missaoAberta = null; // a missão expandida na lista do mapa
  function renderQuests() {
    if (!st) { return; }
    var L = missoesAtivas(), r = rastreada(L), html = L.map(function (m) {
      return '<li class="' + m.cls + '">' + esc(m.t) + (m.p ? '<br><small>' + esc(m.p) + '</small>' : '') + '</li>';
    });
    $('quests').innerHTML = html.join('');
    // no mapa: clicar no nome abre a descrição e o botão de rastrear (o losango marca a que a seta segue)
    $('map-quests').innerHTML = L.map(function (m) {
      var aberta = missaoAberta === m.id, segue = r === m.id;
      return '<li class="' + m.cls + (aberta ? ' aberta' : '') + (segue ? ' segue' : '') + '" data-m="' + esc(m.id) + '">' +
        '<button type="button" class="m-tit" aria-expanded="' + aberta + '">' + (segue ? '<i title="Rastreando">◆</i> ' : '') + esc(m.t) +
        (m.p ? '<small>' + esc(m.p) + '</small>' : '') + '</button>' +
        (aberta ? '<div class="m-det">' + (m.desc ? '<p>' + esc(m.desc) + '</p>' : '') +
          '<button type="button" class="m-rast" aria-pressed="' + segue + '">' + (segue ? 'Parar de rastrear' : 'Rastrear') + '</button></div>' : '') +
        '</li>';
    }).join('') || '<li class="vazio">Nenhuma missão agora.</li>';
    $('quests').hidden = questsClosed;
    $('q-toggle').hidden = !html.length;
    $('q-toggle').setAttribute('aria-expanded', String(!questsClosed));
    $('q-count').textContent = html.length;
  }
  // ! = tem algo a dizer ou missão a oferecer · ? = missão pronta para entregar
  var markEls = {};
  function mark(id, sym, x, y, z) {
    var el = markEls[id];
    if (!el) { el = markEls[id] = document.createElement('span'); $('marks').appendChild(el); }
    var pos = sym && calc.dist(st.player.x, st.player.z, x, z) < 40 ? view.project(x, y, z) : null;
    if (!pos || pos.x < 0 || pos.x > 1 || pos.y < 0 || pos.y > 1) { el.hidden = true; return; }
    el.hidden = false; el.textContent = sym; el.className = sym === '?' ? 'q' : '';
    el.style.left = (pos.x * 100) + '%'; el.style.top = (pos.y * 100) + '%';
  }
  // seta do objetivo da campanha (camp.objetivo): só quando ele não está à vista (fora da tela ou atrás), presa numa elipse
  // perto da borda (SETA: meia largura e meia altura, em fração da tela) e apontando para o lado dele, com a distância.
  // Perto dele (o.perto, ou SETA.perto metros) ou com uma janela aberta, some
  var SETA = { rx: 0.42, ry: 0.36, cy: 0.52, perto: 3, margem: 0.06 };
  function direcaoTela(x, z) { // ângulo na tela: 0 = em frente (para cima), positivo = para a direita
    var p = st.player, dx = x - p.x, dz = z - p.z, y = view.yaw;
    return Math.atan2(dx * -Math.cos(y) + dz * Math.sin(y), dx * Math.sin(y) + dz * Math.cos(y));
  }
  function seta() {
    var el = $('seta-obj'), o = alvoRastreado(), p = st.player;
    if (!o || openWin || Math.hypot(o.x - p.x, o.z - p.z) < (o.perto || SETA.perto)) { el.hidden = true; return; }
    var v = view.project(o.x, o.y, o.z), m = SETA.margem;
    if (v && v.x > m && v.x < 1 - m && v.y > m && v.y < 1 - m) { el.hidden = true; return; } // à vista: sem seta
    var a = direcaoTela(o.x, o.z);
    el.hidden = false;
    el.style.left = ((0.5 + Math.sin(a) * SETA.rx) * 100) + '%'; el.style.top = ((SETA.cy - Math.cos(a) * SETA.ry) * 100) + '%';
    el.firstChild.style.setProperty('--rot', a + 'rad');
    el.lastChild.textContent = Math.round(Math.hypot(o.x - p.x, o.z - p.z)) + ' m';
  }
  // missão nova: um aviso rápido no alto, ao centro, com o objetivo em vermelho (AVISO_SEG segundos à vista)
  var AVISO_SEG = 3.2;
  function avisoMissao(t) {
    var el = $('missao-nova'); if (!t) { return; }
    $('missao-nova-t').textContent = t;
    el.hidden = false; el.classList.remove('sai', 'entra'); void el.offsetWidth; el.classList.add('entra');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('entra'); el.classList.add('sai'); el._t = setTimeout(function () { el.hidden = true; }, 650); }, AVISO_SEG * 1000);
  }
  function marks() {
    seta();
    mark('camp:carroca', '', 0, 0, 0); // campanha: a carroça ganha '!' quando é hora de levar o trigo
    camp.marcas().forEach(function (m) { mark(m.id, m.sym, m.x, m.y, m.z); });
    var qd = dailyBoard();
    if (qd) { mark(qd.id, dailyOpen() ? '!' : '', qd.x, 2.75, qd.z); }
    // quem está dentro de uma sala: com o jogador fora, a marca fica acima da porta (várias na mesma porta, lado a lado)
    var aqui = world.salaEm(st.player.x, st.player.z), naPorta = {};
    world.npcs.forEach(function (n) {
      var def = G.npcs[n.id], dlg = def.dialogue && G.dialogues[def.dialogue], q = sim.npcQuest(st, n.id), sym = '';
      if (dlg && !st.flags[dlg.flag]) { sym = '!'; }
      else if (q && q.state === 'available') { sym = '!'; }
      else if (q && q.state === 'ready') { sym = '?'; }
      var S = world.salaDe(n.x, n.z);
      if (S && sym && S.id !== aqui) {
        var k = naPorta[S.id] = (naPorta[S.id] || 0) + 1, lx = (k - 1) * 0.5 * (k % 2 ? 1 : -1), pt = S.mundo(lx, S.b.d / 2 + 0.15);
        mark(n.id, sym, pt.x, S.I.porta[1] + 0.55, pt.z); return;
      }
      mark(n.id, sym, n.x, 2.25, n.z);
    });
  }
  function renderNpcActs(id) {
    var def = G.npcs[id], box = $('npc-acts'), p = st.player; box.innerHTML = ''; sellShown = null;
    def.services.forEach(function (s) {
      if (s.type === 'sell') { box.appendChild(sellBox(id, s)); return; }
      if (s.type === 'deliver') { if (sim.dailyActive(st).length) { box.appendChild(sellBox(id, s)); } return; }
      if (s.type === 'shop') { box.appendChild(shopBox(id, s)); return; }
      if (s.type === 'oficina') { box.appendChild(oficinaBox(id, s)); return; }
      var b = document.createElement('button'); b.type = 'button';
      if (s.type === 'heal') { b.textContent = 'Pedir cura (grátis)'; }
      if (s.type === 'buy') { b.textContent = 'Comprar ' + G.items[s.item].name.toLowerCase() + ' (' + coins(calc.buyPrice(world, p, s.item)) + ')'; }
      b.onclick = function () { npcDone(id, sim.service(st, id, s)); };
      box.appendChild(b);
    });
  }
  // oficina: cada peça gasta ou quebrada, vestida ou na bolsa, com o preço do conserto; paga-se peça por peça
  function oficinaBox(id, s) {
    var p = st.player, wrap = document.createElement('div'), L = sim.consertos(st, s);
    var oque = s.reparar && s.restaurar ? 'Reparar e restaurar' : s.reparar ? 'Reparar' : 'Restaurar';
    wrap.className = 'sell oficina';
    wrap.innerHTML = '<div class="sell-top"><h3>' + oque + '</h3><span>Moedas: ' + (p.inv.moeda || 0) + '</span></div>';
    if (!L.length) {
      wrap.innerHTML += '<p class="hint">' + (s.restaurar ? 'Nada gasto nem quebrado: ' : 'Nada gasto: ') + (s.reparar ? 'armadura gasta ou quebrada' : '') +
        (s.reparar && s.restaurar ? ' e ' : '') + (s.restaurar ? 'arma quebrada' : '') + ' se conserta' + (s.reparar && s.restaurar ? 'm' : '') + ' aqui.</p>';
      return wrap;
    }
    L.forEach(function (c) {
      var it = G.items[c.id], du = calc.durabilidade(G, c.id), b = document.createElement('button');
      b.type = 'button'; b.className = 'pop-item'; b.disabled = (p.inv.moeda || 0) < c.custo;
      var estado = it.quebrada ? 'quebrad' + ((it.g || 'm').charAt(0) === 'f' ? 'a' : 'o') : 'durabilidade ' + du.resta + ' de ' + du.max;
      b.innerHTML = itemIcon(c.id) + '<span><b' + rarStyle(c.id) + '>' + esc(G.items[calc.inteira(G, c.id)].name) + (c.n > 1 ? ' ×' + c.n : '') + '</b><small>' +
        esc((c.slot ? 'vestid' + ((it.g || 'm').charAt(0) === 'f' ? 'a' : 'o') : 'na bolsa') + ' · ' + estado + ' · ' + (c.tipo === 'restaurar' ? 'restaurar' : 'reparar') + ' por ' + coins(c.custo)) + '</small></span>';
      b.onclick = function () { npcDone(id, sim.service(st, id, s, { id: c.id, slot: c.slot })); charSig = ''; };
      wrap.appendChild(b);
    });
    return wrap;
  }
  function npcDone(id, msg) {
    $('npc-res').textContent = msg; renderNpcActs(id); save();
    if (G.npcs[id].daily) { dailyTalk(id); renderNpcActs(id); }
    else if (!$('npc-opts').children.length) { talk(id, $('npc-text').textContent); }
  }
  // ---------- venda: tabuleiro de itens e submenu de quantidade ----------
  // a Bolsa e o Inventário só têm texto, então estes são os primeiros ícones de item:
  // SVG embutido, no mesmo traço dos botões da barra; item sem desenho mostra a inicial
  var ITEM_ICONS = {
    madeira: '<path d="M8 33 L33 12 L40 20 L15 41 Z" fill="#9a6232" stroke="#2b1709" stroke-width="2.2" stroke-linejoin="round"/><path d="M14 31 L30 18 M18 36 L34 22" stroke="#5a341a" stroke-width="1.2"/><ellipse cx="36.5" cy="16" rx="4.2" ry="5.8" transform="rotate(40 36.5 16)" fill="#dcb67a" stroke="#2b1709" stroke-width="2"/><ellipse cx="36.5" cy="16" rx="1.8" ry="2.7" transform="rotate(40 36.5 16)" fill="none" stroke="#8a5428" stroke-width="1"/>',
    pedra: '<path d="M7 35 L12 19 L23 10 L36 14 L42 29 L36 40 L14 41 Z" fill="#8f8a80" stroke="#2b1709" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 19 L24 22 L36 14 M24 22 L27 40" fill="none" stroke="#5e5a52" stroke-width="1.3"/><path d="M16 19 L23 14 L30 15" fill="none" stroke="#c9c4b8" stroke-width="1.6" stroke-linecap="round"/>',
    ferro: '<path d="M7 34 L11 20 L22 11 L35 13 L42 27 L37 39 L15 41 Z" fill="#5f5148" stroke="#2b1709" stroke-width="2.2" stroke-linejoin="round"/><path d="M15 25 L22 20 L25 27 L18 31 Z M29 19 L35 22 L32 28 L27 25 Z M24 32 L31 31 L30 37 L24 37 Z" fill="#b5602e" stroke="#2b1709" stroke-width="1.1" stroke-linejoin="round"/><path d="M17 25 L21 22 M30 20 L33 22 M25 33 L29 33" stroke="#e8b078" stroke-width="1.2" stroke-linecap="round"/>',
    carne: '<path d="M30 8 C40 8 43 19 37 26 C33 31 25 32 21 29 C16 25 17 13 30 8 Z" fill="#a8362a" stroke="#2b1709" stroke-width="2.2" stroke-linejoin="round"/><path d="M28 13 C34 12 37 18 33 23" fill="none" stroke="#e39a84" stroke-width="1.8" stroke-linecap="round"/><path d="M22 29 L12 38" stroke="#2b1709" stroke-width="7" stroke-linecap="round"/><path d="M22 29 L12 38" stroke="#efe5cf" stroke-width="3.6" stroke-linecap="round"/><circle cx="8.5" cy="36.5" r="3.2" fill="#efe5cf" stroke="#2b1709" stroke-width="1.6"/><circle cx="13.5" cy="41.5" r="3.2" fill="#efe5cf" stroke="#2b1709" stroke-width="1.6"/>',
    pele: '<path d="M16 7 L20 13 H28 L32 7 L35 15 C35 20 37 23 41 25 L36 29 C36 34 37 37 40 41 L31 39 L24 43 L17 39 L8 41 C11 37 12 34 12 29 L7 25 C11 23 13 20 13 15 Z" fill="#b08a5c" stroke="#2b1709" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 16 V37" stroke="#7a5a34" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M18 21 L21 24 M30 21 L27 24 M18 30 L21 28 M30 30 L27 28" stroke="#e0c49a" stroke-width="1.5" stroke-linecap="round"/>'
  };
  // armas e roupas: o mesmo traço, montado por função para as variações de metal e couro não repetirem o desenho
  var K = 'stroke="#2b1709"';
  function iSword(blade, edge, guard, glint) {
    return '<g transform="rotate(45 24 24)"><path d="M22.2 3.5 L24 0.8 L25.8 3.5 V30.5 H22.2 Z" fill="' + blade + '" ' + K + ' stroke-width="1.5" stroke-linejoin="round"/>' +
      '<path d="M24 4.5 V29.5" stroke="' + edge + '" stroke-width="0.9"/>' + (glint ? '<path d="M23 7 V14 M25 18 V24" stroke="' + glint + '" stroke-width="0.9" stroke-linecap="round"/>' : '') +
      '<rect x="15" y="30.5" width="18" height="3.6" rx="1.4" fill="' + guard + '" ' + K + ' stroke-width="1.3"/>' +
      '<rect x="22.2" y="34.1" width="3.6" height="8.4" fill="#5a341a" ' + K + ' stroke-width="1.2"/><circle cx="24" cy="44.6" r="2.6" fill="' + guard + '" ' + K + ' stroke-width="1.3"/></g>';
  }
  function iAxe(head, two, big) {
    var h = big ? 'M25.6 6 C32 5 40 9 41 22 C36 19 30 18.5 25.6 20.5 Z' : 'M25.6 8 H30.5 C35.5 9 37.5 14 37 20.5 C33 18.5 29 18.5 25.6 19.5 Z';
    var m = big ? 'M22.4 6 C16 5 8 9 7 22 C12 19 18 18.5 22.4 20.5 Z' : 'M22.4 8 H17.5 C12.5 9 10.5 14 11 20.5 C15 18.5 19 18.5 22.4 19.5 Z';
    return '<g transform="rotate(35 24 24)"><rect x="22.4" y="4" width="3.2" height="41" rx="1.3" fill="#8a5428" ' + K + ' stroke-width="1.6"/>' +
      '<path d="M23.2 30 V43" stroke="#c78d4e" stroke-width="0.9"/>' +
      '<path d="' + h + '" fill="' + head + '" ' + K + ' stroke-width="1.8" stroke-linejoin="round"/>' + (two ? '<path d="' + m + '" fill="' + head + '" ' + K + ' stroke-width="1.8" stroke-linejoin="round"/>' : '') +
      '<rect x="21.4" y="7" width="5.2" height="12" rx="1" fill="#6d655c" ' + K + ' stroke-width="1.4"/>' + (big ? '<path d="M24 7 L24 1.5" ' + K + ' stroke-width="3" stroke-linecap="round"/><path d="M24 6.5 L24 2" stroke="#b9b4aa" stroke-width="1.3" stroke-linecap="round"/>' : '') + '</g>';
  }
  function iHammer() { // martelo de guerra: cabo de freixo, cabeça em bloco com bico e anel de latão
    return '<g transform="rotate(35 24 24)"><rect x="22.4" y="6" width="3.2" height="39" rx="1.3" fill="#8a5428" ' + K + ' stroke-width="1.6"/>' +
      '<path d="M23.2 30 V43" stroke="#c78d4e" stroke-width="0.9"/><path d="M22.4 21 H25.6 M22.4 24 H25.6 M22.4 27 H25.6" stroke="#2b1709" stroke-width="1.2"/>' +
      '<path d="M25.6 9.5 H33 L40 12.5 L33 15.5 H25.6 Z" fill="#7e8389" ' + K + ' stroke-width="1.6" stroke-linejoin="round"/>' +
      '<rect x="9" y="5" width="13.4" height="15" rx="1.2" fill="#a2a7ab" ' + K + ' stroke-width="1.8"/>' +
      '<path d="M12 5.5 V19.5 M15.5 5.5 V19.5" stroke="#5d6167" stroke-width="0.9"/>' +
      '<rect x="21.4" y="5" width="5.2" height="15" rx="1" fill="#cfae58" ' + K + ' stroke-width="1.4"/></g>';
  }
  function iScepter() { // cetro de flanges: haste de ferro, punho de couro, flanges de aço e pomo de latão com um rubi
    return '<g transform="rotate(35 24 24)"><rect x="22.6" y="12" width="2.8" height="31" rx="1.2" fill="#7e8389" ' + K + ' stroke-width="1.5"/>' +
      '<rect x="22" y="32" width="4" height="9" rx="1" fill="#5a341a" ' + K + ' stroke-width="1.2"/><circle cx="24" cy="44" r="2.4" fill="#cfae58" ' + K + ' stroke-width="1.2"/>' +
      '<path d="M22.6 8 L14 10 L14 19 L22.6 21 Z M25.4 8 L34 10 L34 19 L25.4 21 Z" fill="#bac1c6" ' + K + ' stroke-width="1.5" stroke-linejoin="round"/>' +
      '<rect x="21.6" y="7" width="4.8" height="15" rx="1" fill="#dfe4e6" ' + K + ' stroke-width="1.4"/>' +
      '<circle cx="24" cy="4.4" r="3.4" fill="#cfae58" ' + K + ' stroke-width="1.4"/><circle cx="24" cy="4.4" r="1.6" fill="#c83a44"/></g>';
  }
  function iBow(long) {
    var arc = long ? 'M15 3 C33 13 33 35 15 45' : 'M16 9 C29 13 31 21 27 24 C31 27 29 35 16 39';
    var top = long ? [15, 3] : [16, 9], bot = long ? [15, 45] : [16, 39];
    return '<path d="' + arc + '" fill="none" ' + K + ' stroke-width="5.4" stroke-linecap="round"/><path d="' + arc + '" fill="none" stroke="' + (long ? '#b07a3e' : '#8a5428') + '" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M' + top[0] + ' ' + top[1] + ' L' + bot[0] + ' ' + bot[1] + '" stroke="#efe5cf" stroke-width="1.2"/>' +
      '<rect x="' + (long ? 26.4 : 26) + '" y="20.5" width="4" height="7" rx="1" fill="#5a341a" ' + K + ' stroke-width="1.2"/>';
  }
  function iTorso(cloth, line, belt) {
    return '<path d="M14 8 L20 5.5 C22 8.5 26 8.5 28 5.5 L34 8 L42.5 18.5 L37 23 L34 19.5 V42.5 H14 V19.5 L11 23 L5.5 18.5 Z" fill="' + cloth + '" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
      (belt ? '<rect x="14" y="30" width="20" height="4" fill="#5a341a" ' + K + ' stroke-width="1.3"/><rect x="22" y="29.5" width="4.4" height="5" fill="none" stroke="#d9b45a" stroke-width="1.3"/>'
        : '<path d="M19 12 V41 M24 10 V41 M29 12 V41 M14 22 H34 M14 31 H34" stroke="' + line + '" stroke-width="1.1"/>') +
      '<path d="M20 5.5 C22 8.5 26 8.5 28 5.5" fill="none" stroke="' + line + '" stroke-width="1.4"/>';
  }
  function iLegs(cloth, line, laced) {
    return '<path d="M13.5 6 H34.5 L37 42.5 H27.5 L24 17 L20.5 42.5 H11 Z" fill="' + cloth + '" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M13.6 10 H34.4" stroke="' + line + '" stroke-width="1.6"/>' +
      (laced ? '<path d="M14.5 22 L19 26 M19 22 L14.5 26 M14 31 L18.5 35 M18.5 31 L14 35 M29.5 22 L34 26 M34 22 L29.5 26 M30 31 L34.5 35 M34.5 31 L30 35" stroke="#e0c49a" stroke-width="1.1"/>'
        : '<path d="M17 14 L15.5 40 M31 14 L32.5 40" stroke="' + line + '" stroke-width="1" stroke-dasharray="2 2"/>');
  }
  function iGlove(cloth, line, fingers) {
    return '<path d="M15 43 V36 L13.5 21 C13 17 17 16.5 17.5 20 L18 13 C18 9.5 22 9.5 22 13 L22.4 11 C22.5 7.5 26.5 7.5 26.6 11 L27 13 C27.2 9.8 31 10 31 13.5 V25 L35.5 20.5 C37.8 18.4 41 21 39 23.6 L33 33 V43 Z" fill="' + cloth + '" ' + K + ' stroke-width="2.1" stroke-linejoin="round"/>' +
      '<rect x="14.2" y="36" width="19.6" height="7" fill="' + line + '" ' + K + ' stroke-width="1.6"/>' +
      (fingers ? '<path d="M17.8 20 V27 M22.2 13 V26 M26.8 13 V26" stroke="#5a341a" stroke-width="1.1"/>' : '<path d="M16 39.5 H32" stroke="#efe5cf" stroke-width="1" stroke-dasharray="1.6 1.6"/>');
  }
  var WOOL = '#a99a7a', WOOL2 = '#6e6250', LEATHER = '#8a5428', LEATHER2 = '#5a341a';
  ITEM_ICONS.espada_ferro = iSword('#b9b4aa', '#77726a', '#6d655c');
  ITEM_ICONS.espada_aco = iSword('#e7e2d4', '#9c958a', '#c99a3b', '#ffffff');
  ITEM_ICONS.espada_ostanita = iSword('#8fb8d6', '#3f6f95', '#d9b45a', '#e6f4ff');
  ITEM_ICONS.machado_trabalho = iAxe('#9a948a', false, false);
  ITEM_ICONS.machado_guerra = iAxe('#d6d1c4', false, true);
  ITEM_ICONS.machado_duas_faces = iAxe('#d6d1c4', true, true);
  ITEM_ICONS.martelo_guerra = iHammer();
  ITEM_ICONS.cetro = iScepter();
  ITEM_ICONS.arco_curto = iBow(false);
  ITEM_ICONS.arco_longo = iBow(true);
  ITEM_ICONS.flecha = [[-6, 0], [0, 0], [6, 0]].map(function (o) {
    return '<g transform="translate(' + o[0] + ' ' + o[1] + ') rotate(40 24 24)"><path d="M24 9 V42" ' + K + ' stroke-width="3"/><path d="M24 9 V42" stroke="#c78d4e" stroke-width="1.4"/>' +
      '<path d="M24 3 L27 10 H21 Z" fill="#b9b4aa" ' + K + ' stroke-width="1.2" stroke-linejoin="round"/><path d="M24 35 L20.5 41 V45 L24 41.5 L27.5 45 V41 Z" fill="#efe5cf" ' + K + ' stroke-width="1.1" stroke-linejoin="round"/></g>';
  }).join('');
  ITEM_ICONS.capuz_la = '<path d="M9 43 C8 25 13 7 24 7 C35 7 40 25 39 43 Z" fill="' + WOOL + '" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M16.5 31 C16 20 19 14.5 24 14.5 C29 14.5 32 20 31.5 31 C27.5 34 20.5 34 16.5 31 Z" fill="#3b2414" opacity=".8"/><path d="M12 38 C18 41 30 41 36 38" fill="none" stroke="' + WOOL2 + '" stroke-width="1.3" stroke-dasharray="2 2"/>';
  ITEM_ICONS.coifa_couro = '<path d="M11 30 C10.5 15 16.5 8 24 8 C31.5 8 37.5 15 37 30 L35 40 H29.5 V28 H18.5 V40 H13 Z" fill="' + LEATHER + '" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M24 8.5 V27.5 M12 20 C18 17 30 17 36 20" fill="none" stroke="#c78d4e" stroke-width="1.2" stroke-dasharray="2 2"/><path d="M18.5 28 H29.5" stroke="' + LEATHER2 + '" stroke-width="1.4"/>';
  ITEM_ICONS.gambeson = iTorso('#d8c9a0', '#9c8a64', false);
  ITEM_ICONS.tunica_couro = iTorso(LEATHER, '#c78d4e', true);
  ITEM_ICONS.sapatos_couro = '<path d="M7 35 C7 30.5 11 28.5 15.5 28.5 L22 26 C26 30 32 32 38 33 C43 34 43 41 38.5 41 H10 C7.5 41 7 38 7 35 Z" fill="' + LEATHER + '" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M7.5 37.5 H42" stroke="' + LEATHER2 + '" stroke-width="1.6"/><path d="M17 29 L20 32 M20 28 L23 31" stroke="#e0c49a" stroke-width="1.1"/>';
  ITEM_ICONS.botas_cano_alto = '<path d="M15 5 H29 V30 C33 31 39 32 41 36 C42.5 40 40 42.5 37 42.5 H15 Z" fill="#6e4424" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M14.5 5 H29.5 V11 H14.5 Z" fill="' + LEATHER + '" ' + K + ' stroke-width="1.6"/><path d="M15.2 39 H41.5" stroke="' + LEATHER2 + '" stroke-width="1.6"/><path d="M19 14 V28 M25 14 V29" stroke="#c78d4e" stroke-width="1" stroke-dasharray="2 2"/>';
  ITEM_ICONS.calcas_la = iLegs(WOOL, WOOL2, false);
  ITEM_ICONS.perneiras_couro = iLegs(LEATHER, LEATHER2, true);
  ITEM_ICONS.luvas_la = iGlove(WOOL, WOOL2, false);
  ITEM_ICONS.luvas_couro = iGlove(LEATHER, LEATHER2, true);
  // pedras de amolar (o tamanho diz quantos usos) e os materiais únicos das lojas
  function iWhet(w, h, cor, brilho) {
    var x = 24 - w / 2, y = 26 - h / 2;
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + h / 2.4 + '" transform="rotate(-28 24 26)" fill="' + cor + '" ' + K + ' stroke-width="2.2"/>' +
      '<path d="M' + (x + 4) + ' ' + (y + 3.5) + ' H' + (x + w - 6) + '" transform="rotate(-28 24 26)" stroke="' + brilho + '" stroke-width="1.8" stroke-linecap="round"/>';
  }
  ITEM_ICONS.pedra_amolar = iWhet(26, 10, '#8d8a83', '#c9c5bb');
  ITEM_ICONS.pedra_amolar_grande = iWhet(34, 13, '#7e7a72', '#c9c5bb');
  ITEM_ICONS.pedra_amolar_esplendida = iWhet(34, 13, '#5f7f9c', '#cfe6f7');
  ITEM_ICONS.lingote_oricalco = '<path d="M8 36 L14 22 H34 L40 36 Z" fill="#c8743a" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/><path d="M14 22 L17 17 H31 L34 22" fill="#e39a55" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/><path d="M15 31 H25" stroke="#f3c08a" stroke-width="1.8" stroke-linecap="round"/>';
  ITEM_ICONS.rubi = '<path d="M14 18 L20 11 H28 L34 18 L24 39 Z" fill="#b3202e" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/><path d="M14 18 H34 M20 11 L22 18 L24 39 M28 11 L26 18" fill="none" stroke="#6e0f19" stroke-width="1.2"/><path d="M18 16 L21 13" stroke="#f3a3aa" stroke-width="1.6" stroke-linecap="round"/>';
  ITEM_ICONS.perola = '<circle cx="24" cy="26" r="11" fill="#ece6da" ' + K + ' stroke-width="2.2"/><circle cx="20.5" cy="22" r="3.2" fill="#ffffff"/><path d="M29 32 C31 30 32 28 32 26" fill="none" stroke="#c2b9a8" stroke-width="1.6" stroke-linecap="round"/>';
  // do mato, do curral e da lavoura
  function iPelt(cloth, line, marks) {
    return '<path d="M16 7 L20 13 H28 L32 7 L35 15 C35 20 37 23 41 25 L36 29 C36 34 37 37 40 41 L31 39 L24 43 L17 39 L8 41 C11 37 12 34 12 29 L7 25 C11 23 13 20 13 15 Z" fill="' + cloth + '" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M24 16 V37" stroke="' + line + '" stroke-width="1.4" stroke-dasharray="3 2"/>' + marks;
  }
  ITEM_ICONS.pele_lobo = iPelt('#7f7b74', '#4a4640', '<path d="M17 21 L20 24 M31 21 L28 24 M16 31 L20 29 M32 31 L28 29 M19 15 L22 18 M29 15 L26 18" stroke="#c9c4b8" stroke-width="1.5" stroke-linecap="round"/>');
  ITEM_ICONS.couro_veado = iPelt('#c08850', '#7a5430', '<g fill="#f2e4c4"><circle cx="18" cy="22" r="1.6"/><circle cx="30" cy="22" r="1.6"/><circle cx="19" cy="30" r="1.4"/><circle cx="29" cy="30" r="1.4"/><circle cx="24" cy="40" r="1.2"/></g>');
  ITEM_ICONS.pele_serpente = '<path d="M7 38 C13 28 21 41 27 32 C33 23 39 31 42 19" fill="none" ' + K + ' stroke-width="9" stroke-linecap="round"/><path d="M7 38 C13 28 21 41 27 32 C33 23 39 31 42 19" fill="none" stroke="#7a8a3c" stroke-width="5.4" stroke-linecap="round"/>' +
    '<path d="M7 38 C13 28 21 41 27 32 C33 23 39 31 42 19" fill="none" stroke="#d6c860" stroke-width="2" stroke-dasharray="1.6 3"/>';
  // troll: o couro verde-acinzentado com os calombos de pedra do desenho; a presa curva, cor de osso
  ITEM_ICONS.couro_troll = iPelt('#5a6446', '#2e3426', '<g fill="#9b958b" stroke="#45423b" stroke-width="1.2"><circle cx="18" cy="20" r="2.6"/><circle cx="30" cy="21" r="2.3"/><circle cx="24" cy="27" r="2"/><circle cx="17" cy="33" r="2.2"/><circle cx="31" cy="33" r="2.5"/></g>' +
    '<g fill="#55514b"><circle cx="18" cy="20" r="0.9"/><circle cx="30" cy="21" r="0.8"/><circle cx="17" cy="33" r="0.8"/><circle cx="31" cy="33" r="0.9"/></g>');
  ITEM_ICONS.presa_troll = '<path d="M14 42 C10 30 12 18 22 10 C27 6 34 5 39 8 C33 10 28 14 26 20 C24 27 25 34 24 42 Z" fill="#e4d8b8" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M13 41 H25" stroke="#8a6a44" stroke-width="3" stroke-linecap="round"/><path d="M17 33 C16 26 18 19 24 14" fill="none" stroke="#fff6dc" stroke-width="1.6" stroke-linecap="round"/>' +
    '<path d="M21 36 L23 35 M20 29 L22.5 28.5" stroke="#a89c7e" stroke-width="1.2"/>';
  ITEM_ICONS.carne_veado ='<path d="M8 26 C8 15 20 9 30 11 C40 13 43 22 39 30 C35 38 22 41 14 37 C10 35 8 31 8 26 Z" fill="#8a2c22" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M12 25 C13 19 20 14 29 15" fill="none" stroke="#e8c8a8" stroke-width="2.2" stroke-linecap="round"/><path d="M17 33 C24 35 32 32 35 27" fill="none" stroke="#c45a46" stroke-width="1.4" stroke-linecap="round"/><circle cx="27" cy="25" r="3.6" fill="#efe5cf" ' + K + ' stroke-width="1.4"/>';
  ITEM_ICONS.ferrao = '<path d="M13 41 C9 29 15 15 29 10 C33 9 37 10 40 6 C41 13 37 18 31 19 C22 22 19 30 21 41 Z" fill="#6a3a22" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M14 33 L20 32 M14.5 26 L21 27 M18 19 L23 22" stroke="#2b1709" stroke-width="1.3"/><path d="M33 13 C35 12.5 37 11.5 38.5 9.5" fill="none" stroke="#e0b070" stroke-width="1.4" stroke-linecap="round"/>';
  ITEM_ICONS.veneno = '<path d="M24 6 C30 16 36 22 36 30 C36 37 30 42 24 42 C18 42 12 37 12 30 C12 22 18 16 24 6 Z" fill="#6aa040" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M18 30 C18 25 20 21 22.5 18" fill="none" stroke="#d8f0a0" stroke-width="2" stroke-linecap="round"/><circle cx="28" cy="33" r="2.2" fill="#3e6a22"/><circle cx="22" cy="36" r="1.4" fill="#3e6a22"/>';
  ITEM_ICONS.leite = '<path d="M36 19 C43 19 43 31 35.5 32" fill="none" ' + K + ' stroke-width="2.6"/><path d="M17 8 H31 L30 14 C36 18 38 26 36 34 C35 40 31 43 24 43 C17 43 13 40 12 34 C10 26 12 18 18 14 Z" fill="#b8784a" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<ellipse cx="24" cy="9.5" rx="7" ry="2.4" fill="#fbf6ea" ' + K + ' stroke-width="1.4"/><path d="M13.5 24 H34.5" stroke="#7a4a28" stroke-width="1.4"/><path d="M16 30 C16 34 18 38 21 39" fill="none" stroke="#e0b088" stroke-width="1.6" stroke-linecap="round"/>';
  ITEM_ICONS.la = '<g fill="#efe6d2" ' + K + ' stroke-width="2"><circle cx="16" cy="29" r="8"/><circle cx="32" cy="29" r="8"/><circle cx="24" cy="20" r="9.5"/><circle cx="24" cy="33" r="8.5"/></g>' +
    '<path d="M19 19 C21 16 25 16 27 19 M13 29 C15 26 18 27 18.5 29.5 M29 29 C31 26 34 27 34.5 29.5 M21 34 C23 31 26 31 27 34" fill="none" stroke="#b0a488" stroke-width="1.4" stroke-linecap="round"/>';
  ITEM_ICONS.trigo = '<path d="M24 44 V17 M24 44 L16 19 M24 44 L32 19" ' + K + ' stroke-width="4" stroke-linecap="round"/><path d="M24 44 V17 M24 44 L16 19 M24 44 L32 19" stroke="#d8b050" stroke-width="1.8" stroke-linecap="round"/>' +
    [[24, 10, 0], [15, 13, -18], [33, 13, 18]].map(function (e) { return '<ellipse cx="' + e[0] + '" cy="' + e[1] + '" rx="3.4" ry="7.5" transform="rotate(' + e[2] + ' ' + e[0] + ' ' + e[1] + ')" fill="#e8c060" ' + K + ' stroke-width="1.6"/><path d="M' + e[0] + ' ' + (e[1] - 5) + ' V' + (e[1] + 5) + '" transform="rotate(' + e[2] + ' ' + e[0] + ' ' + e[1] + ')" stroke="#a8781c" stroke-width="1"/>'; }).join('') +
    '<rect x="18.5" y="31" width="11" height="4" rx="1" fill="#8a5428" ' + K + ' stroke-width="1.3"/>';
  ITEM_ICONS.cebola = '<path d="M22 13 C21 8 22 5 24 2.5 C26 5 27 8 26 13" fill="#7a9a40" ' + K + ' stroke-width="1.5" stroke-linejoin="round"/>' +
    '<path d="M24 12 C33 18 39 25 38 32 C37 39 31 42 24 42 C17 42 11 39 10 32 C9 25 15 18 24 12 Z" fill="#c8843a" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M24 15 C18 22 17 34 21 41 M24 15 C30 22 31 34 27 41" fill="none" stroke="#8a5420" stroke-width="1.2"/><path d="M15 27 C16 23 18 21 20 19" fill="none" stroke="#f0c890" stroke-width="1.6" stroke-linecap="round"/><path d="M21 42 L19 46 M24 42 V46.5 M27 42 L29 46" ' + K + ' stroke-width="1.2"/>';
  ITEM_ICONS.nabo = '<path d="M24 19 C18 13 13 7 15 3 C20 4 23 10 24 19 C25 10 28 4 33 3 C35 7 30 13 24 19 Z" fill="#5a8a3a" ' + K + ' stroke-width="1.6" stroke-linejoin="round"/>' +
    '<path d="M24 18 C33 18 39 24 38 31 C37 37 30 40 24 46 C18 40 11 37 10 31 C9 24 15 18 24 18 Z" fill="#efe5dc"/><path d="M10.5 28 C11 21 17 18 24 18 C31 18 37 21 37.5 28 C30 25 18 25 10.5 28 Z" fill="#9a4a8a"/>' +
    '<path d="M24 18 C33 18 39 24 38 31 C37 37 30 40 24 46 C18 40 11 37 10 31 C9 24 15 18 24 18 Z" fill="none" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/><path d="M16 32 C17 35 19 37 21 38" fill="none" stroke="#c9b8b0" stroke-width="1.4" stroke-linecap="round"/>';
  ITEM_ICONS.alho_poro = '<g transform="rotate(35 24 24)"><path d="M20 18 L16 2 L21.5 6 L24 0 L26.5 6 L32 2 L28 18 Z" fill="#5a8a50" ' + K + ' stroke-width="1.6" stroke-linejoin="round"/>' +
    '<rect x="20" y="16" width="8" height="28" rx="3" fill="#efeee0" ' + K + ' stroke-width="2"/><rect x="21.2" y="17.5" width="5.6" height="6" fill="#c8dca0"/><path d="M21 44 L19 47.5 M24 44 V48 M27 44 L29 47.5" ' + K + ' stroke-width="1.2"/></g>';
  ITEM_ICONS.balde = '<path d="M10 16 C10 3 38 3 38 16" fill="none" ' + K + ' stroke-width="2.4"/><path d="M10 16 H38 L34.5 43 H13.5 Z" fill="#9a6232" ' + K + ' stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M18 17 L19 42 M24 17 V42 M30 17 L29 42" stroke="#6a4020" stroke-width="1.1"/><path d="M11 23 H37 M12.8 36 H35.2" stroke="#5f5148" stroke-width="2.6"/><ellipse cx="24" cy="16" rx="14" ry="3" fill="#5a341a" ' + K + ' stroke-width="1.6"/>';
  ITEM_ICONS.tesoura = '<path d="M17 30 C11 34 13 44 24 44 C35 44 37 34 31 30" fill="none" ' + K + ' stroke-width="5"/><path d="M17 30 C11 34 13 44 24 44 C35 44 37 34 31 30" fill="none" stroke="#9c958a" stroke-width="2.4"/>' +
    '<path d="M14.5 30 L17.5 3 L23.5 6.5 L22 30.5 Z" fill="#d6d1c4" ' + K + ' stroke-width="1.6" stroke-linejoin="round"/><path d="M33.5 30 L30.5 3 L24.5 6.5 L26 30.5 Z" fill="#d6d1c4" ' + K + ' stroke-width="1.6" stroke-linejoin="round"/>' +
    '<rect x="15.5" y="24" width="6.5" height="7" rx="1" fill="#8a5428" ' + K + ' stroke-width="1.2"/><rect x="26" y="24" width="6.5" height="7" rx="1" fill="#8a5428" ' + K + ' stroke-width="1.2"/>';
  // casas vazias sem item no jogo ainda (anel e colar): o contorno, para a casa não parecer quebrada
  ITEM_ICONS._anel = '<ellipse cx="24" cy="28" rx="12" ry="11" fill="none" ' + K + ' stroke-width="5"/><ellipse cx="24" cy="28" rx="12" ry="11" fill="none" stroke="#c99a3b" stroke-width="2.6"/><path d="M19 15 L24 8 L29 15 L24 19 Z" fill="#8fb8d6" ' + K + ' stroke-width="1.5" stroke-linejoin="round"/>';
  ITEM_ICONS._colar = '<path d="M9 7 C9 25 17 31 24 31 C31 31 39 25 39 7" fill="none" ' + K + ' stroke-width="3.6"/><path d="M9 7 C9 25 17 31 24 31 C31 31 39 25 39 7" fill="none" stroke="#c99a3b" stroke-width="1.6" stroke-dasharray="2.4 1.6"/>' +
    '<path d="M24 30 L30 37 L24 45 L18 37 Z" fill="#7d1e16" ' + K + ' stroke-width="1.8" stroke-linejoin="round"/><path d="M24 33 L27 37 L24 41" fill="none" stroke="#e39a84" stroke-width="1"/>';
  function itemIcon(k) {
    k = (G.items[k] && G.items[k].base) || k; // peça com qualidade e raridade: o desenho do item base
    if (ITEM_ICONS[k]) { return '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">' + ITEM_ICONS[k] + '</svg>'; }
    return '<b class="sell-ini" aria-hidden="true">' + esc(G.items[k].name.charAt(0)) + '</b>';
  }
  function coins(n) { return n + ' moeda' + (n === 1 ? '' : 's'); }

  var SELL_COLS = 5, SELL_ROWS = 2; // tamanho mínimo do tabuleiro; cresce de linha em linha se precisar
  var sellShown = null, sellPop = null;
  // o mesmo tabuleiro serve para vender (s.type 'sell') e para colocar material no baú (s.type 'deliver')
  function boardItems(s) {
    if (s.type === 'deliver') { return sim.dailyItems(st); }
    var pecas = Object.keys(st.player.inv).filter(function (k) { var d = G.items[k]; return d && d.base && !d.quebrada && s.items.indexOf(d.base) >= 0; }); // quebrada não se vende
    return s.items.concat(pecas);
  }
  function boardMax(s, k) { return s.type === 'deliver' ? sim.dailyMax(st, k) : sim.sellable(st, k); }
  // só os itens que o jogador tem e este NPC aceita; as outras casas ficam vazias
  function sellBox(id, s) {
    var p = st.player, wrap = document.createElement('div'), board = document.createElement('div'), deliver = s.type === 'deliver';
    var items = boardItems(s), owned = items.filter(function (k) { return (p.inv[k] || 0) > 0; });
    wrap.className = 'sell'; board.className = 'sell-board';
    wrap.innerHTML = deliver ? '<div class="sell-top"><h3>Colocar no baú</h3></div>' : '<div class="sell-top"><h3>Vender</h3><span>Moedas: ' + (p.inv.moeda || 0) + '</span></div>';
    owned.forEach(function (k) {
      var it = G.items[k], have = p.inv[k], can = boardMax(s, k), free = sim.sellable(st, k), b = document.createElement('button');
      b.type = 'button'; b.className = 'sell-cell' + (can ? '' : ' off') + (corRar(k) ? ' rar' : ''); b.dataset.item = k;
      if (corRar(k)) { b.style.setProperty('--rar', corRar(k)); }
      b.title = it.name + (have > free ? ' (parte para missão)' : '');
      b.setAttribute('aria-label', it.name + ': ' + have + (have > free ? ', ' + (have - free) + ' para missão' : ''));
      b.innerHTML = itemIcon(k) + '<span class="n">' + have + '</span>' + (have > free ? '<i class="res" aria-hidden="true"></i>' : '');
      b.onclick = function () { openSell(id, s, k); };
      board.appendChild(b);
    });
    var cells = Math.max(SELL_ROWS, Math.ceil(owned.length / SELL_COLS)) * SELL_COLS;
    for (var i = owned.length; i < cells; i++) {
      var e = document.createElement('span'); e.className = 'sell-cell empty'; board.appendChild(e);
    }
    wrap.appendChild(board);
    if (!owned.length) {
      var h = document.createElement('p'); h.className = 'hint';
      // armas e roupas que ele recompra entram numa palavra só, senão a lista não acaba
      var raw = s.items.filter(function (k) { return !G.items[k].slot; }), gear = raw.length < s.items.length;
      h.textContent = (deliver ? 'Você não tem o material pedido. Falta: ' : 'Você não tem nada que se venda aqui. Compra: ') + raw.map(function (k) { return (G.items[k].plural || G.items[k].name).toLowerCase(); }).join(', ') +
        (gear ? (raw.length ? ' e ' : '') + 'o que ele mesmo vende, usado' : '') + '.';
      wrap.appendChild(h);
    }
    sellShown = sellSig(id);
    return wrap;
  }
  // o jogo segue rodando com a janela aberta: se algo mudou, refaz o tabuleiro e o submenu
  function sellSig(id) {
    var o = [st.player.inv.moeda || 0];
    G.npcs[id].services.forEach(function (s) {
      if (s.type === 'sell' || s.type === 'deliver') { boardItems(s).forEach(function (k) { o.push(k, st.player.inv[k] || 0, boardMax(s, k)); }); }
    });
    return o.join(',');
  }
  function sellTick() {
    if (sellShown === null || !npcOpen || sellSig(npcOpen) === sellShown) { return; }
    renderNpcActs(npcOpen);
    if (sellPop) { sellRefresh(); }
  }
  // submenu: fica fora da janela (que tem rolagem) e por cima de tudo; o fundo apanha o clique fora
  function openSell(id, s, k) {
    closeSell(true);
    var it = G.items[k], back = document.createElement('div'), downOut = false, deliver = s.type === 'deliver';
    back.className = 'sell-back';
    back.innerHTML = '<div class="sell-pop" role="dialog" tabindex="-1" aria-label="' + (deliver ? 'Colocar ' : 'Vender ') + esc(it.name.toLowerCase()) + '">' +
      '<div class="sell-id"><span class="ic">' + itemIcon(k) + '</span><span class="nm"><b>' + esc(it.name) + '</b><small>' + (deliver ? 'Faltam ' + sim.dailyNeed(st, k) : coins(calc.sellPrice(world, st.player, k, 1)) + ' cada') + '</small></span>' +
      '<button type="button" class="x" data-x>Fechar</button></div>' +
      '<p class="sell-note" hidden></p>' +
      '<div class="sell-qty"><input type="range" min="1" step="1" value="1" aria-label="Quantidade">' +
      '<input type="text" class="num" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Quantidade"><small></small></div>' +
      '<button type="button" class="main" data-ok></button><button type="button" data-all>' + (deliver ? 'Colocar tudo' : 'Vender tudo') + '</button></div>';
    var q = function (sel) { return back.querySelector(sel); };
    var P = sellPop = { id: id, s: s, k: k, n: 1, blank: false, back: back, pop: q('.sell-pop'), note: q('.sell-note'), qty: q('.sell-qty'),
      range: q('[type=range]'), num: q('.num'), max: q('.sell-qty small'), ok: q('[data-ok]'), all: q('[data-all]') };
    // conta só o toque que começa no fundo: soltar a barra fora do submenu também gera clique aqui
    back.onpointerdown = function (e) { downOut = e.target === back; };
    back.onclick = function (e) { if (e.target === back && downOut) { closeSell(); } };
    q('[data-x]').onclick = function () { closeSell(); };
    P.range.oninput = function () { sellSet(+P.range.value); };
    P.num.oninput = function () {
      var d = P.num.value.replace(/\D/g, '');
      if (d) { sellSet(parseInt(d, 10)); return; }
      P.blank = true; sellPaint(); // campo vazio enquanto digita; ao sair dele volta o último valor
    };
    P.num.onfocus = function () { P.num.select(); };
    P.num.onblur = function () { if (P.blank) { P.blank = false; sellPaint(); } };
    P.num.onkeydown = function (e) { // Enter só confirma o número; quem vende é o botão
      if (e.key === 'Enter') { e.preventDefault(); if (P.blank) { P.num.blur(); } else { P.ok.focus(); } }
    };
    P.ok.onclick = function () { doSell(P.n); };
    P.all.onclick = function () { doSell(boardMax(s, k)); };
    $('w-npc').parentNode.appendChild(back);
    sellRefresh();
    if (sellPop && !isTouch && !ctrl.active() && !P.num.disabled) { P.num.focus(); } else if (sellPop) { P.pop.focus(); } // no toque e no controle, o teclado só abre se pedir
  }
  function sellSet(n) {
    var P = sellPop;
    P.n = Math.max(1, Math.min(boardMax(P.s, P.k) || 1, n)); P.blank = false; sellPaint();
  }
  // recalcula o máximo e o aviso de reserva a partir do estado atual do jogo
  function sellRefresh() {
    var P = sellPop, have = st.player.inv[P.k] || 0, can = boardMax(P.s, P.k), res = have - sim.sellable(st, P.k), verbo = P.s.type === 'deliver' ? 'colocar' : 'vender';
    if (!have || boardItems(P.s).indexOf(P.k) < 0) { closeSell(); return; }
    P.note.hidden = !res;
    if (can && res) { P.note.textContent = (res === 1 ? '1 unidade fica guardada' : res + ' unidades ficam guardadas') + ' para a missão: dá para ' + verbo + ' ' + can + ' de ' + have + '.'; }
    else if (res) { P.note.textContent = (res === 1 ? 'A unidade que você tem está guardada' : 'As ' + res + ' unidades que você tem estão guardadas') + ' para a missão: não dá para ' + verbo + '.'; }
    P.qty.hidden = P.ok.hidden = !can; P.all.disabled = !can;
    P.range.max = Math.max(1, can); P.num.disabled = !can;
    P.range.disabled = can < 2; // com uma só unidade não há o que puxar
    P.max.textContent = 'de ' + can;
    P.n = Math.max(1, Math.min(can || 1, P.n));
    sellPaint();
  }
  // número, barra e botão sempre mostram o mesmo valor
  function sellPaint() {
    var P = sellPop, can = boardMax(P.s, P.k), price = function (n) { return calc.sellPrice(world, st.player, P.k, n); };
    var v = P.blank ? '' : String(P.n);
    if (P.num.value !== v) { P.num.value = v; }
    P.range.value = P.n;
    P.range.style.setProperty('--p', (can > 1 ? (P.n - 1) / (can - 1) * 100 : 100) + '%');
    P.ok.disabled = P.blank;
    P.ok.textContent = P.blank ? 'Escolha a quantidade' : P.s.type === 'deliver' ? 'Colocar ' + P.n + ' no baú' : 'Vender ' + P.n + ' por ' + price(P.n);
  }
  function doSell(n) {
    var P = sellPop; closeSell(true);
    npcDone(P.id, sim.service(st, P.id, P.s, { item: P.k, n: n }));
  }
  function closeSell(noFocus) {
    var P = sellPop; if (!P) { return; }
    sellPop = null; P.back.parentNode.removeChild(P.back);
    var cell = !noFocus && $('npc-acts').querySelector('[data-item="' + P.k + '"]');
    if (cell) { cell.focus(); }
  }

  // ---------- interação ----------
  function refName(ref) {
    if (ref.type === 'camp') { return view.atores[ref.id].nome; } // figuras da campanha
    if (ref.type === 'npc' || ref.type === 'gente') { return personName(ref.id); }
    if (ref.type === 'amb') { return view.amb[ref.id].name; }
    if (ref.type === 'mob') { var mb = sim.mobById(st, ref.id); return G.monsters[mb ? mb.kind : 'coelho'].name; }
    if (ref.type === 'farm') {
      var F = G.farm[sim.farmKind(ref.id)], left = sim.farmLeft(st, ref.id);
      return F.name + ' (' + (left > 0 ? 'volta em ' + calc.fmtLeft(left) : F.ready) + ')';
    }
    if (ref.type === 'prop') { return propById(ref.id).name; }
    if (ref.type === 'saque') { return 'Saque'; }
    var n = world.nodeById[ref.id], def = G.nodes[n.kind], ns = st.nodes[n.id];
    return def.name + (ns.alive ? '' : ' (volta em ' + Math.ceil(ns.left) + ' s)');
  }
  function propById(id) { return world.props.filter(function (o) { return o.id === id; })[0]; }
  function refPos(ref) {
    if (ref.type === 'camp') { var co = view.atores[ref.id].o; return { x: co.pos[0], z: co.pos[2] }; }
    if (ref.type === 'amb' || ref.type === 'farm') { var o = view.amb[ref.id].o; return { x: o.pos[0], z: o.pos[2] }; }
    if (ref.type === 'npc' || ref.type === 'gente') { return personPos(ref.id); }
    if (ref.type === 'mob') { return sim.mobById(st, ref.id); }
    if (ref.type === 'prop') { return propById(ref.id); }
    if (ref.type === 'saque') { return sim.saqueDe(st, ref.id) || st.player; }
    return calc.nodePoint(world.nodeById[ref.id], st.player.x, st.player.z); // plantação: a borda mais perto do retalho
  }
  function interact(ref) {
    if (camp.trava() || openWin === 'w-cena') { return; }
    var p = st.player, pos = refPos(ref), d = calc.dist(p.x, p.z, pos.x, pos.z);
    if (ref.type === 'camp') { camp.interage(ref.id, d); return; }
    if (ref.type === 'npc' || ref.type === 'gente') {
      var nm = personName(ref.id);
      var parede = sim.paredeEntre(st, ref.id); if (parede) { toast(parede); return; }
      if (d <= G.settings.interactRange + 0.5) { openPerson(ref.id); } else { toast('Aproxime-se de ' + nm + '.'); }
      return;
    }
    if (ref.type === 'prop') {
      var parede2 = sim.paredeEntre(st, ref.id); if (parede2) { toast(parede2); return; }
      if (d <= G.settings.interactRange + 0.5) { openNpc(pos.npc); } else { toast('Aproxime-se: ' + pos.name + '.'); }
      return;
    }
    if (ref.type === 'saque') {
      if (d <= G.settings.interactRange + 0.5) { openSaque(ref.id); } else { toast('Aproxime-se do saque.'); }
      return;
    }
    if (ref.type === 'node') {
      if (!st.nodes[ref.id].alive) { toast(refName(ref)); return; }
      if (d > G.player.gatherReach) { toast('Chegue mais perto para coletar.'); return; }
      if (sim.takeControl(st)) { toast('Macro pausada.'); }
      p.goto = null; p.action = { type: 'gather', id: ref.id, prog: 0 };
      return;
    }
    if (ref.type === 'mob') {
      if (sim.takeControl(st)) { toast('Macro pausada.'); }
      p.goto = null; p.action = { type: 'attack', id: ref.id };
      if (d > calc.stats(world, p).reach) { toast('Alvo marcado: aproxime-se para atacar.'); }
    }
    if (ref.type === 'farm') {
      var F = G.farm[sim.farmKind(ref.id)];
      if (d > F.range) { toast('Chegue mais perto da ' + F.name.toLowerCase() + '.'); return; }
      toast(sim.farmUse(st, ref.id)); save();
    }
  }
  // E / botão Interagir: o que estiver mais perto, à frente
  function interactFront() {
    var p = st.player, fx = Math.sin(view.yaw), fz = Math.cos(view.yaw), best = null, bd = 1e9;
    function consider(ref, x, z, range) {
      var dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > range || d < 0.01) { return; }
      if (d > 1.6 && (dx * fx + dz * fz) / d < 0.35) { return; }
      if (d < bd) { bd = d; best = ref; }
    }
    // gente (parada ou andando)
    function people(range) {
      world.people.forEach(function (q) {
        var pos = personPos(q.id); if (!pos) { return; }
        consider({ type: q.fixed ? 'npc' : 'gente', id: q.id }, pos.x, pos.z, range);
      });
    }
    people(G.settings.interactRange);
    camp.perto().forEach(function (a) { consider({ type: 'camp', id: a.id }, a.x, a.z, G.campanha.alcance); });
    world.props.forEach(function (o) { consider({ type: 'prop', id: o.id }, o.x, o.z, G.settings.interactRange); });
    (st.saque || []).forEach(function (s) { consider({ type: 'saque', id: s.id }, s.x, s.z, G.settings.interactRange); });
    world.nodes.forEach(function (n) { if (st.nodes[n.id].alive && !n.rect) { consider({ type: 'node', id: n.id }, n.x, n.z, G.player.gatherReach); } });
    st.mobs.forEach(function (m) { if (m.alive) { consider({ type: 'mob', id: m.id }, m.x, m.z, G.settings.interactRange); } });
    (view.cows || []).forEach(function (v) { consider({ type: 'farm', id: v.id }, v.o.pos[0], v.o.pos[2], G.farm[sim.farmKind(v.id)].range); });
    // plantação: vale estar dentro do retalho ou na beira; perde para o que estiver à frente (pessoa, bicho, árvore)
    if (!best) {
      world.nodes.forEach(function (n) {
        if (!n.rect || !st.nodes[n.id].alive) { return; }
        var dd = calc.nodeDist(n, p.x, p.z) + 1; if (dd - 1 <= G.player.gatherReach && dd < bd) { bd = dd; best = { type: 'node', id: n.id }; }
      });
    }
    if (best) { interact(best); return; }
    // nada ao alcance: diz o que está à frente, mais longe
    people(12);
    world.props.forEach(function (o) { consider({ type: 'prop', id: o.id }, o.x, o.z, 12); });
    world.nodes.forEach(function (n) { if (st.nodes[n.id].alive) { consider({ type: 'node', id: n.id }, n.x, n.z, 12); } });
    st.mobs.forEach(function (m) { if (m.alive) { consider({ type: 'mob', id: m.id }, m.x, m.z, 12); } });
    toast(best ? 'Aproxime-se: ' + refName(best) + ' (' + bd.toFixed(1) + ' m).' : 'Nada ao alcance à sua frente.');
  }

  function cmd(c) {
    if (!st) { return; } // tela inicial: atalhos do jogo desligados
    if (c === 'title') { toTitle(); return; }
    if (c === 'map') { if (openWin === 'w-map') { hide(); } else { openMap(); } }
    else if ((c === 'macro' || c === 'rules') && semMacro()) { return; } // a macro ainda não existe nesta parte da campanha
    else if (c === 'rules') { toggle('w-rules', renderRules); }
    else if (c === 'menu') { if (openWin !== 'w-menu') { menuVai('main'); } toggle('w-menu'); }
    else if (c === 'fullscreen') { toggleFull(); }
    else if (c === 'inv') { openChar('equip'); }
    else if (c === 'bag') { openChar('bag'); }
    else if (c === 'char') { openChar(); }
    else if (c === 'stance') { setStance(); }
    else if (c === 'potion') { drinkPotion(); }
    else if (c === 'macro') {
      if (pauseMacro()) { toast('Macro pausada.'); if (openWin === 'w-map') { mapMenu = false; mapUi(); } }
      else {
        // G leva direto ao clique: com caminhada padrão, arma a macro por um clique; com macro padrão, o clique normal já é a macro
        var want = st.player.mapNav === 'macro' ? false : 'macro';
        if (openWin !== 'w-map') { openMap(); mapArmed = want; mapUi(); }
        else if (mapArmed === want && !mapMenu) { hide(); }
        else { mapArmed = want; mapMenu = false; mapUi(); }
      }
    }
  }

  // ---------- tela cheia (o iPhone não oferece isso às páginas: o botão avisa em vez de falhar calado) ----------
  function fullEl() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fullCan() { var d = document.documentElement; return !!(d.requestFullscreen || d.webkitRequestFullscreen); }
  // celular: tela cheia (sem a barra do navegador, que deixava uma faixa preta) e travado na horizontal. O navegador só deixa
  // pedir isso num toque, então o primeiro toque pede; quem sair da tela cheia pelo Menu não é puxado de volta.
  // O iPhone não deixa travar a tela: em pé aparece o aviso de girar (#gire)
  var fullAuto = true;
  function pedeCheia() {
    var d = document.documentElement, r;
    try { r = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen(); } catch (e) { r = null; }
    return Promise.resolve(r).then(function () {
      if (screen.orientation && screen.orientation.lock) { return screen.orientation.lock('landscape').catch(function () { /* não deixou travar */ }); }
    });
  }
  function celularCheio() { if (isTouch && fullAuto && fullCan() && !fullEl()) { pedeCheia().catch(function () { /* recusou: tenta no próximo toque */ }); } }
  function fullUi() {
    var b = $('btn-full');
    b.textContent = !fullCan() ? 'Tela cheia indisponível neste navegador' : fullEl() ? 'Sair da tela cheia' : 'Tela cheia';
    b.disabled = !fullCan();
  }
  function toggleFull() {
    var r;
    if (fullEl()) { fullAuto = false; r = (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
    else { fullAuto = true; r = pedeCheia(); }
    if (r && r.catch) { r.catch(function () { toast('O navegador recusou a tela cheia.'); }); }
  }

  function debug(c) {
    if (c === 'reset') {
      // apaga só o personagem aberto e pede o nome de novo no mesmo espaço
      var n = slot; hide(); st = null; slot = 0;
      try { localStorage.removeItem(slotKey(n)); } catch (e) { /* nada */ }
      showTitle(); titleNewGame(n); return;
    }
    if (c === 'linpts') { st.player.linExtra = (st.player.linExtra || 0) + 10; toast('+10 pontos de linhagem.'); charSig = ''; return; }
    // subir de nível: dá a experiência que falta, nível a nível, pelo caminho normal (pontos de atributo, vida e linhagem)
    if (/^nivel\d+$/.test(c)) {
      var sobe = +c.slice(5), p0 = st.player.lv;
      for (var q = 0; q < sobe; q++) { sim.gainXp(st, st.player.lv * G.player.xpPerLevel - st.player.xp, true); }
      handleEvents(); save(); charSig = ''; toast('Nível ' + p0 + ' → ' + st.player.lv + '.'); return;
    }
    if (c === 'hurt') { st.player.hp = Math.max(1, st.player.hp - 15); hide(); return; }
    if (c === 'maestria') {
      var cls = st.player.equip.arma && G.items[st.player.equip.arma].class; if (!cls) { toast('Sem arma na mão.'); return; }
      var nm = calc.nivelMaestria(world, st.player, cls); if (nm.falta) { st.player.maestria[cls] = (st.player.maestria[cls] || 0) + nm.falta; }
      toast(G.weaponClasses[cls].name + ': nível ' + calc.nivelMaestria(world, st.player, cls).lv); return;
    }
    if (c === 'prof') {
      Object.keys(G.magias.lista).forEach(function (id) { var m = calc.nivelMagia(world, st.player, id); st.player.prof[id] = (st.player.prof[id] || 0) + m.falta; });
      toast('Proficiência: nível ' + calc.nivelMagia(world, st.player, 'bola_de_fogo').lv); return;
    }
    if (c === 'coins') { st.player.inv.moeda = (st.player.inv.moeda || 0) + 50; return; }
    var min = { away30: 30, away240: 240, away600: 600 }[c];
    if (min) { hide(); var now = clockNow(); beginAway(now - min * 60000); endAway(now); }
  }

  // modo desenvolvedor: cliques seguidos no nome do jogo, no título do menu, mostram os testes até recarregar a página
  // O mesmo atalho no nome do jogo da tela inicial: lá ele mostra o Modo livre no jogo novo (a tela inicial só oferece a campanha)
  var DEV_CLICKS = 5, DEV_GAP_MS = 700, devClicks = 0, devLast = 0, devOn = false;
  function devTap(e) {
    if (devOn) { return; }
    if (e.target !== $('dev-tap') && e.target !== $('t-dev-tap')) { devClicks = 0; return; } // clique em outro ponto quebra a sequência
    var now = performance.now();
    devClicks = now - devLast <= DEV_GAP_MS ? devClicks + 1 : 1; devLast = now;
    if (devClicks >= DEV_CLICKS) { ligaDev(); }
  }
  function ligaDev() {
    devOn = true; $('dev-opts').hidden = false; $('new-livre').hidden = false; toast('Modo desenvolvedor ativado.', 3);
    if (titleOn && !$('t-list').hidden) { $('t-msg').textContent = 'Modo desenvolvedor: o Modo livre aparece em Criar personagem.'; $('t-msg').hidden = false; }
  }

  // ---------- entrada ----------
  function bindInput() {
    var cv = $('view');
    window.addEventListener('keydown', function (e) {
      if (atalhoEspera && pegaAtalho(e)) { return; } // configurando um atalho: a tecla vai para ele
      // submenu de venda aberto: Esc fecha só ele e os atalhos do jogo ficam desligados
      if (sellPop || pop) { if (e.code === 'Escape') { if (sellPop) { closeSell(); } else { closePop(); } e.preventDefault(); } return; }
      if (e.target.tagName === 'INPUT' && e.target.type !== 'range') { return; } // as barras (zoom do mapa, volumes) não tiram M e Esc
      if (e.code === 'Escape' && (magiaAlvo || cfgMagia !== null && !$('magia-cfg').hidden) && !openWin) { saiAlvo(); fechaCfgMagia(); e.preventDefault(); return; }
      if (e.code === 'Escape') { if (openWin === 'w-menu' && menuPag !== 'main') { menuVolta(); } else if (openWin) { hide(); } else { cmd('menu'); } e.preventDefault(); return; }
      if (openWin === 'w-report' && (e.code === 'Enter' || e.code === 'Space')) { hide(); e.preventDefault(); return; }
      var acao = acaoDa(e.code);
      if (ACAO_CMD[acao] && !e.repeat && openWin !== 'w-menu') { cmd(ACAO_CMD[acao]); e.preventDefault(); return; }
      if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && mestVisivel()) { mestIdx += e.code === 'ArrowLeft' ? -1 : 1; charSig = ''; renderChar(); e.preventDefault(); return; }
      if (openWin && openWin !== 'w-report') { return; }
      if (/^magia\d$/.test(acao) && !e.repeat && st) { usaMagia(+acao.slice(5) - 1); e.preventDefault(); return; }
      if (acao === 'interagir' && !e.repeat) { interactFront(); e.preventDefault(); return; }
      if (ANDAR[acao]) { keys[e.code] = true; e.preventDefault(); if (openWin === 'w-report') { hide(); } }
    });
    window.addEventListener('keyup', function (e) { keys[e.code] = false; });
    window.addEventListener('blur', function () { keys = {}; pad = {}; });

    // mouse: o botão esquerdo só interage e só o direito, arrastado, gira a visão. Toque: arrastar olha e tocar interage
    cv.addEventListener('pointerdown', function (e) {
      if (openWin) { hide(); return; }
      var mouse = e.pointerType === 'mouse';
      if (mouse && e.button !== 0 && e.button !== 2) { return; }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, olha: !mouse || e.button === 2, clica: !mouse || e.button === 0, mouse: mouse };
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', function (e) {
      if (drag && drag.id === e.pointerId) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        if (!drag.olha) { hoverAt(e); return; }
        if (drag.moved > 6) {
          view.yaw -= dx * 0.005; view.pitch = Math.max(-1.1, Math.min(0.9, view.pitch - dy * 0.004));
          lookHold = 2.5; $('hover').hidden = true;
        }
        return;
      }
      if (e.pointerType === 'mouse') { hoverAt(e); }
    });
    cv.addEventListener('pointerup', function (e) {
      if (!drag || drag.id !== e.pointerId) { return; }
      var d = drag, click = d.mouse ? d.clica : d.moved <= 6; drag = null;
      if (!d.clica) { if (d.moved <= 6) { saiAlvo(); } return; } // botão direito sem arrastar: cancela o modo alvo
      if (click) {
        var h = pickEvent(e, true);
        if (magiaAlvo) { alvoClicado(h && h.ref); return; }
        if (h) { interact(h.ref); }
      }
    });
    cv.addEventListener('pointerleave', function () { $('hover').hidden = true; });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    Array.prototype.forEach.call(document.querySelectorAll('.win'), function (w) {
      w.addEventListener('click', function (e) { if (performance.now() < guardUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
    });
    $('mini').addEventListener('click', function () { cmd('map'); });
    var big = $('bigmap');
    mapZMax = Math.max(3, world.B / 12); // no máximo, a janela mostra cerca de 24 m de lado
    big.addEventListener('pointerdown', function (e) {
      mapDragged = false;
      if (mapDrag || (e.pointerType === 'mouse' && (mapZ <= 1 || e.button !== 0))) { return; } // mouse sem zoom: como sempre foi
      mapDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: mapCx, cz: mapCz };
      big.setPointerCapture(e.pointerId);
    });
    big.addEventListener('pointermove', function (e) {
      if (mapDrag && mapDrag.id === e.pointerId) {
        var dx = e.clientX - mapDrag.x, dy = e.clientY - mapDrag.y;
        if (!mapDragged && Math.hypot(dx, dy) >= MAP_DRAG_MIN) { // a imagem sai do lugar sem saltar a distância mínima
          mapDragged = true; mapHover = null; big.classList.add('drag');
          mapDrag.x = e.clientX; mapDrag.y = e.clientY; dx = dy = 0;
        }
        if (mapDragged) {
          var q = world.B * 2 / mapZ / big.clientWidth;
          mapCx = mapDrag.cx - dx * q; mapCz = mapDrag.cz - dy * q; mapLimit();
          drawMap(big, 560, true);
          return;
        }
      }
      mapHover = mapPoint(e);
    });
    var mapDragEnd = function (e) { if (mapDrag && mapDrag.id === e.pointerId) { mapDrag = null; big.classList.remove('drag'); } };
    big.addEventListener('pointerup', mapDragEnd); big.addEventListener('pointercancel', mapDragEnd); big.addEventListener('lostpointercapture', mapDragEnd);
    big.addEventListener('pointerleave', function () { mapHover = null; });
    $('map-zoom').addEventListener('input', function () { mapZoomTo(+this.value); });
    // missões no mapa: o nome abre e fecha a descrição; o botão liga e desliga o rastreio (a seta e a marca no mapa)
    $('map-quests').addEventListener('click', function (e) {
      var li = e.target.closest('li[data-m]'); if (!li || !st) { return; }
      var id = li.dataset.m, rast = !!e.target.closest('.m-rast');
      if (rast) { st.rastreio = rastreada() === id ? null : id; save(); }
      else if (e.target.closest('.m-tit')) { missaoAberta = missaoAberta === id ? null : id; }
      else { return; }
      renderQuests(); drawMap($('bigmap'), 560, true);
      var b = $('map-quests').querySelector('li[data-m="' + id + '"] ' + (rast ? '.m-rast' : '.m-tit')); if (b) { b.focus(); }
    });
    // rodinha do mouse (e o gesto de pinça do touchpad): amplia em volta do ponto embaixo do mouse.
    // Um clique da rodinha (100 px) = 10 na escala de 0 a 100, o mesmo dos botões + e −
    big.addEventListener('wheel', function (e) {
      e.preventDefault();
      var dv = -e.deltaY * (e.deltaMode === 1 ? 3.3 : e.deltaMode === 2 ? 100 : 0.1);
      dv = Math.max(-25, Math.min(25, dv));
      if (dv) { mapHover = null; mapZoomTo(mapV + dv, mapPoint(e)); }
    }, { passive: false });
    $('map-zout').addEventListener('click', function () { mapZoomTo(+$('map-zoom').value - 10); });
    $('map-zin').addEventListener('click', function () { mapZoomTo(+$('map-zoom').value + 10); });
    big.addEventListener('click', function (e) {
      if (mapDragged) { mapDragged = false; return; } // fim de um arrasto não é clique
      var pt = mapPoint(e), wasMacro = macroOn();
      if (mapMenu) { mapMenu = false; mapUi(); return; } // clique fora do menu só fecha o menu
      mapHover = null;
      if (mapNext() === 'macro') { sim.startMacro(st, pt); mapArmed = false; hide(); toast(wasMacro ? 'Área mudada. A macro segue trabalhando lá.' : 'Área marcada. O personagem vai trabalhar lá.'); return; }
      if (sim.goTo(st, pt.x, pt.z)) { mapArmed = false; hide(); toast(wasMacro ? 'Macro pausada. Indo até o ponto marcado.' : 'Indo até o ponto marcado.'); }
    });
    $('map-macro').addEventListener('click', function () { if (mapArmed === 'macro') { mapArmed = false; } else { mapMenu = mapMenu === 'macro' ? false : 'macro'; } mapUi(); });
    $('map-walk').addEventListener('click', function () { if (mapArmed === 'caminhada') { mapArmed = false; } else { mapMenu = mapMenu === 'caminhada' ? false : 'caminhada'; } mapUi(); });
    $('mw-go').addEventListener('click', function () { mapMenu = false; mapArmed = 'caminhada'; mapUi(); });
    $('mm-def').addEventListener('click', function () { setMapNav('macro', this, $('map-macro')); });
    $('mw-def').addEventListener('click', function () { setMapNav('caminhada', this, $('map-walk')); });
    ['mm-def', 'mw-def'].forEach(function (id) {
      var b = $(id), on = function (e) { if (e.type === 'focus' || e.pointerType === 'mouse') { mapTip(b); } };
      b.addEventListener('pointerenter', on); b.addEventListener('focus', on);
      b.addEventListener('pointerleave', mapTipOff); b.addEventListener('blur', mapTipOff);
    });
    $('mm-pick').addEventListener('click', function () { mapMenu = false; mapArmed = 'macro'; mapUi(); });
    $('mm-prev').addEventListener('click', function () { mapMenu = false; if (sim.startMacro(st)) { mapArmed = false; hide(); toast('Macro retomada na área anterior.'); } });
    $('mm-rules').addEventListener('click', function () { mapMenu = false; mapArmed = false; show('w-rules'); renderRules(); });
    $('mm-saque').addEventListener('click', function () { mapMenu = false; mapArmed = false; show('w-saque-cfg'); renderSaqueCfg(); });
    $('saque-cfg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cfg]'); if (!b || !st) { return; }
      var k = b.dataset.cfg; if (st.saqueDeixa[k]) { delete st.saqueDeixa[k]; } else { st.saqueDeixa[k] = true; }
      save(); renderSaqueCfg(); var nb = $('saque-cfg').querySelector('[data-cfg="' + k + '"]'); if (nb) { nb.focus(); }
    });
    $('saque-itens').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pega]'); if (!b || !st || !saqueOpen) { return; }
      $('saque-msg').textContent = sim.pegaSaque(st, saqueOpen, b.dataset.pega); handleEvents(); save(); renderSaque();
      var nb = $('saque-itens').querySelector('[data-pega]') || $('saque-tudo'); if (nb && !$('w-saque').hidden) { nb.focus(); }
    });
    $('saque-tudo').addEventListener('click', function () {
      if (!st || !saqueOpen) { return; }
      var msg = sim.pegaTudo(st, saqueOpen); handleEvents(); save();
      if (sim.saqueDe(st, saqueOpen)) { $('saque-msg').textContent = msg; renderSaque(); } else { toast(msg); saqueOpen = null; hide(); }
    });
    $('mm-pause').addEventListener('click', function () { mapMenu = false; pauseMacro(); mapUi(); toast('Macro pausada.'); });
    $('iv-drink').addEventListener('click', function () { drinkPotion(); });
    // janela do personagem: as casas são refeitas quando algo muda, então o clique é apanhado na caixa de fora
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) { b.addEventListener('click', function () { setTab(b.dataset.tab); }); });
    $('eq-grid').addEventListener('click', function (e) { var b = e.target.closest('[data-slot]'); if (b) { openSlot(b.dataset.slot); } });
    $('bg-board').addEventListener('click', function (e) { var b = e.target.closest('[data-item]'); if (b) { openBagItem(b.dataset.item); } });
    $('at-list').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) { return; }
      if (b.dataset.add) { attrStep(b.dataset.add, 1); } else if (b.dataset.sub) { attrStep(b.dataset.sub, -1); }
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-bsub]'), function (b) { b.addEventListener('click', function () { bagSub = b.dataset.bsub; charSig = ''; renderChar(); }); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-esub]'), function (b) { b.addEventListener('click', function () {
      $('pn-equip').classList.toggle('ver-num', b.dataset.esub === 'num');
      Array.prototype.forEach.call(document.querySelectorAll('[data-esub]'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    }); });
    ['pointerdown', 'focusin', 'mouseover'].forEach(function (ev) { $('at-list').addEventListener(ev, function (e) { var li = e.target.closest('[data-at]'); if (li && li.dataset.at !== atSel) { atSel = li.dataset.at; atDesc(); } }); });
    $('bg-ordena').addEventListener('click', ordenaBolsa);
    Array.prototype.forEach.call(document.querySelectorAll('[data-dsub]'), function (b) { b.addEventListener('click', function () { destSub = b.dataset.dsub; charSig = ''; renderChar(); }); });
    var dm = $('dt-maestria'), swX = null, swFim = 0;
    dm.addEventListener('click', function (e) {
      if (performance.now() - swFim < 400) { return; } // o clique que vem no fim de um arrasto não passa outra carta
      var b = e.target.closest('[data-mest]'); if (b) { mestIdx += +b.dataset.mest; charSig = ''; renderChar(); }
    });
    dm.addEventListener('pointerdown', function (e) { swX = e.clientX; });
    dm.addEventListener('pointerup', function (e) { // puxar para o lado passa o carrossel: quanto mais longe o arrasto, mais cartas
      var dx = swX === null ? 0 : e.clientX - swX; swX = null;
      if (Math.abs(dx) > 50) { mestIdx += (dx < 0 ? 1 : -1) * Math.max(1, Math.round(Math.abs(dx) / 160)); swFim = performance.now(); charSig = ''; renderChar(); }
    });
    bindLinhagem();
    $('w-char').addEventListener('mouseover', function (e) { // dica do item com o mouse (no toque, o clique abre a janelinha de sempre)
      if (lastPointer === 'touch') { return; }
      var el = e.target.closest('[data-slot],[data-item]'), k = el && tipItem(el);
      if (k) { mostraTip(k, e.clientX, e.clientY); } else { escondeTip(); }
    });
    $('w-char').addEventListener('mousemove', function (e) { if (tipEl && !tipEl.hidden) { var el = e.target.closest('[data-slot],[data-item]'), k = el && tipItem(el); if (k) { mostraTip(k, e.clientX, e.clientY); } } });
    $('w-char').addEventListener('mouseleave', escondeTip);
    $('at-undo').addEventListener('click', function () { attrAdd = {}; renderChar(); $('tab-attr').focus(); });
    $('at-confirm').addEventListener('click', attrConfirm);
    Array.prototype.forEach.call(document.querySelectorAll('[data-stance]'), function (b) { b.addEventListener('click', function () { setStance(b.dataset.stance); }); });

    Array.prototype.forEach.call(document.querySelectorAll('[data-cmd]'), function (b) { b.addEventListener('click', function () { cmd(b.dataset.cmd); b.blur(); }); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) { b.addEventListener('click', function () { hide(); }); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-dbg]'), function (b) { b.addEventListener('click', function () { debug(b.dataset.dbg); }); });
    var seguraT = null, segurou = false;
    $('magias').addEventListener('click', function (e) {
      if (segurou) { segurou = false; return; }
      if (e.target.closest('[data-magia-cfg]')) { abreCfgMagia(null, e.target); return; }
      var b = e.target.closest('[data-magia]'); if (b) { aperta(b.dataset.magia); b.blur(); }
    });
    $('magias').addEventListener('contextmenu', function (e) { e.preventDefault(); var b = e.target.closest('[data-magia]'); abreCfgMagia(b ? b.dataset.magia : null, b || e.target); });
    $('magias').addEventListener('pointerdown', function (e) { // segurar no toque = botão direito
      if (e.pointerType === 'mouse') { return; }
      var b = e.target.closest('[data-magia]'); clearTimeout(seguraT); segurou = false;
      if (b) { seguraT = setTimeout(function () { segurou = true; abreCfgMagia(b.dataset.magia, b); }, 550); }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { $('magias').addEventListener(ev, function () { clearTimeout(seguraT); }); });
    $('magia-cfg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) { return; }
      if (b.dataset.mcClique) { st.magias.clique[cfgMagia] = b.dataset.mcClique; }
      else if (b.dataset.mcBarra) { trocaBarra(b.dataset.mcBarra); }
      else { fechaCfgMagia(); return; }
      magiaHud(st.player); charSig = ''; var perto = document.querySelector('#magias [data-magia="' + cfgMagia + '"]');
      abreCfgMagia(cfgMagia && st.magias.barra.indexOf(cfgMagia) >= 0 ? cfgMagia : null, perto || $('magias'));
    });
    $('magia-cfg').addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('pointerdown', function (e) { if (!$('magia-cfg').hidden && !e.target.closest('#magia-cfg, #magias')) { fechaCfgMagia(); } }, true);
    $('status').addEventListener('click', function () { if (magiaAlvo && lancaMagia(magiaAlvo, 'si')) { saiAlvo(); } });
    dm.addEventListener('click', function (e) { var b = e.target.closest('[data-barra]'); if (b) { trocaBarra(b.dataset.barra); charSig = ''; renderChar(); } });
    dm.addEventListener('click', function (e) { var b = e.target.closest('[data-mst-sobe]'); if (b) { sobeMaestria(b.dataset.mstSobe); } });
    $('w-menu').addEventListener('click', devTap);
    Array.prototype.forEach.call(document.querySelectorAll('[data-mpag]'), function (b) { b.addEventListener('click', function () { menuVai(b.dataset.mpag); }); });
    $('menu-sair').addEventListener('click', function () { location.href = new URL('../', location.href).href; }); // Fechar: sai para o site (o jogo grava ao sair, no pagehide)
    $('atalhos').addEventListener('click', function (e) { var b = e.target.closest('[data-at]'); if (!b) { return; } var q = b.dataset.at.split(':'); atalhoEspera = [q[0], +q[1]]; renderAtalhos(); });
    $('atalhos-padrao').addEventListener('click', function () { atalhos = atalhosPadrao(); atalhoEspera = null; atalhosGrava(); renderAtalhos(); });

    // botões de toque: segurar = andar
    Array.prototype.forEach.call(document.querySelectorAll('#pad [data-k]'), function (b) {
      var k = b.dataset.k;
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault(); b.classList.add('down');
        if (openWin === 'w-report') { hide(); }
        if (k === 'act') { interactFront(); return; }
        pad[k] = true; b.setPointerCapture(e.pointerId);
      });
      var up = function () { pad[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    });
    bindStick();
    $('q-toggle').addEventListener('click', function () { toggleQuests(); this.blur(); }); // sem foco, Espaço e Enter seguem sendo do jogo
    Array.prototype.forEach.call(document.querySelectorAll('[data-ctrl]'), function (b) {
      b.addEventListener('click', function () { ctrlSet(b.dataset.ctrl); try { localStorage.setItem(CTRL_KEY, ctrlMode); } catch (e) { /* sem armazenamento: vale até fechar */ } });
    });
  }
  // o que o controle pode fazer no jogo; a leitura dos botões fica em controle.js
  function ctrlApi() {
    return {
      win: function () { return openWin; },
      // a parte visível da tela inicial: trocar de parte (lista, nome, apagar) recomeça o foco do controle nela
      painel: function () { return !titleOn ? null : titleNew ? $('new-form') : titleDel ? $('t-del') : titleCfg ? $('t-cfg') : $('t-list'); },
      sell: function () { return sellPop ? sellPop.pop : pop ? pop.pop : null; },
      closeSell: function () { if (sellPop) { closeSell(); } else { closePop(); } },
      mapBox: function () { return mapMenu === 'macro' ? $('map-menu') : mapMenu === 'caminhada' ? $('map-walk-menu') : null; },
      mapBoxClose: function () { var b = $(mapMenu === 'macro' ? 'map-macro' : 'map-walk'); mapMenu = false; mapUi(); b.focus(); }, // o foco volta a quem abriu o menu
      mapPan: function (fx, fz) { // fx e fz em frações da janela do mapa
        if (!fx && !fz) { return; }
        var q = world.B * 2 / mapZ; mapCx += fx * q; mapCz += fz * q; mapLimit();
        drawMap($('bigmap'), 560, true);
      },
      mapZoom: function (n) { mapZoomTo(+$('map-zoom').value + n); },
      hide: function () { if (openWin === 'w-menu' && menuPag !== 'main') { menuVolta(); } else { hide(); } }, cmd: cmd, interact: interactFront, quests: toggleQuests, toast: function (t, sec) { toast(t, sec || 3); },
      move: function (f, s) { pad.gf = f; pad.gs = s; },
      look: function (x, y) { view.yaw -= x; view.pitch = Math.max(-1.1, Math.min(0.9, view.pitch - y)); lookHold = 2.5; },
      modo: function () { if (openWin === 'w-map') { mapUi(); } }, // o texto do mapa muda entre clique e botão A
      aba: function (d) { if (openWin !== 'w-char') { return false; } var A = ['equip', 'bag', 'attr']; setTab(A[(A.indexOf(charTab) + d + 3) % 3]); return true; },
      divisao: function (d) { return openWin === 'w-char' && trocaDivisao(d); },
      carrossel: function (d) { if (!mestVisivel()) { return false; } mestIdx += d; charSig = ''; renderChar(); return true; }
    };
  }
  // analógico: o dedo fica preso a ele, então o arrasto de câmera (no #view) nunca recebe esse toque, e vice-versa
  function bindStick() {
    var el = $('stick'), knob = el.firstElementChild, id = null;
    function aim(e) {
      var r = el.getBoundingClientRect(), R = r.width * STICK_TRAVEL, dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
      var m = Math.hypot(dx, dy) || 1, q = Math.min(1, R / m), n = Math.min(1, m / R), a = Math.max(0, (n - STICK_DEAD) / (1 - STICK_DEAD));
      knob.style.transform = 'translate(' + dx * q + 'px, ' + dy * q + 'px)';
      pad.ss = dx / m * a; pad.sf = -dy / m * a;
    }
    function off(e) {
      if (e.pointerId !== id) { return; }
      id = null; pad.ss = pad.sf = 0; knob.style.transform = ''; el.classList.remove('down');
    }
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (id !== null) { return; } // um segundo dedo não troca quem comanda
      if (openWin === 'w-report') { hide(); }
      id = e.pointerId; el.setPointerCapture(id); el.classList.add('down'); aim(e);
    });
    el.addEventListener('pointermove', function (e) { if (e.pointerId === id) { aim(e); } });
    el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
  }
  // controles do celular: analógico (padrão) ou botões em cruz; a escolha fica fora do save, e sobrevive a recomeçar o jogo
  var CTRL_KEY = 'zg-vila-controles', ctrlMode = 'analogico', STICK_TRAVEL = 0.32, STICK_DEAD = 0.18;
  function ctrlLoad() { try { return localStorage.getItem(CTRL_KEY); } catch (e) { return null; } }
  function ctrlSet(mode) {
    ctrlMode = mode === 'botoes' ? 'botoes' : 'analogico';
    document.querySelector('.dpad').hidden = ctrlMode !== 'botoes';
    $('stick').hidden = ctrlMode === 'botoes';
    Array.prototype.forEach.call(document.querySelectorAll('[data-ctrl]'), function (b) { b.setAttribute('aria-pressed', b.dataset.ctrl === ctrlMode ? 'true' : 'false'); });
  }
  function pickEvent(e, solid) {
    var r = $('view').getBoundingClientRect();
    return view.pickAt((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1), solid);
  }
  function hoverAt(e) {
    var h = pickEvent(e), el = $('hover'), cv = $('view');
    if (!h) { el.hidden = true; cv.classList.remove('over'); return; }
    var pos = refPos(h.ref), d = calc.dist(st.player.x, st.player.z, pos.x, pos.z);
    var life = h.ref.type === 'mob' ? sim.mobById(st, h.ref.id).hp : null;
    var nv = h.ref.type === 'mob' ? ' · nível ' + calc.nivelBicho(G.monsters[sim.mobById(st, h.ref.id).kind]) : '';
    el.textContent = refName(h.ref) + nv + (life !== null ? ' · ' + Math.max(0, Math.ceil(life)) + ' de vida' : '') + ' · ' + d.toFixed(1) + ' m';
    el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; el.hidden = false; cv.classList.add('over');
  }

  // ---------- atalhos do teclado: cada ação com até duas teclas (e.code), guardados neste navegador; o Esc é fixo ----------
  var ATALHOS_KEY = 'zg-vila-atalhos';
  var ACOES = [
    ['frente', 'Andar para frente', ['KeyW', 'ArrowUp']], ['tras', 'Andar para trás', ['KeyS', 'ArrowDown']],
    ['esquerda', 'Andar para a esquerda', ['KeyA']], ['direita', 'Andar para a direita', ['KeyD']],
    ['girarEsq', 'Girar para a esquerda', ['ArrowLeft']], ['girarDir', 'Girar para a direita', ['ArrowRight']],
    ['interagir', 'Interagir', ['KeyE']], ['mapa', 'Mapa', ['KeyM']], ['equipamento', 'Equipamento', ['KeyI']], ['bolsa', 'Bolsa', ['KeyB']],
    ['postura', 'Trocar a postura', ['KeyT']], ['pocao', 'Beber poção', ['KeyF']], ['macro', 'Macro', ['KeyG']], ['regras', 'Regras da macro', ['KeyR']]
  ];
  for (var mi = 1; mi <= 9; mi++) { ACOES.push(['magia' + mi, 'Barra rápida ' + mi, ['Digit' + mi]]); }
  var ACAO_CMD = { mapa: 'map', regras: 'rules', postura: 'stance', pocao: 'potion', macro: 'macro', equipamento: 'inv', bolsa: 'bag' };
  var ANDAR = { frente: 1, tras: 1, esquerda: 1, direita: 1, girarEsq: 1, girarDir: 1 };
  var atalhos = atalhosLe(), atalhoEspera = null, teclaNome = {}; // atalhoEspera: [ação, posição] esperando a tecla nova; teclaNome: o que está escrito na tecla (e.key)
  try { teclaNome = JSON.parse(localStorage.getItem(ATALHOS_KEY + '-nomes') || '{}') || {}; } catch (e) { /* sem nomes */ }
  function atalhosPadrao() { var o = {}; ACOES.forEach(function (a) { o[a[0]] = a[2].slice(); }); return o; }
  function atalhosLe() {
    var o = atalhosPadrao();
    try { var g = JSON.parse(localStorage.getItem(ATALHOS_KEY) || 'null'); if (g) { for (var k in o) { if (Array.isArray(g[k])) { o[k] = g[k].filter(function (c) { return typeof c === 'string'; }).slice(0, 2); } } } } catch (e) { /* padrão */ }
    return o;
  }
  function atalhosGrava() { try { localStorage.setItem(ATALHOS_KEY, JSON.stringify(atalhos)); } catch (e) { /* vale até fechar */ } }
  function acaoDa(code) { for (var k in atalhos) { if (atalhos[k].indexOf(code) >= 0) { return k; } } return null; }
  function tecla(acao) { return (atalhos[acao] || []).some(function (c) { return keys[c]; }); }
  function nomeTecla(c) {
    if (!c) { return '—'; }
    var m = /^Key([A-Z])$/.exec(c) || /^Digit(\d)$/.exec(c) || /^Numpad(\d)$/.exec(c); if (m) { return m[1]; }
    return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Espaço', Enter: 'Enter', Tab: 'Tab', ShiftLeft: 'Shift', ShiftRight: 'Shift dir.',
      ControlLeft: 'Ctrl', ControlRight: 'Ctrl dir.', AltLeft: 'Alt', AltRight: 'Alt dir.', CapsLock: 'Caps Lock' }[c] || teclaNome[c] || c; // as outras: a letra que estava na tecla
  }
  function renderAtalhos() {
    $('atalhos').innerHTML = ACOES.map(function (a) {
      var t = atalhos[a[0]];
      return '<div class="at-linha"><span>' + esc(a[1]) + '</span>' + [0, 1].map(function (i) {
        var esp = atalhoEspera && atalhoEspera[0] === a[0] && atalhoEspera[1] === i;
        return '<button type="button" class="tecla' + (esp ? ' espera' : '') + '" data-at="' + a[0] + ':' + i + '" data-k="at:' + a[0] + ':' + i + '">' + (esp ? 'Aperte…' : esc(nomeTecla(t[i]))) + '</button>';
      }).join('') + '</div>';
    }).join('');
  }
  // a tecla apertada vai para o atalho escolhido; se outra ação usava essa tecla, ela perde (sem duas ações na mesma tecla)
  function pegaAtalho(e) {
    e.preventDefault(); e.stopPropagation();
    var a = atalhoEspera[0], i = atalhoEspera[1]; atalhoEspera = null;
    if (e.code === 'Escape') { renderAtalhos(); return true; }
    if (e.code === 'Delete' || e.code === 'Backspace') { atalhos[a].splice(i, 1); }
    else {
      for (var k in atalhos) { atalhos[k] = atalhos[k].filter(function (c) { return c !== e.code; }); }
      if (e.key && e.key.length === 1) { teclaNome[e.code] = e.key.toUpperCase(); try { localStorage.setItem(ATALHOS_KEY + '-nomes', JSON.stringify(teclaNome)); } catch (er) { /* vale até fechar */ } }
      var t = atalhos[a]; if (i < t.length) { t[i] = e.code; } else { t.push(e.code); }
    }
    atalhosGrava(); keys = {}; renderAtalhos();
    var b = document.querySelector('[data-at="' + a + ':' + i + '"]'); if (b) { b.focus(); }
    return true;
  }
  // ---------- páginas do menu (Esc): principal, configurações, som, como jogar e atalhos ----------
  var menuPag = 'main', MENU_PAI = { cfg: 'main', som: 'cfg', ajuda: 'cfg', atalhos: 'cfg' };
  function menuVai(p) {
    menuPag = p; atalhoEspera = null; $('w-menu').dataset.pag = p;
    Array.prototype.forEach.call(document.querySelectorAll('#w-menu .menu-pag'), function (d) { d.hidden = d.dataset.p !== p; });
    if (p === 'som') { cfgMostra(); } else if (p === 'atalhos') { renderAtalhos(); }
    var b = document.querySelector('#w-menu .menu-pag[data-p="' + p + '"] button:not([hidden])'); if (b && !isTouch) { b.focus(); }
  }
  function menuVolta() { menuVai(MENU_PAI[menuPag] || 'main'); }
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    view.resize(w, h, G.settings.pixelScale * Math.min(1.5, dpr));
    if (openWin === 'w-char') { if (charTab === 'bag') { fitBag(); } else if (charTab === 'attr' && destSub === 'linhagem') { linAplicaVB(); } }
  }
})(window.NZ = window.NZ || {});
