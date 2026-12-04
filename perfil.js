// Romance de Cavalaria · perfil da conta (perfil.html): nome, foto, contato, configurações e pagamentos.
// Os dados ficam na tabela public.perfis e a foto no balde "avatares" (supabase/perfis.sql); cada conta só vê e muda o seu.
// Cartões nunca passam por aqui: quando o pagamento for ligado, o gateway guarda os cartões e confirma as doações no servidor.
(function () {
  'use strict';
  var C = window.Conta, sb = null, u = null, perfil = {}, aba = 'perfil';
  var f = document.getElementById('pf-form');
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function estado(t) { $('pf-estado').textContent = t; }
  function msg(t, erro) { var m = $('pf-msg'); m.hidden = !t; m.textContent = t || ''; m.style.color = erro ? '#e08a7a' : ''; if (t && !erro) { setTimeout(function () { if (m.textContent === t) { m.hidden = true; } }, 4000); } }
  function erroTxt(e) { return 'Não deu certo: ' + ((e && (e.message || e.details)) || 'erro desconhecido') + '.'; }
  function reais(c) { return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function vazio(v) { v = String(v || '').trim(); return v || null; }

  if (!C || !C.ligada()) { estado('A conta do site não está ligada.'); return; }
  C.painel($('pf-entrar'), { semConta: 'Entre para ver o seu perfil.', comConta: 'Conta', direto: true });

  var vez = 0;
  function confere() {
    var eu = ++vez; u = C.usuario(); $('pf').hidden = true;
    if (!u) { estado('Entre com a sua conta para ver o seu perfil.'); $('pf-entrar').hidden = false; return; }
    $('pf-entrar').hidden = true; estado('Carregando o perfil…');
    C.pronto.then(function () {
      sb = C.cliente && C.cliente();
      if (!sb) { estado('Sem conexão. Tente de novo.'); return; }
      sb.from('perfis').select('*').eq('user_id', u.id).then(function (r) {
        if (eu !== vez) { return; }
        if (r.error) { estado(erroTxt(r.error)); return; }
        perfil = (r.data && r.data[0]) || {};
        preenche(); estado(''); $('pf').hidden = false; lePedidos();
      });
    });
  }
  C.aoMudar(confere); confere();

  function foto(url) {
    var img = $('pf-img'), l = $('pf-letra');
    img.hidden = !url; l.hidden = !!url; $('pf-tira').hidden = !url;
    if (url) { img.src = url; } else { l.textContent = ((perfil.nome || u.email || '?').trim().charAt(0) || '?').toUpperCase(); }
  }
  function preenche() {
    $('pf-email').textContent = u.email;
    f.nome.value = perfil.nome || ''; f.contato_email.value = perfil.contato_email || '';
    f.telefone.value = perfil.telefone || ''; f.discord.value = perfil.discord || ''; f.aceita_contato.checked = !!perfil.aceita_contato;
    foto(perfil.avatar_url);
  }
  function grava(d) {
    d.user_id = u.id; d.atualizado_em = new Date().toISOString();
    return sb.from('perfis').upsert(d).select().then(function (r) {
      if (r.error) { throw r.error; }
      perfil = r.data[0] || perfil; return perfil;
    });
  }

  // abas (o botão Salvar só aparece onde há o que salvar)
  document.querySelectorAll('[data-aba]').forEach(function (b) {
    b.addEventListener('click', function () {
      aba = b.getAttribute('data-aba');
      document.querySelectorAll('[data-aba]').forEach(function (x) { x.setAttribute('aria-selected', x === b); });
      document.querySelectorAll('[data-painel]').forEach(function (p) { p.hidden = p.getAttribute('data-painel') !== aba; });
      f.hidden = aba === 'pag'; $('pf-salvar').hidden = aba === 'config';
    });
  });

  f.addEventListener('submit', function (e) {
    e.preventDefault();
    grava({ nome: vazio(f.nome.value), contato_email: vazio(f.contato_email.value), telefone: vazio(f.telefone.value), discord: vazio(f.discord.value), aceita_contato: f.aceita_contato.checked })
      .then(function () { preenche(); msg('Perfil salvo.'); }, function (er) { msg(erroTxt(er), true); });
  });

  // foto: reduz para 256 × 256 (corte no centro) antes de enviar
  $('pf-arq').addEventListener('change', function () {
    var arq = this.files && this.files[0]; this.value = '';
    if (!arq) { return; }
    if (!/^image\/(jpeg|png|webp)$/.test(arq.type)) { msg('Use uma imagem JPG, PNG ou WebP.', true); return; }
    var img = new Image(), url = URL.createObjectURL(arq);
    img.onerror = function () { URL.revokeObjectURL(url); msg('Não deu para abrir essa imagem.', true); };
    img.onload = function () {
      URL.revokeObjectURL(url);
      var t = 256, cv = document.createElement('canvas'), lado = Math.min(img.width, img.height);
      cv.width = cv.height = t;
      cv.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, t, t);
      cv.toBlob(function (blob) {
        if (!blob) { msg('Não deu para preparar a imagem.', true); return; }
        msg('Enviando a foto…');
        var cam = u.id + '/avatar.jpg';
        sb.storage.from('avatares').upload(cam, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' }).then(function (r) {
          if (r.error) { throw r.error; }
          return grava({ avatar_url: sb.storage.from('avatares').getPublicUrl(cam).data.publicUrl + '?t=' + Date.now() });
        }).then(function () { foto(perfil.avatar_url); msg('Foto trocada.'); }, function (er) { msg(erroTxt(er), true); });
      }, 'image/jpeg', 0.86);
    };
    img.src = url;
  });
  $('pf-tira').addEventListener('click', function () {
    if (!window.confirm('Tirar a sua foto do perfil?')) { return; }
    sb.storage.from('avatares').remove([u.id + '/avatar.jpg']).then(function () { return grava({ avatar_url: null }); })
      .then(function () { foto(null); msg('Foto tirada.'); }, function (er) { msg(erroTxt(er), true); });
  });

  // histórico: compras e doações da própria conta (gravadas pelo servidor quando o pagamento existir)
  function lePedidos() {
    sb.from('pedidos').select('*').eq('user_id', u.id).order('criado_em', { ascending: false }).limit(50).then(function (r) {
      if (r.error || !r.data || !r.data.length) { return; }
      var ST = { pendente: 'Pendente', pago: 'Pago', cancelado: 'Cancelado', reembolsado: 'Reembolsado' };
      $('pf-ped').innerHTML = r.data.map(function (p) {
        return '<div class="adm-item"><div class="txt"><b>' + (p.tipo === 'doacao' ? 'Doação' : esc(p.item_id || 'Compra')) + ' · ' + reais(p.valor) + '</b><small>' + esc(new Date(p.criado_em).toLocaleString('pt-BR')) + '</small></div>' +
          '<span class="adm-selo' + (p.status === 'pago' ? ' on' : '') + '">' + (ST[p.status] || esc(p.status)) + '</span></div>';
      }).join('');
    });
  }
})();
