// Romance de Cavalaria · as postagens feitas no painel do dono (admin.html), lidas do Supabase (tabela public.postagens).
// Só as publicadas chegam aqui (as regras do banco escondem os rascunhos). Sem internet, o site segue com as notícias fixas.
// window.POSTAGENS: Promise com a lista no formato do carrossel (o mesmo de noticias.js).
(function () {
  'use strict';
  var S = window.SITE || {}, eu = document.currentScript && document.currentScript.src;
  var raiz = eu ? new URL('.', eu).href : ''; // a raiz do site, também nas páginas de noticias/
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function data(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? (+m[3]) + ' de ' + MESES[+m[2] - 1] + ' de ' + m[1] : ''; }

  window.POSTAGENS = (!S.supabaseUrl || !S.supabaseKey || !window.fetch) ? Promise.resolve([]) :
    fetch(S.supabaseUrl + '/rest/v1/postagens?select=slug,titulo,resumo,jogo,tom,simbolo,data&publicada=eq.true&order=data.desc,criado_em.desc&limit=50',
      { headers: { apikey: S.supabaseKey, Authorization: 'Bearer ' + S.supabaseKey } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (l) {
        return (Array.isArray(l) ? l : []).map(function (p) {
          return { jogo: p.jogo, data: p.data, titulo: p.titulo, texto: p.resumo, simbolo: p.simbolo, tom: p.tom, imagem: '', cena: [], link: raiz + 'noticias/ver.html?p=' + encodeURIComponent(p.slug), botao: 'Ler a notícia' };
        });
      }, function () { return []; });

  // cópia da última resposta no navegador: a página inicial monta na hora com ela, sem esperar o banco
  // (uma postagem nova aparece na visita seguinte ou ao recarregar)
  var GUARDA = 'rdc-postagens';
  window.POSTAGENS.then(function (l) { try { localStorage.setItem(GUARDA, JSON.stringify(l)); } catch (e) { /* sem espaço: tudo bem */ } });
  function guardadas() { try { var l = JSON.parse(localStorage.getItem(GUARDA)); return Array.isArray(l) ? l : []; } catch (e) { return []; } }

  // junta com as notícias fixas, a mais nova primeiro (na hora, com a cópia guardada)
  window.POSTAGENS_JUNTA = function (fixas) {
    return guardadas().concat(fixas || []).sort(function (a, b) { return a.data < b.data ? 1 : a.data > b.data ? -1 : 0; });
  };

  // na lista de Novidades (noticias/index.html): põe os cartões das postagens antes das fixas
  var grade = document.querySelector('.nt-lista .nt-grade');
  if (grade) {
    window.POSTAGENS.then(function (l) {
      grade.insertAdjacentHTML('afterbegin', l.map(function (n) {
        return '<a class="nt-item tom-' + esc(n.tom) + '" href="' + esc(n.link) + '"><div class="nt-mini"><div class="nt-simb" aria-hidden="true">' + esc(n.simbolo) + '</div></div>' +
          '<div class="body"><p class="meta"><span class="tag on">' + esc(n.jogo) + '</span> <time datetime="' + esc(n.data) + '">' + data(n.data) + '</time></p><h2>' + esc(n.titulo) + '</h2><p>' + esc(n.texto) + '</p></div></a>';
      }).join('\n'));
    });
  }
})();
