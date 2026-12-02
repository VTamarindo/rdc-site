// Estado salvo (localStorage "sandbox-estado") e estado de execução (SB.rt, não salvo).
SB.novoEstado = function () { return { classe: null, espec: null, nivel: 1, xp: 0, pontos: 0, arvore: {}, slots: [], maestria: { espada: 0, machado: 0, arco: 0 }, arma: 'espada' }; };
SB.estado = SB.novoEstado();
SB.salva = function () { try { localStorage.setItem('sandbox-estado', JSON.stringify(SB.estado)); } catch (e) { /* sem armazenamento */ } };
SB.carrega = function () { try { var t = localStorage.getItem('sandbox-estado'); if (t) { SB.estado = Object.assign(SB.novoEstado(), JSON.parse(t)); } } catch (e) { /* estado ruim: começa do zero */ } };
SB.reseta = function () { SB.estado = SB.novoEstado(); SB.salva(); SB.rt.buffs = []; SB.rt.cds = {}; SB.rt.p.hp = SB.hpMax(); SB.bus.emit('estado:reset'); SB.bus.emit('ui:mudou'); };
SB.rt = { t: 0, p: { x: 380, y: 250, hp: 50, stam: 100, barra: 0, alvo: null, auto: true, face: 0 }, inimigos: [], buffs: [], cds: {}, fx: [], prox: 1, reaparece: true, escala: 1 };
