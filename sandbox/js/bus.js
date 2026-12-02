// Barramento de eventos: TODA a lógica conversa por aqui. SB.bus.on('dano', fn) escuta; SB.bus.emit('dano', {...}) avisa.
// '*' escuta tudo (o log da direita usa isso). Para testar uma regra nova: escute o evento e reaja.
window.SB = window.SB || {};
SB.bus = {
  fs: {},
  on: function (nome, fn) { (this.fs[nome] = this.fs[nome] || []).push(fn); },
  emit: function (nome, dados) {
    dados = dados || {};
    (this.fs[nome] || []).slice().forEach(function (f) { f(dados, nome); });
    (this.fs['*'] || []).slice().forEach(function (f) { f(dados, nome); });
  }
};
