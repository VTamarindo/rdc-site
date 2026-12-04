// Romance de Cavalaria · painel do dono (admin.html): postagens, itens da loja e pedidos.
// Esta página é pública, mas não guarda segredo nenhum: quem decide quem pode ler e gravar são as regras do banco
// (supabase/admin.sql). Só quem está na tabela public.admins consegue salvar ou apagar; para os outros, tudo é recusado.
(function () {
  'use strict';
  var C = window.Conta, sb = null, aba = 'post', posts = [], itens = [];
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function estado(t) { $('adm-estado').textContent = t; }
  function msg(t, erro) { var m = $('adm-msg'); m.hidden = !t; m.textContent = t || ''; m.style.color = erro ? '#e08a7a' : ''; if (t && !erro) { setTimeout(function () { if (m.textContent === t) { m.hidden = true; } }, 4000); } }
  function erroTxt(e) { return 'Não deu certo: ' + ((e && (e.message || e.details)) || 'erro desconhecido') + '.'; }
  function hoje() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function slugDe(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80); }
  function reais(c) { return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }

  if (!C || !C.ligada()) { estado('A conta do site não está ligada.'); return; }
  C.painel($('adm-entrar'), { semConta: 'Entre com a conta do dono.', comConta: 'Conta', direto: true });

  // quem é: sem login mostra o formulário; com login confere na tabela admins (o banco só responde a linha da própria pessoa)
  var vez = 0;
  function confere() {
    var u = C.usuario(), eu = ++vez;
    $('adm').hidden = true;
    if (!u) { estado('Entre com a sua conta para abrir o painel.'); $('adm-entrar').hidden = false; return; }
    $('adm-entrar').hidden = true; estado('Conferindo o acesso…');
    C.pronto.then(function () {
      sb = C.cliente && C.cliente();
      if (!sb) { estado('Sem conexão com o banco. Tente de novo.'); return; }
      sb.from('admins').select('user_id').eq('user_id', u.id).then(function (r) {
        if (eu !== vez) { return; }
        if (r.error) { estado(erroTxt(r.error)); return; }
        if (!r.data || !r.data.length) { estado('Acesso restrito ao dono do site.'); return; }
        estado('Conectado como ' + u.email + '.'); $('adm').hidden = false; carrega();
      });
    });
  }
  C.aoMudar(confere); confere();

  // abas
  document.querySelectorAll('[data-aba]').forEach(function (b) {
    b.addEventListener('click', function () {
      aba = b.getAttribute('data-aba');
      document.querySelectorAll('[data-aba]').forEach(function (x) { x.setAttribute('aria-selected', x === b); });
      document.querySelectorAll('[data-painel]').forEach(function (p) { p.hidden = p.getAttribute('data-painel') !== aba; });
      carrega();
    });
  });
  document.querySelectorAll('[data-fecha]').forEach(function (b) { b.addEventListener('click', function () { b.closest('form').hidden = true; }); });
  function carrega() { if (aba === 'post') { lePosts(); } else if (aba === 'loja') { leItens(); } else { lePedidos(); } }

  // ===== postagens =====
  function lePosts() {
    sb.from('postagens').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false }).then(function (r) {
      if (r.error) { msg(erroTxt(r.error), true); return; }
      posts = r.data || [];
      $('post-lista').innerHTML = posts.length ? posts.map(function (p, i) {
        return '<div class="adm-item"><div class="txt"><b>' + esc(p.titulo) + '</b><small>' + esc(p.jogo) + ' · ' + esc(p.data) + '</small></div>' +
          '<span class="adm-selo' + (p.publicada ? ' on' : '') + '">' + (p.publicada ? 'Publicada' : 'Rascunho') + '</span>' +
          (p.publicada ? '<a class="adm-selo" href="noticias/ver.html?p=' + esc(p.slug) + '" target="_blank" rel="noopener">Ver</a>' : '') +
          '<button type="button" data-pub="' + i + '">' + (p.publicada ? 'Despublicar' : 'Publicar') + '</button>' +
          '<button type="button" data-ped="' + i + '">Editar</button><button type="button" class="perigo" data-pap="' + i + '">Apagar</button></div>';
      }).join('') : '<p class="adm-vazio">Nenhuma postagem ainda. As notícias antigas continuam no arquivo noticias/fonte.mjs.</p>';
    });
  }
  var pf = $('post-form'), editPost = null;
  function abrePost(p) {
    editPost = p || null;
    $('post-form-tit').textContent = p ? 'Editar postagem' : 'Nova postagem';
    pf.titulo.value = p ? p.titulo : ''; pf.slug.value = p ? p.slug : ''; pf.jogo.value = p ? p.jogo : 'Netzach';
    pf.data.value = p ? p.data : hoje(); pf.tom.value = p ? p.tom : 'ouro'; pf.simbolo.value = p ? p.simbolo : '⚔';
    pf.resumo.value = p ? p.resumo : ''; pf.corpo.value = p ? p.corpo : ''; pf.publicada.checked = p ? p.publicada : false;
    pf.hidden = false; pf.titulo.focus();
  }
  $('post-novo').addEventListener('click', function () { abrePost(null); });
  pf.titulo.addEventListener('input', function () { if (!editPost) { pf.slug.value = slugDe(pf.titulo.value); } });
  pf.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = { titulo: pf.titulo.value.trim(), slug: pf.slug.value.trim(), jogo: pf.jogo.value, data: pf.data.value, tom: pf.tom.value,
      simbolo: pf.simbolo.value.trim() || '⚔', resumo: pf.resumo.value.trim(), corpo: pf.corpo.value, publicada: pf.publicada.checked, atualizado_em: new Date().toISOString() };
    var q = editPost ? sb.from('postagens').update(d).eq('id', editPost.id) : sb.from('postagens').insert(d);
    q.then(function (r) {
      if (r.error) { msg(/duplicate|unique/i.test(r.error.message || '') ? 'Já existe uma postagem com esse endereço.' : erroTxt(r.error), true); return; }
      pf.hidden = true; msg(d.publicada ? 'Postagem salva e publicada.' : 'Rascunho salvo.'); lePosts();
    });
  });
  $('post-lista').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) { return; }
    var i = b.getAttribute('data-pub') || b.getAttribute('data-ped') || b.getAttribute('data-pap'), p = posts[+i]; if (!p) { return; }
    if (b.hasAttribute('data-ped')) { abrePost(p); return; }
    if (b.hasAttribute('data-pub')) {
      sb.from('postagens').update({ publicada: !p.publicada, atualizado_em: new Date().toISOString() }).eq('id', p.id).then(function (r) { if (r.error) { msg(erroTxt(r.error), true); } else { msg(p.publicada ? 'Postagem tirada do ar.' : 'Postagem publicada.'); lePosts(); } });
      return;
    }
    if (!window.confirm('Apagar "' + p.titulo + '" de vez? Isso não tem volta.')) { return; }
    sb.from('postagens').delete().eq('id', p.id).then(function (r) { if (r.error) { msg(erroTxt(r.error), true); } else { msg('Postagem apagada.'); pf.hidden = true; lePosts(); } });
  });

  // ===== loja =====
  var NOMES = { oculto: 'Oculto', breve: 'Em breve', venda: 'À venda', esgotado: 'Esgotado' };
  function leItens() {
    sb.from('loja_itens').select('*').order('ordem').order('criado_em').then(function (r) {
      if (r.error) { msg(erroTxt(r.error), true); return; }
      itens = r.data || [];
      $('loja-lista').innerHTML = itens.length ? itens.map(function (it, i) {
        return '<div class="adm-item"><div class="txt"><b>' + esc(it.nome) + '</b><small>' + (it.categoria === 'cosmeticos' ? 'Cosmético' : 'Licenciado') + ' · ' + reais(it.preco) + ' · ' + esc(it.id) + '</small></div>' +
          '<span class="adm-selo' + (it.estado === 'venda' ? ' on' : '') + '">' + NOMES[it.estado] + '</span>' +
          '<button type="button" data-led="' + i + '">Editar</button><button type="button" class="perigo" data-lap="' + i + '">Apagar</button></div>';
      }).join('') : '<p class="adm-vazio">Nenhum item cadastrado.</p>';
    });
  }
  var lf = $('loja-form'), editItem = null;
  function abreItem(it) {
    editItem = it || null;
    $('loja-form-tit').textContent = it ? 'Editar item' : 'Novo item';
    lf.id.value = it ? it.id : ''; lf.id.readOnly = !!it; lf.nome.value = it ? it.nome : ''; lf.categoria.value = it ? it.categoria : 'cosmeticos';
    lf.preco.value = it ? (it.preco / 100).toFixed(2) : '0'; lf.estado.value = it ? it.estado : 'oculto'; lf.ordem.value = it ? it.ordem : 0;
    lf.texto.value = it ? it.texto : ''; lf.imagem.value = it && it.imagem ? it.imagem : '';
    lf.hidden = false; (it ? lf.nome : lf.id).focus();
  }
  $('loja-novo').addEventListener('click', function () { abreItem(null); });
  lf.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = { nome: lf.nome.value.trim(), categoria: lf.categoria.value, preco: Math.round((+lf.preco.value || 0) * 100), estado: lf.estado.value,
      ordem: Math.round(+lf.ordem.value || 0), texto: lf.texto.value.trim(), imagem: lf.imagem.value.trim() || null };
    var q;
    if (editItem) { q = sb.from('loja_itens').update(d).eq('id', editItem.id); } else { d.id = lf.id.value.trim(); q = sb.from('loja_itens').insert(d); }
    q.then(function (r) {
      if (r.error) { msg(/duplicate|unique/i.test(r.error.message || '') ? 'Já existe um item com esse código.' : erroTxt(r.error), true); return; }
      lf.hidden = true; msg('Item salvo.'); leItens();
    });
  });
  $('loja-lista').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) { return; }
    var it = itens[+(b.getAttribute('data-led') || b.getAttribute('data-lap'))]; if (!it) { return; }
    if (b.hasAttribute('data-led')) { abreItem(it); return; }
    if (!window.confirm('Apagar o item "' + it.nome + '"? Pedidos antigos dele ficam, sem o vínculo.')) { return; }
    sb.from('loja_itens').delete().eq('id', it.id).then(function (r) { if (r.error) { msg(erroTxt(r.error), true); } else { msg('Item apagado.'); lf.hidden = true; leItens(); } });
  });

  // ===== pedidos (só leitura) =====
  var STATUS = { pendente: 'Pendente', pago: 'Pago', cancelado: 'Cancelado', reembolsado: 'Reembolsado' };
  function lePedidos() {
    sb.from('pedidos').select('*').order('criado_em', { ascending: false }).limit(200).then(function (r) {
      if (r.error) { msg(erroTxt(r.error), true); return; }
      var l = r.data || [];
      $('ped-lista').innerHTML = l.length ? l.map(function (p) {
        return '<div class="adm-item"><div class="txt"><b>' + (p.tipo === 'doacao' ? 'Doação' : esc(p.item_id || '(item apagado)')) + ' · ' + reais(p.valor) + '</b><small>' + esc(new Date(p.criado_em).toLocaleString('pt-BR')) + (p.gateway ? ' · ' + esc(p.gateway) : '') + '</small></div>' +
          '<span class="adm-selo' + (p.status === 'pago' ? ' on' : '') + '">' + (STATUS[p.status] || esc(p.status)) + '</span></div>';
      }).join('') : '<p class="adm-vazio">Nenhum pedido ainda.</p>';
    });
  }
})();
