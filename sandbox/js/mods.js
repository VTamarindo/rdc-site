// Junta todos os bônus (classe, especialização, árvore, maestria, buffs) em um objeto só: { dano, haste, crit, hp, def }.
// Dano e haste são frações (0.1 = +10%). É a ÚNICA função que a lógica consulta para saber "quanto vale o personagem".
SB.mods = function () {
  var E = SB.estado, C = SB.cfg, m = { dano: 0, haste: 0, crit: 0, hp: 0, def: 0 };
  function soma(o, n) { for (var k in (o || {})) { m[k] = (m[k] || 0) + o[k] * (n || 1); } }
  if (E.classe) { soma(C.classes[E.classe].mods); }
  if (E.classe && E.espec) { soma(C.espec[E.classe][E.espec].mods); }
  Object.keys(E.arvore).forEach(function (id) { if (C.arvore.nos[id]) { soma(C.arvore.nos[id].mods, E.arvore[id]); } });
  var nm = SB.nivelMaestria(E.arma) - 1; soma(C.maestria.porNivel, nm);
  SB.rt.buffs.forEach(function (b) { soma(b.mods); });
  m.hp += (C.jogador.hpPorNivel) * (E.nivel - 1);
  return m;
};
SB.hpMax = function () { return SB.cfg.jogador.hp + SB.mods().hp; };
