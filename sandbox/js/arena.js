// Arena: desenho com placeholders (círculos e quadrados) e entrada (teclado e mouse). Sem lógica de jogo aqui.
(function () {
  var C = SB.cfg, rt = SB.rt, cv = document.getElementById('tela'), cx = cv.getContext('2d'), teclas = {};
  window.addEventListener('keydown', function (e) {
    if (/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || '')) { return; }
    var k = e.key.toLowerCase(); teclas[k] = true;
    if (k >= '1' && k <= '4') { SB.usa(+k - 1); }
    if (k === 'tab') { e.preventDefault(); SB.alvoProximo(); }
    if (k === ' ') { e.preventDefault(); rt.p.auto = !rt.p.auto; SB.bus.emit('auto', { ligado: rt.p.auto }); }
  });
  window.addEventListener('keyup', function (e) { teclas[e.key.toLowerCase()] = false; });
  cv.addEventListener('mousedown', function (e) {
    var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height, ach = null;
    rt.inimigos.forEach(function (n) { if (n.vivo && Math.hypot(n.x - x, n.y - y) <= C.inimigos[n.tipo].r + 6) { ach = n; } });
    if (ach) { rt.p.alvo = ach; SB.bus.emit('alvo', { quem: ach.tipo + '#' + ach.id }); } else { rt.p.alvo = null; }
  });
  SB.moveJogador = function (dt) {
    var p = rt.p, dx = (teclas.d || teclas.arrowright ? 1 : 0) - (teclas.a || teclas.arrowleft ? 1 : 0), dy = (teclas.s || teclas.arrowdown ? 1 : 0) - (teclas.w || teclas.arrowup ? 1 : 0);
    if (dx || dy) { var l = Math.hypot(dx, dy); p.x = Math.max(12, Math.min(C.arena.w - 12, p.x + dx / l * C.jogador.vel * dt)); p.y = Math.max(12, Math.min(C.arena.h - 12, p.y + dy / l * C.jogador.vel * dt)); p.face = Math.atan2(dy, dx); }
  };
  function barra(x, y, w, f, cor) { cx.fillStyle = '#000a'; cx.fillRect(x, y, w, 4); cx.fillStyle = cor; cx.fillRect(x, y, w * Math.max(0, Math.min(1, f)), 4); }
  SB.desenha = function () {
    var p = rt.p, a = SB.arma();
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.strokeStyle = '#ffffff10'; for (var g = 0; g < cv.width; g += 40) { cx.beginPath(); cx.moveTo(g, 0); cx.lineTo(g, cv.height); cx.stroke(); }
    for (g = 0; g < cv.height; g += 40) { cx.beginPath(); cx.moveTo(0, g); cx.lineTo(cv.width, g); cx.stroke(); }
    cx.strokeStyle = '#5aa0d955'; cx.beginPath(); cx.arc(p.x, p.y, a.alcance, 0, 7); cx.stroke();
    rt.inimigos.forEach(function (e) {
      if (!e.vivo) { return; } var d = C.inimigos[e.tipo];
      cx.fillStyle = d.cor; cx.fillRect(e.x - d.r, e.y - d.r, d.r * 2, d.r * 2);
      if (p.alvo === e) { cx.strokeStyle = '#ffd35a'; cx.lineWidth = 2; cx.strokeRect(e.x - d.r - 3, e.y - d.r - 3, d.r * 2 + 6, d.r * 2 + 6); cx.lineWidth = 1; }
      barra(e.x - d.r, e.y - d.r - 9, d.r * 2, e.hp / e.max, '#d1583f');
      cx.fillStyle = '#eadfc8'; cx.font = '10px sans-serif'; cx.textAlign = 'center'; cx.fillText(d.nome + '#' + e.id, e.x, e.y + d.r + 11);
    });
    cx.fillStyle = rt.buffs.length ? '#7fd0ff' : '#5aa0d9'; cx.beginPath(); cx.arc(p.x, p.y, 12, 0, 7); cx.fill();
    cx.strokeStyle = '#fff'; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x + Math.cos(p.face) * 16, p.y + Math.sin(p.face) * 16); cx.stroke();
    barra(p.x - 16, p.y - 22, 32, p.hp / SB.hpMax(), '#7fb069'); barra(p.x - 16, p.y + 16, 32, p.barra, '#d9a441');
    rt.fx = rt.fx.filter(function (f) { return rt.t - f.t < 0.7; });
    rt.fx.forEach(function (f) {
      var k = (rt.t - f.t) / 0.7; cx.globalAlpha = 1 - k;
      if (f.txt) { cx.fillStyle = f.cor; cx.font = 'bold 13px sans-serif'; cx.textAlign = 'center'; cx.fillText(f.txt, f.x, f.y - k * 20); }
      else if (f.linha) { cx.strokeStyle = f.ranged ? '#ffd35a' : '#fff'; cx.beginPath(); cx.moveTo(f.x, f.y); cx.lineTo(f.x2, f.y2); cx.stroke(); }
      else if (f.anel) { cx.strokeStyle = '#d9a441'; cx.beginPath(); cx.arc(f.x, f.y, f.r * (0.6 + k * 0.4), 0, 7); cx.stroke(); }
      cx.globalAlpha = 1;
    });
    if (!SB.estado.classe) { cx.fillStyle = '#000a'; cx.fillRect(0, 0, cv.width, cv.height); cx.fillStyle = '#eadfc8'; cx.font = '18px sans-serif'; cx.textAlign = 'center'; cx.fillText('Escolha uma classe na aba Classe →', cv.width / 2, cv.height / 2); }
  };
})();
