// Romance de Cavalaria · monta uma postagem do painel (noticias/ver.html?p=<slug>) com o mesmo visual das páginas fixas.
// O texto é sempre escapado: só a marcação abaixo vira formatação (é a mesma que o painel explica ao editar).
//   ## ✦ Título        seção (o primeiro símbolo, se houver, vai para o círculo ao lado)
//   parágrafo          linhas juntas; linha em branco separa blocos
//   - item             lista
//   Antes: … / Agora:  as duas linhas seguidas viram a caixa Antes/Agora
//   > texto            nota em destaque
//   ![legenda](url)    imagem (https ou um caminho do site)
//   **negrito**
// Seções especiais: "## Pontos em aberto" (cada "- **Título** texto" vira um cartão com Opinar) e
// "## O que mudou desde então" (cada "- AAAA-MM-DD texto" vira uma linha datada).
(function () {
  'use strict';
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rico(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function data(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? (+m[3]) + ' de ' + MESES[+m[2] - 1] + ' de ' + m[1] : ''; }
  // só https:// ou caminho do próprio site (sem javascript:, data: etc.)
  function url(u) { u = String(u || '').trim(); return /^https:\/\//i.test(u) || /^[a-z0-9_\-./]+$/i.test(u) ? u : ''; }
  function semMarca(t) { return String(t).replace(/\*\*/g, ''); }

  // divide o corpo em seções { icone, titulo, blocos[] }; o que vem antes do primeiro ## fica numa seção sem título
  function secoes(corpo) {
    var l = [], atual = { icone: '', titulo: '', blocos: [] };
    String(corpo || '').replace(/\r/g, '').split(/\n\s*\n/).forEach(function (b) {
      b = b.trim(); if (!b) { return; }
      var h = /^##\s+(.+)$/.exec(b.split('\n')[0]);
      if (h) {
        if (atual.titulo || atual.blocos.length) { l.push(atual); }
        var t = h[1].trim(), m = /^([^\s\wÀ-ɏ*]{1,2})\s+(.+)$/.exec(t);
        atual = { icone: m ? m[1] : '', titulo: m ? m[2] : t, blocos: [] };
        var resto = b.split('\n').slice(1).join('\n').trim(); if (resto) { atual.blocos.push(resto); }
      } else { atual.blocos.push(b); }
    });
    if (atual.titulo || atual.blocos.length) { l.push(atual); }
    return l;
  }
  function bloco(b) {
    var l = b.split('\n');
    if (l.every(function (x) { return /^- /.test(x); })) { return '<ul>' + l.map(function (x) { return '<li>' + rico(x.slice(2)) + '</li>'; }).join('') + '</ul>'; }
    if (l.length === 2 && /^Antes:\s*/.test(l[0]) && /^Agora:\s*/.test(l[1])) {
      return '<div class="nt-antes"><div><small>Antes</small>' + rico(l[0].replace(/^Antes:\s*/, '')) + '</div><div class="agora"><small>Agora</small>' + rico(l[1].replace(/^Agora:\s*/, '')) + '</div></div>';
    }
    if (l.every(function (x) { return /^>\s?/.test(x); })) { return '<p class="nt-nota">' + l.map(function (x) { return rico(x.replace(/^>\s?/, '')); }).join('<br>') + '</p>'; }
    var im = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(b);
    if (im && url(im[2])) { return '<figure class="nt-fig"><img src="' + esc(url(im[2])) + '" alt="' + esc(im[1]) + '" loading="lazy">' + (im[1] ? '<figcaption>' + esc(im[1]) + '</figcaption>' : '') + '</figure>'; }
    return '<p>' + l.map(rico).join('<br>') + '</p>';
  }
  function itensDe(s) { return s.blocos.join('\n').split('\n').filter(function (x) { return /^- /.test(x); }).map(function (x) { return x.slice(2); }); }

  // devolve { indice, partes, depois, aberto } em HTML
  function monta(corpo) {
    var S = secoes(corpo), partes = [], depois = '', aberto = '', ind = [];
    S.forEach(function (s) {
      var nome = s.titulo.toLowerCase();
      if (nome === 'pontos em aberto') {
        aberto = '<section class="nt-aberto" id="aberto"><h2>Pontos em aberto</h2><p>A sua opinião pesa aqui.</p><div class="nt-cards">' + itensDe(s).map(function (x) {
          var m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(x), t = m ? m[1] : x, tx = m ? m[2] : '';
          return '<article><h3>' + esc(t) + '</h3>' + (tx ? '<p>' + rico(tx) + '</p>' : '') + '<button type="button" class="btn ghost" data-opinar="' + esc(t) + '">Opinar</button></article>';
        }).join('') + '</div></section>';
        return;
      }
      if (nome === 'o que mudou desde então') {
        depois = '<section class="nt-depois"><h2>O que mudou desde então</h2><ol>' + itensDe(s).map(function (x) {
          var m = /^(\d{4}-\d{2}-\d{2})\s+(.*)$/.exec(x);
          return '<li>' + (m ? '<time datetime="' + m[1] + '">' + data(m[1]) + '</time> ' + rico(m[2]) : rico(x)) + '</li>';
        }).join('') + '</ol></section>';
        return;
      }
      var id = 'p' + (partes.length + 1);
      if (s.titulo) { ind.push('<a href="#' + id + '">' + esc(semMarca(s.titulo)) + '</a>'); }
      partes.push('<section class="nt-parte" id="' + id + '"><div class="nt-ic" aria-hidden="true">' + esc(s.icone) + '</div><div class="nt-corpo">' +
        (s.titulo ? '<h2>' + rico(s.titulo) + '</h2>' : '') + s.blocos.map(bloco).join('') + '</div></section>');
    });
    if (aberto) { ind.push('<a href="#aberto">Pontos em aberto</a>'); }
    ind.push('<a href="#feedback">Feedback</a>');
    return { indice: ind.join(''), partes: partes.join('\n'), depois: depois, aberto: aberto };
  }

  window.NoticiaDB = { monta: monta, esc: esc, rico: rico, data: data, url: url };
})();
