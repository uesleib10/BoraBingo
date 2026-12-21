'use strict';
const Bingo = (() => {
  const letters = ['B', 'I', 'N', 'G', 'O'];
  const colors = ['#79bdca', '#c4a3df', '#e8bf74', '#8ac7a1', '#eaa28c'];
  const group = n => Math.min(4, Math.floor((n - 1) / 15));
  const fresh = () => ({limit: 75, drawn: [], sound: false, voice: false});
  function hasRandomSource() {
    return typeof globalThis.crypto?.getRandomValues === 'function';
  }
  function randomIndex(size) {
    if (!Number.isInteger(size) || size < 1 || size > 75) throw new RangeError('Invalid draw size');
    if (!hasRandomSource()) throw new Error('Secure random source unavailable');
    // Accept only a whole number of equal-sized groups: no modulo bias.
    const range = 0x100000000;
    const ceiling = range - range % size;
    const sample = new Uint32Array(1);
    do { globalThis.crypto.getRandomValues(sample); } while (sample[0] >= ceiling);
    return sample[0] % size;
  }
  function pick(state) {
    if (!validState(state)) throw new Error('Invalid draw history');
    const called = new Set(state.drawn);
    const available = Array.from({length: 75}, (_, i) => i + 1).filter(n => !called.has(n));
    if (!available.length) return null;
    const value = available[randomIndex(available.length)];
    state.drawn.push(value);
    return value;
  }
  function validState(value) {
    if (!value || value.limit !== 75 || !Array.isArray(value.drawn)) return false;
    return value.drawn.length <= 75 && new Set(value.drawn).size === value.drawn.length && Array.from(value.drawn).every(n => Number.isInteger(n) && n > 0 && n <= 75);
  }
  function chooseVoice(voices) {
    const portuguese = voices.filter(v => /^pt(?:[-_]|$)/i.test(v.lang));
    const score = voice => {
      const name = voice.name.toLowerCase();
      let result = /^pt[-_]br$/i.test(voice.lang) ? 10000 : 0;
      if (/natural|neural|premium|enhanced/.test(name)) result += 1000;
      if (/francisca/.test(name)) result += 160;
      if (/google/.test(name)) result += 120;
      if (/maria/.test(name)) result += 80;
      if (/luciana|vit[oó]ria|camila/.test(name)) result += 60;
      if (/desktop/.test(name)) result -= 10;
      if (voice.localService) result += 5;
      return result;
    };
    return portuguese.sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))[0] || null;
  }
  return {letters, colors, group, fresh, pick, validState, chooseVoice, hasRandomSource, randomIndex};
})();
if (typeof module !== 'undefined') module.exports = Bingo;
if (typeof document !== 'undefined') initializeBingo();

function initializeBingo() {
 const $ = id => document.getElementById(id);
 const navigation = document.querySelector('.topbar');
 function closeNavigation() {
   navigation.classList.remove('nav-open');
   $('nav-toggle').setAttribute('aria-expanded','false');
   $('nav-toggle').setAttribute('aria-label','Abrir menu');
 }
 $('nav-toggle').onclick = () => {
   const open = navigation.classList.toggle('nav-open');
   $('nav-toggle').setAttribute('aria-expanded',String(open));
   $('nav-toggle').setAttribute('aria-label',open ? 'Fechar menu' : 'Abrir menu');
 };
 $('nav-actions').addEventListener('click',event => {
   const button = event.target.closest('button');
   if (button && !button.disabled) {
     closeNavigation();
     if (window.matchMedia('(max-width: 720px)').matches) $('nav-toggle').focus();
   }
 },true);
 document.addEventListener('click',event => {if (!event.target.closest?.('.topbar')) closeNavigation();});
 document.addEventListener('focusin',event => {if (!event.target.closest?.('.topbar')) closeNavigation();});
 document.addEventListener('keydown',event => {
   if (event.key === 'Escape' && navigation.classList.contains('nav-open') && !document.querySelector('dialog[open]')) {
     closeNavigation(); $('nav-toggle').focus();
   }
 });
 window.addEventListener('resize',() => {if (!window.matchMedia('(max-width: 720px)').matches) closeNavigation();});
 const key = 'bingo-local-v1';
 const printing = window.BingoPrint;
 const emptyPrintLedger = () => printing ? printing.emptyLedger() : {keys:[],total:0,lastBatch:[]};
 let state = Bingo.fresh(), busy = false, audioContext, toastTimer;
 state.printed = emptyPrintLedger();
 let roundLocks;
 try {roundLocks = window.navigator?.locks;} catch (_) {}
 let tabGuardStatus = roundLocks?.request ? 'pending' : 'unavailable';
 let guardVersion = 0, releaseRoundLock = null;
 const roundWritable = () => tabGuardStatus === 'owner' || tabGuardStatus === 'unavailable';
 let invalidPrintHistory = false, generatingPrint = false, printablePdf = null, printStorageReady = true;
 let invalidHistory = false, externalChange = false, randomError = !Bingo.hasRandomSource();
 let drawTimer = null, drawVersion = 0, storageWarningShown = false, startupNotice = '';
 let lastSavedText = null;
 try {
   lastSavedText = localStorage.getItem(key);
 } catch (_) { storageWarningShown = true; printStorageReady = false; startupNotice = 'Armazenamento indisponível. A partida ficará apenas nesta aba.'; }
 if (lastSavedText !== null) {
   try {
     const saved = JSON.parse(lastSavedText);
     if (saved && typeof saved === 'object') { state.sound = !!saved.sound; state.voice = !!saved.voice; }
     if (Bingo.validState(saved)) state.drawn = saved.drawn;
     else invalidHistory = true;
     if (saved && Object.prototype.hasOwnProperty.call(saved, 'printed')) {
       state.printed = saved.printed;
       invalidPrintHistory = printing ? !printing.validLedger(saved.printed) : false;
     }
   } catch (_) { invalidHistory = true; }
 }
 function save() {
   if (!roundWritable() || !printStorageReady) return false;
   try { const text = JSON.stringify(state); localStorage.setItem(key, text); lastSavedText = text; return true; }
   catch (_) {
     if (!storageWarningShown) {storageWarningShown = true;toast('Não foi possível salvar. Mantenha esta aba aberta para continuar a partida.');}
     return false;
   }
 }
 function toast(message) { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500); }
 const letter = n => Bingo.letters[Bingo.group(n)];
 const color = n => Bingo.colors[Bingo.group(n)];
 function miniBall(n) { const ball = document.createElement('span'); ball.className = 'mini-ball'; ball.style.setProperty('--ball-color', color(n)); ball.innerHTML = `<small>${letter(n)}</small><b>${n}</b>`; return ball; }
 let recentSignature = null;
 const recentAnimations = new Set();
 function animateRecent(node, frames, options, cleanup = () => {}) {
   try {
     const animation = node.animate(frames, options);
     if (!animation?.finished) {cleanup();return;}
     recentAnimations.add(animation);
     const finish = () => { recentAnimations.delete(animation); cleanup(); };
     animation.finished.then(finish, finish);
   } catch (_) { cleanup(); }
 }
 function renderRecentBalls() {
   const container = $('recent-balls');
   const numbers = state.drawn.slice(-5).reverse();
   const signature = numbers.join(',');
   if (signature === recentSignature) return;
   const animate = recentSignature !== null && numbers.length > 0 &&
     document.visibilityState !== 'hidden' && typeof container.animate === 'function' &&
     !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   const oldNodes = new Map(Array.from(container.children)
     .filter(node => !node.classList.contains('recent-exit'))
     .map(node => [node.dataset.recentKey, node]));
   const positions = animate ? new Map(Array.from(oldNodes, ([key, node]) => [key, node.getBoundingClientRect()])) : new Map();
   const containerRect = animate ? container.getBoundingClientRect() : null;
   recentAnimations.forEach(animation => animation.cancel());
   recentAnimations.clear();
   const nextNodes = numbers.map((n, i) => {
     const key = `ball-${n}`;
     const ball = oldNodes.get(key) || miniBall(n);
     ball.dataset.recentKey = key;
     ball.setAttribute('role', 'listitem');
     ball.setAttribute('aria-label', `${letter(n)} ${n}${i === 0 ? ', última sorteada' : ''}`);
     return ball;
   });
   for (let i = numbers.length; i < 5; i++) {
     const key = `slot-${i}`;
     const slot = oldNodes.get(key) || document.createElement('span');
     slot.dataset.recentKey = key; slot.className = 'recent-slot';
     slot.setAttribute('aria-hidden', 'true'); slot.textContent = '·';
     nextNodes.push(slot);
   }
   container.replaceChildren(...nextNodes);
   container.setAttribute('aria-label', numbers.length ? 'Últimas cinco bolas, da mais recente à mais antiga' : 'Nenhuma bola sorteada');
   recentSignature = signature;
   if (!animate || !containerRect.width) return;
   const timing = {duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)'};
   const nextPositions = nextNodes.map(node => node.getBoundingClientRect());
   const step = nextPositions[1].left - nextPositions[0].left;
   nextNodes.forEach((node, i) => {
     const previous = positions.get(node.dataset.recentKey);
     if (previous) {
       const x = previous.left - nextPositions[i].left;
       const y = previous.top - nextPositions[i].top;
       if (Math.abs(x) > .5 || Math.abs(y) > .5) animateRecent(node, [
         {transform: `translate(${x}px,${y}px)`}, {transform: 'translate(0,0)'}
       ], timing);
     } else if (node.classList.contains('mini-ball')) {
       animateRecent(node, [
         {opacity: 0, transform: `translateX(${-step * .65}px) scale(.88)`},
         {opacity: 1, transform: 'translateX(0) scale(1)'}
       ], timing);
     }
   });
   const nextKeys = new Set(nextNodes.map(node => node.dataset.recentKey));
   oldNodes.forEach((node, key) => {
     if (nextKeys.has(key) || !node.classList.contains('mini-ball')) return;
     const box = positions.get(key);
     node.classList.add('recent-exit'); node.setAttribute('aria-hidden', 'true');
     node.removeAttribute('role');
     node.style.left = `${box.left - containerRect.left}px`;
     node.style.top = `${box.top - containerRect.top}px`;
     container.append(node);
     animateRecent(node, [
       {opacity: 1, transform: 'translateX(0) scale(1)'},
       {opacity: 0, transform: `translateX(${step * .65}px) scale(.9)`}
     ], {duration: 360, easing: 'ease-out'}, () => node.remove());
   });
 }
 function drawBoard() {
   const board = $('number-board'); board.replaceChildren();
   for (let row = 0; row < 5; row++) {
     const rowEl = document.createElement('div'); rowEl.className = 'board-row';
     rowEl.style.setProperty('--row-color', Bingo.colors[row]);
     const head = document.createElement('div'); head.className = 'row-letter'; head.textContent = Bingo.letters[row]; rowEl.append(head);
     for (let c = 1; c <= 15; c++) {
       const n = row * 15 + c;
       const cell = document.createElement('div'); cell.id = `cell-${n}`; cell.className = 'number-cell'; cell.textContent = n;
       rowEl.append(cell);
     }
     board.append(rowEl);
   }
 }
 function render() {
   const count = state.drawn.length, last = state.drawn.at(-1);
   const tabBlocked = !roundWritable();
   document.querySelectorAll('.max-label').forEach(el => el.textContent = state.limit);
   $('draw-count').textContent = String(count).padStart(2, '0');
   $('progress').style.width = `${count / state.limit * 100}%`;
   $('draw-progress').setAttribute('aria-valuemax', state.limit);
   $('draw-progress').setAttribute('aria-valuenow', count);
   $('draw-progress').setAttribute('aria-valuetext', `${count} de ${state.limit} bolas sorteadas`);
   $('draw-button').disabled = tabBlocked || busy || generatingPrint || invalidHistory || externalChange || randomError || count === state.limit;
   $('reset-button').disabled = tabBlocked || busy || generatingPrint;
   $('settings-button').disabled = tabBlocked || busy || generatingPrint || invalidHistory || externalChange;
   $('sound').disabled = tabBlocked || invalidHistory || externalChange;
   $('history-button').disabled = busy;
   $('help-button').disabled = busy || generatingPrint;
   $('print-button').disabled = tabBlocked || !printing || busy || generatingPrint || invalidHistory || externalChange || randomError;
   $('generate-cards').disabled = tabBlocked || !printing || generatingPrint || busy || invalidHistory || invalidPrintHistory || externalChange || randomError || !printStorageReady;
   $('print-quantity').disabled = generatingPrint;
   $('close-print').disabled = generatingPrint;
   $('download-cards').disabled = tabBlocked || generatingPrint || externalChange || invalidHistory || invalidPrintHistory;
   $('draw-label').textContent = tabGuardStatus === 'pending' ? 'Aguarde…' : tabGuardStatus === 'blocked' ? 'Aberto em outra aba' : randomError ? 'Sorteio indisponível' : externalChange ? 'Recarregue a página' : invalidHistory ? 'Inicie uma nova partida' : busy ? 'Sorteando…' : count === state.limit ? 'Sorteio concluído' : 'Sortear';
   $('draw-hint').textContent = count === state.limit ? 'Inicie uma nova partida para jogar de novo' : 'Pressione espaço para sortear';
   $('last-announcement').textContent = last ? `Última bola: ${letter(last)} ${last}. ${count} de ${state.limit} sorteadas.` : 'Aguardando sorteio';
   $('drawn-ball-wrap').classList.toggle('visible', !!last && !busy);
   if (last) { $('ball-letter').textContent = letter(last); $('ball-number').textContent = last; $('drawn-ball').style.setProperty('--ball-color', color(last)); }
   renderRecentBalls();
   const called = new Set(state.drawn);
   for (let n = 1; n <= state.limit; n++) {const el = $(`cell-${n}`); el.classList.toggle('called', called.has(n)); el.classList.toggle('latest', n === last); el.setAttribute('aria-label', `${letter(n)} ${n}${n === last ? ', última bola' : called.has(n) ? ', sorteado' : ', disponível'}`);}
   $('board-summary').textContent = `${count} de ${state.limit} sorteados`;
   $('sound').setAttribute('aria-pressed', state.sound); $('sound').setAttribute('aria-label', state.sound ? 'Desativar sons' : 'Ativar sons'); $('sound').title = state.sound ? 'Desativar sons' : 'Ativar sons';
 }
 function prepareAudio() {
   if (!state.sound) return;
   try { const Audio = window.AudioContext || window.webkitAudioContext; if (!Audio) return; audioContext ||= new Audio(); if (audioContext.state === 'suspended') audioContext.resume().catch(() => {}); } catch (_) {}
 }
 function chime() {
   if (!state.sound || !audioContext) return;
   try { [523.25, 659.25, 783.99].forEach((freq, i) => {const oscillator = audioContext.createOscillator(), gain = audioContext.createGain(); oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.frequency.value = freq; const time = audioContext.currentTime + i * .09; gain.gain.setValueAtTime(.0001, time);gain.gain.exponentialRampToValueAtTime(.075, time + .01);gain.gain.exponentialRampToValueAtTime(.0001, time + .4);oscillator.start(time);oscillator.stop(time + .45);}); } catch (_) {}
 }
 const synthesis = window.speechSynthesis;
 let narrationVoice = null, narrationVersion = 0;
 function availableVoices() { try { return synthesis?.getVoices() || []; } catch (_) { return []; } }
 function stopNarration() { narrationVersion++; try { synthesis?.cancel(); } catch (_) {} }
 function updateNarrationVoice() {
   narrationVoice = Bingo.chooseVoice(availableVoices());
   $('voice-name').textContent = narrationVoice ? `Voz: ${narrationVoice.name.replace(/^Microsoft\s+|^Google\s+/i, '').replace(/\s*[-–]?\s*(?:Online.*|Desktop.*)$/i, '')}` : synthesis ? 'Português do Brasil' : 'Voz indisponível neste navegador';
   $('test-voice').disabled = !synthesis;
 }
 function speakMessage(text) {
   if (!synthesis) return;
   try {
   updateNarrationVoice();
   stopNarration();
   const version = narrationVersion;
   const makeSpeech = voice => {
     const speech = new SpeechSynthesisUtterance(text);
     speech.lang = voice?.lang || 'pt-BR';
     speech.rate = .95;
     speech.pitch = 1;
     speech.volume = 1;
     if (voice) speech.voice = voice;
     return speech;
   };
   const speech = makeSpeech(narrationVoice);
   const selected = narrationVoice;
   speech.onerror = event => {
     if (version !== narrationVersion || !selected || selected.localService || !['network', 'voice-unavailable', 'synthesis-failed', 'synthesis-unavailable'].includes(event.error)) return;
     const fallback = Bingo.chooseVoice(availableVoices().filter(v => v.localService));
     if (fallback) { try { synthesis.speak(makeSpeech(fallback)); } catch (_) {} }
   };
   synthesis.speak(speech);
   } catch (_) { toast('A voz está indisponível. O sorteio continua normalmente.'); }
 }
 function announce(n) {
   if (!state.voice) return;
   const pronunciation = {B: 'Bê', I: 'I', N: 'Êne', G: 'Gê', O: 'Ó'};
   speakMessage(`${pronunciation[letter(n)]}. ${n}.`);
 }
 try { synthesis?.addEventListener('voiceschanged', updateNarrationVoice); } catch (_) {}
 updateNarrationVoice();
 $('test-voice').onclick = () => speakMessage('Bê. Quinze. Ó. Sessenta e um.');
 $('settings-dialog').addEventListener('close', stopNarration);
 function cancelPendingDraw() {
   clearTimeout(drawTimer); drawTimer = null; drawVersion++;
   busy = false; $('machine-stage').classList.remove('spinning');
 }
 function pauseForExternalChange() {
   cancelPendingDraw(); stopNarration(); externalChange = true; render();
   toast('A partida mudou em outra aba. Recarregue a página para continuar.');
 }
 function currentRoundUnchanged() {
   if (!roundWritable()) return false;
   try {
     if (localStorage.getItem(key) !== lastSavedText) {pauseForExternalChange();return false;}
   } catch (_) { /* Storage may be unavailable; the current in-memory round still works. */ }
   return !externalChange;
 }
 function beginRoundOwnership() {
   if (!roundLocks?.request) return;
   const version = ++guardVersion;
   tabGuardStatus = 'pending'; render();
   const unavailable = () => {if (version === guardVersion) {tabGuardStatus = 'unavailable';render();}};
   try {
     // One live writer per storage bucket, including all preferences and resets.
     const request = roundLocks.request('bora-bingo:' + key, {mode:'exclusive',ifAvailable:true}, lock => {
       if (version !== guardVersion) return;
       if (!lock) {
         tabGuardStatus = 'blocked'; render();
         toast('O Bora Bingo já está ativo em outra aba. Use a primeira aba ou feche-a e recarregue esta.');
         return;
       }
       tabGuardStatus = 'owner';
       currentRoundUnchanged(); render();
       return new Promise(resolve => {releaseRoundLock = resolve;});
     });
     Promise.resolve(request).catch(unavailable);
   } catch (_) {unavailable();}
 }
 window.addEventListener('pagehide', () => {
   if (!roundLocks?.request) return;
   ++guardVersion; tabGuardStatus = 'pending';cancelPendingDraw();
   if (releaseRoundLock) {releaseRoundLock();releaseRoundLock = null;}
   render();
 });
 window.addEventListener('pageshow', event => {if (event.persisted) beginRoundOwnership();});
 window.addEventListener('storage', event => {
   if ((event.key === key || event.key === null) && event.newValue !== lastSavedText) pauseForExternalChange();
 });
 function draw() {
   if (busy || generatingPrint || invalidHistory || externalChange || randomError || state.drawn.length >= state.limit || document.querySelector('dialog[open]')) return;
   if (!currentRoundUnchanged()) return;
   busy = true; prepareAudio(); $('machine-stage').classList.add('spinning'); render();
   const version = ++drawVersion;
   drawTimer = setTimeout(() => {
     if (version !== drawVersion) return;
     drawTimer = null;
     let n = null;
     try {
       if (!currentRoundUnchanged()) return;
       n = Bingo.pick(state);
       if (n !== null) save();
     } catch (_) {
       randomError = true;
       toast('Não foi possível realizar o sorteio com segurança. Recarregue a página.');
     } finally {
       busy = false; $('machine-stage').classList.remove('spinning'); render();
     }
     if (n !== null) {
       chime(); announce(n);
       if (state.drawn.length === state.limit) toast('Partida completa! Todas as bolas foram sorteadas.');
     }
   }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 250 : 2500);
 }
 function reset() {
   if (!roundWritable()) return;
   cancelPendingDraw(); stopNarration(); state.drawn = [];
   state.printed = emptyPrintLedger();
   invalidPrintHistory = false; printablePdf = null;
   invalidHistory = false; externalChange = false; randomError = !Bingo.hasRandomSource();
   save(); drawBoard(); render();
 }
 $('draw-button').addEventListener('click', draw);
 document.addEventListener('keydown', event => { if (event.code !== 'Space' || event.repeat || /INPUT|SELECT|TEXTAREA|BUTTON|A/.test(event.target.tagName) || document.querySelector('dialog[open]')) return;event.preventDefault();draw(); });
 document.querySelectorAll('.close-button').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
 document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', e => { if (e.target !== dialog || dialog.id === 'print-dialog' && generatingPrint) return; const rect = dialog.getBoundingClientRect(); if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close(); }));
 $('reset-button').onclick = () => { if (!roundWritable() || busy || generatingPrint) return; if (state.drawn.length || state.printed?.total || invalidPrintHistory || invalidHistory || externalChange) $('reset-dialog').showModal(); };
 $('cancel-reset').onclick = () => $('reset-dialog').close();
 $('confirm-reset').onclick = () => { reset(); $('reset-dialog').close(); };
 $('sound').onclick = () => { if (invalidHistory || externalChange || !currentRoundUnchanged()) return;state.sound = !state.sound; prepareAudio(); chime();save();render(); };
 $('settings-button').onclick = () => { if (busy || invalidHistory || externalChange || !currentRoundUnchanged()) return;updateNarrationVoice(); $('voice-toggle').checked = state.voice; $('sound-toggle').checked = state.sound;$('settings-dialog').showModal(); };
 $('save-settings').onclick = () => {
   if (invalidHistory || externalChange || !currentRoundUnchanged()) return;
   state.voice = $('voice-toggle').checked;state.sound = $('sound-toggle').checked;
   if (state.voice && !('speechSynthesis' in window)) toast('Este navegador não oferece anúncio por voz.');
   prepareAudio();save();render();$('settings-dialog').close();
 };
 $('history-button').onclick = () => {if (busy) return;const history = $('full-history');history.replaceChildren();if (!state.drawn.length) history.textContent = 'Aguardando a primeira bola.';state.drawn.forEach((n, i) => {const item = document.createElement('div');item.className = 'history-item';item.append(miniBall(n));const order = document.createElement('small');order.textContent = `${i + 1}ª bola`;item.append(order);history.append(item);});$('history-dialog').showModal();};
 $('help-button').onclick = () => {if (!busy && !generatingPrint) $('help-dialog').showModal();};
 $('help-dismiss').onclick = () => $('help-dialog').close();
 function printStatus(message, error = false) {
   $('print-status').textContent = message; $('print-status').classList.toggle('error', error);
 }
 function updatePrintPanel() {
   const ledger = state.printed, quantity = Number($('print-quantity').value);
   const validQuantity = Number.isInteger(quantity) && quantity >= 1 && quantity <= (printing?.MAX_BATCH || 500);
   $('print-pages').textContent = validQuantity ? `${Math.ceil(quantity / 4)} ${Math.ceil(quantity / 4) === 1 ? 'folha' : 'folhas'}` : 'De 1 a 500 cartelas';
   const lastBatch = !invalidPrintHistory && ledger?.lastBatch || [];
   $('print-result').hidden = !lastBatch.length;
   $('print-dialog').classList.toggle('has-pdf', !!lastBatch.length);
   if (lastBatch.length) $('print-summary').textContent = `${lastBatch.length} ${lastBatch.length === 1 ? 'cartela' : 'cartelas'} · ${Math.ceil(lastBatch.length / 4)} ${Math.ceil(lastBatch.length / 4) === 1 ? 'folha' : 'folhas'}`;
 }
 $('print-quantity').addEventListener('input', updatePrintPanel);
 $('print-dialog').addEventListener('cancel', event => {if (generatingPrint) event.preventDefault();});
 $('print-button').onclick = () => {
   if (!printing || busy || generatingPrint || invalidHistory || externalChange || randomError || !currentRoundUnchanged()) return;
   printStatus(invalidPrintHistory ? 'O registro de cartelas está inválido. Inicie uma nova partida para gerar com segurança.' : !printStorageReady ? 'Permita o armazenamento neste navegador para manter as cartelas únicas entre lotes e recargas.' : '', invalidPrintHistory || !printStorageReady);
   updatePrintPanel(); render(); $('print-dialog').showModal();
 };
 $('generate-cards').onclick = async () => {
   if (!printing || busy || generatingPrint || invalidHistory || invalidPrintHistory || externalChange || randomError || !printStorageReady || !currentRoundUnchanged()) return;
   const quantity = Number($('print-quantity').value);
   if (!Number.isInteger(quantity) || quantity < 1 || quantity > printing.MAX_BATCH) {printStatus('Informe uma quantidade inteira de 1 a 500.', true);return;}
   generatingPrint = true; render(); printStatus('Preparando suas cartelas…');
   const version = drawVersion;
   try {
     await new Promise(resolve => setTimeout(resolve, 0));
     if (version !== drawVersion || !currentRoundUnchanged()) {printStatus('A partida mudou. Recarregue a página.', true);return;}
     const batch = printing.createBatch(quantity, state.printed, Bingo.randomIndex);
     const bytes = printing.createPdf(batch.cards, window.jspdf?.jsPDF, window.BingoPrintArt);
     if (version !== drawVersion || !currentRoundUnchanged()) {printStatus('A partida mudou. Nenhum lote foi liberado.', true);return;}
     const previous = state.printed;
     state.printed = batch.ledger;
     if (!save()) {state.printed = previous;throw new Error('Não foi possível salvar o registro. Nenhuma cartela foi liberada. Verifique o espaço e as permissões do navegador.');}
     printablePdf = {bytes,filename:printing.pdfFilename(batch.cards)};
     printStatus(''); updatePrintPanel();
   } catch (error) {printStatus(error.message || 'Não foi possível gerar as cartelas. Tente novamente.', true);}
   finally {generatingPrint = false; render();}
 };
 $('download-cards').onclick = () => {
   if (!printing || generatingPrint || invalidHistory || invalidPrintHistory || externalChange || !currentRoundUnchanged()) return;
   try {
     const cards = state.printed.lastBatch;
     if (!cards.length) return;
     if (!printablePdf) printablePdf = {bytes:printing.createPdf(cards, window.jspdf?.jsPDF, window.BingoPrintArt), filename:printing.pdfFilename(cards)};
     const url = URL.createObjectURL(new Blob([printablePdf.bytes], {type:'application/pdf'}));
     const link = document.createElement('a'); link.href = url; link.download = printablePdf.filename;
     document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
   } catch (_) {printStatus('Não foi possível baixar o PDF. Tente novamente.', true);}
 };
 // Decorative balls are built locally; no external images or services are required.
 const svgNS = 'http://www.w3.org/2000/svg';
 Array.from({length: 22}, (_, i) => {
   const angle = i * 2.39996, radius = 16 + Math.sqrt(i / 22) * 93;
   const x = 300 + Math.cos(angle) * radius, y = 274 + Math.sin(angle) * radius * .48;
   const g = document.createElementNS(svgNS, 'g');g.style.animationDelay = `${i * -.07}s`;
   const circle = document.createElementNS(svgNS, 'circle');circle.setAttribute('cx', x);circle.setAttribute('cy', y);circle.setAttribute('r', 18);circle.setAttribute('fill', Bingo.colors[i % 5]);circle.setAttribute('stroke', '#ffffff35');g.append(circle);
   const inner = document.createElementNS(svgNS, 'circle');inner.setAttribute('cx', x - 1);inner.setAttribute('cy', y - 2);inner.setAttribute('r', 10);inner.setAttribute('fill', '#eef3e9');g.append(inner);
   const text = document.createElementNS(svgNS, 'text');text.setAttribute('x', x - 1);text.setAttribute('y', y + 2);text.setAttribute('text-anchor', 'middle');text.setAttribute('fill', '#263637');text.setAttribute('font-size', '10');text.setAttribute('font-family', 'sans-serif');text.setAttribute('font-weight', '700');text.textContent = String((i * 7) % 75 + 1);g.append(text);$('cage-balls').append(g);
 });
 drawBoard();render();
 beginRoundOwnership();
 if (invalidHistory) toast('Histórico salvo inválido. Inicie uma nova partida para sortear.');
 else if (randomError) toast('O gerador de sorteios está indisponível neste navegador.');
 else if (startupNotice) toast(startupNotice);
}
