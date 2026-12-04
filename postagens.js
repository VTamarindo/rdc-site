// Romance de Cavalaria · as novidades do site, lidas do Supabase (tabela public.postagens, editada no painel admin.html).
// O banco é a fonte: as publicadas aparecem no carrossel da página inicial e na lista de Novidades. As "fixas" abrem a página
// própria (noticias/<slug>.html, por ter tabela ou forja); as outras abrem noticias/ver.html?p=<slug>.
// Para abrir rápido, a última lista fica guardada no navegador; sem banco e sem cópia, valem as notícias fixas de noticias.js.
//   window.POSTAGENS          Promise com a lista nova do banco (null se não deu para ler)
//   window.POSTAGENS_JA(fix)  a lista para mostrar agora: a cópia guardada, ou fix (noticias.js)
//   window.POSTAGENS_CARTAO   o HTML de um cartão da lista de Novidades
(function () {
  'use strict';
  var S = window.SITE || {}, eu = document.currentScript && document.currentScript.src;
  var raiz = eu ? new URL('.', eu).href : ''; // a raiz do site, também nas páginas de noticias/
  var GUARDA = 'rdc-postagens-v2';
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function data(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? (+m[3]) + ' de ' + MESES[+m[2] - 1] + ' de ' + m[1] : ''; }

  function item(p) {
    return { jogo: p.jogo, data: p.data, titulo: p.titulo, texto: p.resumo, simbolo: p.simbolo, tom: p.tom, imagem: p.imagem || '', cena: (p.cena || []).slice(0, 5),
      link: raiz + 'noticias/' + (p.fixa ? p.slug + '.html' : 'ver.html?p=' + encodeURIComponent(p.slug)), botao: 'Ler a notícia' };
  }
  window.POSTAGENS = (!S.supabaseUrl || !S.supabaseKey || !window.fetch) ? Promise.resolve(null) :
    fetch(S.supabaseUrl + '/rest/v1/postagens?select=slug,titulo,resumo,jogo,tom,simbolo,data,fixa,cena,imagem&publicada=eq.true&order=data.desc,criado_em.desc&limit=60',
      { headers: { apikey: S.supabaseKey, Authorization: 'Bearer ' + S.supabaseKey } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (l) {
        if (!Array.isArray(l)) { return null; }
        l = l.map(item);
        try { localStorage.setItem(GUARDA, JSON.stringify(l)); } catch (e) { /* sem espaço: tudo bem */ }
        return l;
      }, function () { return null; });

  window.POSTAGENS_JA = function (fixas) {
    try { var l = JSON.parse(localStorage.getItem(GUARDA)); if (Array.isArray(l)) { return l; } } catch (e) { /* cópia estragada */ }
    return fixas || [];
  };

  // figuras do topo: o tamanho vem da própria imagem (as páginas fixas gravam no HTML)
  window.POSTAGENS_FIGURAS = function (el) {
    Array.prototype.forEach.call((el || document).querySelectorAll('img[data-fig]'), function (im) {
      function poe() { im.style.setProperty('--w', im.naturalWidth); im.style.setProperty('--h', im.naturalHeight); }
      if (im.complete && im.naturalWidth) { poe(); } else { im.addEventListener('load', poe); }
    });
  };
  window.POSTAGENS_CARTAO = function (n, pasta) {
    var c = (n.cena || []).map(function (x) { return '<img src="' + pasta + 'img/' + esc(x) + '.png" alt="" loading="lazy" data-fig>'; }).join('');
    return '<a class="nt-item tom-' + esc(n.tom) + '" href="' + esc(n.link) + '"><div class="nt-mini">' +
      (c ? '<div class="nt-cena" aria-hidden="true">' + c + '</div>' : '<div class="nt-simb" aria-hidden="true">' + esc(n.simbolo) + '</div>') +
      '</div><div class="body"><p class="meta"><span class="tag on">' + esc(n.jogo) + '</span> <time datetime="' + esc(n.data) + '">' + data(n.data) + '</time></p><h2>' + esc(n.titulo) + '</h2><p>' + esc(n.texto) + '</p></div></a>';
  };

  // lista de Novidades (noticias/index.html): troca as fixas pela lista do banco (a cópia na hora, a nova quando chegar)
  var grade = document.querySelector('.nt-lista .nt-grade');
  if (grade) {
    var poe = function (l) { if (l && l.length) { grade.innerHTML = l.map(function (n) { return window.POSTAGENS_CARTAO(n, ''); }).join('\n'); window.POSTAGENS_FIGURAS(grade); } };
    try { var g = JSON.parse(localStorage.getItem(GUARDA)); if (Array.isArray(g)) { poe(g); } } catch (e) { /* sem cópia */ }
    window.POSTAGENS.then(poe);
  }
})();
