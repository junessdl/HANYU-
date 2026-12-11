const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sections = {vocab:'ຄຳສັບ',dialog:'ບົດສົນທະນາ',reading:'ເລື່ອງອ່ານ',practice:'ແບບຝຶກຫັດ'};
const link = (day, section = 'vocab') => '#'+day+'/'+section;
const speech = window.speechSynthesis;
let utterance, noticeTimer, day, section, lesson, dictionary, segmentVocabulary;
let saved = {};
try { saved = JSON.parse(localStorage.getItem('sabaidee-hsk1-responses')) || {}; } catch {}
function notice(message) {
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 6500);
}
function showPronunciation(text, pinyin, meaning) {
  $('spokenText').textContent = text;
  $('spokenPinyin').textContent = pinyin;
  $('spokenMeaning').textContent = meaning;
  $('pronunciation').hidden = false;
  speak(text);
}
function stop() {
  utterance = null;
  speech?.cancel();
}
speech?.getVoices();
function speak(text, repeat = false) {
  if (!speech || !window.SpeechSynthesisUtterance) {
    notice('ບຣາວເຊີນີ້ບໍ່ຮອງຮັບສຽງອ່ານ. ລອງເປີດໃນ Chrome, Edge ຫຼື Safari.');
    return;
  }
  stop();
  const voice = speech.getVoices().find(v => /^zh[-_]CN$/i.test(v.lang))
    || speech.getVoices().find(v => /^(cmn|zh[-_]Hans|zh[-_]TW|zh$)/i.test(v.lang));
  const item = new SpeechSynthesisUtterance(repeat ? text+'。'+text+'。' : text);
  item.lang = voice?.lang || 'zh-CN';
  if (voice) item.voice = voice;
  item.rate = Number($('rate').value);
  item.onerror = () => {
    if (utterance === item) notice('ຫຼິ້ນສຽງບໍ່ໄດ້. ກວດວ່າອຸປະກອນມີສຽງອ່ານພາສາຈີນກາງ (Mandarin).');
  };
  utterance = item;
  speech.speak(item);
}
const play = (text, label = 'ຟັງສຽງ', cls = '') => '<button type="button" class="play '+cls+'" data-say="'+esc(text)+'">'+esc(label)+'</button>';
const speakerCard = ([word,pinyin,meaning]) => '<button type="button" class="wordcard" data-say="'+esc(word)+'"><strong class="zh" lang="zh-CN">'+esc(word)+'</strong><span>'+esc(pinyin)+'</span><small>'+esc(meaning)+'</small></button>';
function splitWords(text) {
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-CN', {granularity:'word'}) : null;
  return text.split(/(\p{Script=Han}+)/u).flatMap(part => {
    if (!/^\p{Script=Han}/u.test(part)) return part ? [part] : [];
    const tokens = [];
    while (part) {
      const candidate = [...part].slice(0, 8);
      while (candidate.length > 1 && !segmentVocabulary.has(candidate.join(''))) candidate.pop();
      const current = candidate.length > 1 ? candidate.join('') : (segmenter?.segment(part)[Symbol.iterator]().next().value.segment ?? candidate[0]);
      tokens.push(current);
      part = part.slice(current.length);
    }
    return tokens;
  });
}
function tokens(text) {
  return splitWords(text).map(word => {
    if (!/^\p{Script=Han}/u.test(word)) return esc(word);
    const entry = dictionary.get(word);
    return '<button type="button" class="token" data-word="'+esc(word)+'" title="'+esc(entry ? entry.slice(1).join(' · ') : word)+'">'+esc(word)+'</button>';
  }).join('');
}
const panel = (title, body) => '<article class="panel"><h2>'+title+'</h2>'+body+'</article>';
const details = (title, body) => '<details><summary>'+title+'</summary>'+body+'</details>';
function readingInstructions() {
  return '<p class="muted">ກົດຄຳດຽວ, ລາກເລືອກຫຼາຍຄຳ ຫຼືກົດ «ທັງປະໂຫຍກ» ເພື່ອອ່ານສຽງແລະເບິ່ງຄຳແປ.</p>';
}
function passage(text, pinyin, meaning) {
  return '<div class="passage" data-passage data-text="'+esc(text)+'" data-pinyin="'+esc(pinyin)+'" data-meaning="'+esc(meaning)+'">';
}
function field(id, options, multiline = false) {
  const attr = ' data-field="'+id+'" aria-label="ຄຳຕອບ"';
  if (options) return '<select'+attr+'><option value="">ເລືອກຄຳຕອບ</option>'+options.map(([value,label]) => '<option value="'+esc(value)+'">'+esc(label)+'</option>').join('')+'</select>';
  if (multiline) return '<textarea rows="2"'+attr+' placeholder="ພິມຄຳຕອບ"></textarea>';
  return '<input type="text"'+attr+' placeholder="ພິມຄຳຕອບ" autocomplete="off">';
}
function question(id, index, prompt, input) {
  return '<div class="q" data-question="'+id+'"><strong>'+index+'. '+prompt+'</strong>'+input+'<span class="result" aria-live="polite"></span></div>';
}
function freeQuestions(list, prefix) {
  return list.map((q,i) => question(prefix+i,i+1,esc(q.replace(/^\d+\.\s*/,'')),field(prefix+i,null,true))).join('');
}
function readingView() {
  const {title,zhTitle,zh,py,lo,questions} = lesson.story;
  const words = [...new Set(splitWords(zh))].map(x => dictionary.get(x)).filter(Boolean);
  return panel(esc(title),'<div class="reader"><strong class="zh" lang="zh-CN">'+esc(zhTitle)+'</strong>'+readingInstructions()+passage(zh,py,lo)+'<button type="button" class="whole" data-whole>ທັງເລື່ອງ</button><p class="zh reading" lang="zh-CN">'+tokens(zh)+'</p></div></div>'+details('Pinyin','<p>'+esc(py)+'</p>')+details('ຄຳແປພາສາລາວ','<p>'+esc(lo)+'</p>'))+
    panel('ຄຳສັບໃນເລື່ອງ','<div class="vocab">'+words.map(speakerCard).join('')+'</div>')+
    panel('ຝຶກຫຼັງອ່ານ',freeQuestions(questions,'r')+details('ແນວຄຳຕອບ','<p>'+esc(lesson.model.split(/ເລື່ອງອ່າ\s*ນ/).at(-1))+'</p>'));
}
function dialogView() {
  return [0,2].map((start) => {
    const pages = lesson.dialogs.slice(start,start+2);
    const turns = pages.flatMap(x => x.turns);
    const vocabulary = [...new Map(pages.flatMap(x => x.helpers).map(entry => [entry[0],entry])).values()];
    const body = turns.map(([role,zh,py,lo]) => passage(zh,py,lo).replace('class="passage"','class="passage turn"')+'<b>'+esc(role)+'</b><div><p class="zh reading" lang="zh-CN">'+tokens(zh)+'</p><p class="muted">'+esc(py)+'</p><p>'+esc(lo)+'</p></div><button type="button" class="whole" data-whole>ທັງປະໂຫຍກ</button></div>').join('');
    const qs = pages.flatMap(x => x.questions);
    return panel(esc(pages[0].title),'<p class="muted">'+esc(pages[0].intro)+'</p><div class="reader">'+readingInstructions()+body+'</div>'+
      details('ຄຳຊ່ວຍອ່ານ','<div class="vocab">'+vocabulary.map(speakerCard).join('')+'</div>')+
      (qs.length ? '<h3>ຟັງ ຫຼື ອ່ານ ແລ້ວຕອບ</h3>'+freeQuestions(qs,'s'+start)+details('ແນວຄຳຕອບ','<p>'+esc(lesson.model.split(/ເລື່ອງອ່າ\s*ນ/)[0].replace(/^\s*ສົນທະນາ\s*/,''))+'</p>') : '')+
      pages.flatMap(x=>x.note).filter(x=>!x.startsWith('ຟັງ')).map(x=>'<p>'+esc(x)+'</p>').join(''));
  }).join('');
}
function practiceView() {
  const check = (key) => '<div class="controls"><button type="button" class="primary" data-check="'+key+'">'+(['D'].includes(key)?'ເບິ່ງແນວຄຳຕອບ':'ກວດຄຳຕອບ')+'</button><span role="status" class="score"></span></div>';
  const options = lesson.options.map(x => [x[0],x]);
  const bank = lesson.bank.map(x => [x,x]);
  return panel('A · ຈັບຄູ່ຄຳສັບ',lesson.match.map((x,i) => question('A'+i,i+1,esc(x),field('A'+i,options))).join('')+check('A'))+
    panel('B · ຕື່ມຄຳ','<div class="bank zh" lang="zh-CN">'+lesson.bank.map(x=>play(x,x)).join(' ')+'</div>'+lesson.fill.map(([x,hint],i) => question('B'+i,i+1,esc(x),'<span class="muted">'+esc(hint)+'</span>'+field('B'+i,bank))).join('')+check('B'))+
    panel('C · ຮຽງຄຳເປັນປະໂຫຍກ','<p class="muted">ກົດຄຳຕາມລຳດັບ ຫຼືພິມປະໂຫຍກເອງ.</p>'+lesson.order.map((x,i) => {
      const parts = x.split('/').map(p=>p.trim());
      const punctuation = parts.at(-1).match(/[。？！]$/)?.[0] || '';
      parts[parts.length-1] = parts.at(-1).replace(/\s*[。？！]$/,'');
      const buttons = parts.map(part=>'<button type="button" class="zh" lang="zh-CN" data-part="'+esc(part)+'" aria-pressed="false">'+esc(part)+'</button>').join('');
      return question('C'+i,i+1,esc(punctuation),'<div class="choices">'+buttons+'<button type="button" data-reset>ລ້າງ</button></div>'+field('C'+i));
    }).join('')+check('C'))+
    panel('D · ແປຈາກລາວເປັນຈີນ',lesson.translate.map((x,i)=>question('D'+i,i+1,esc(x),field('D'+i,null,true))).join('')+check('D'))+
    panel('E · ຝຶກເວົ້າ ແລະ ຟັງ','<p>'+esc(lesson.dictation)+'</p>'+lesson.answers[4].map((x,i)=>question('E'+i,i+1,'<button type="button" data-dictate="'+i+'">ຟັງຄຳທີ '+(i+1)+' (2 ຄັ້ງ)</button>',field('E'+i))).join('')+check('E'));
}
function render() {
  stop();
  $('pronunciation').hidden = true;
  const [num,tab] = location.hash.slice(1).split('/');
  day = Math.max(1, Math.min(lessons.length, Number.parseInt(num) || 1));
  section = Object.hasOwn(sections,tab) ? tab : 'vocab';
  lesson = lessons[day-1];
  dictionary = new Map(lessons.flatMap(x=>[...x.vocab,...x.dialogs.flatMap(y=>y.helpers)]).map(x=>[x[0],x]));
  segmentVocabulary = new Map(dictionary);
  for (const word of ['第一天','中文书','一个人','三个人','四个人','那个人']) segmentVocabulary.set(word,true);
  for (const entry of supplementalVocabulary) if (!dictionary.has(entry[0])) dictionary.set(entry[0],entry);
  for (const word of lesson.vocab) dictionary.set(word[0],word);
  const selected = (active) => active ? ' aria-current="page"' : '';
  $('lessons').innerHTML = lessons.map((x,i)=>'<a href="'+link(i+1)+'"'+selected(day===i+1)+'><span>'+String(i+1).padStart(2,'0')+'</span>'+esc(x.title)+'</a>').join('');
  $('lessonSelect').value = day;
  $('hero').innerHTML = '<div class="hero"><p>HSK 1 · ບົດທີ '+day+' / 15</p><h1>'+esc(lesson.title)+'</h1><div class="zh" lang="zh-CN">'+esc(lesson.zh)+'</div></div>';
  $('tabs').innerHTML = Object.entries(sections).map(([key,label])=>'<a href="'+link(day,key)+'"'+selected(section===key)+'>'+label+'</a>').join('');
  $('content').innerHTML = ({
    vocab:()=>panel('ຄຳສັບ 20 ຄຳ','<p class="muted">ຄິກຄຳສັບເພື່ອຟັງສຽງອ່ານ.</p><div class="vocab">'+lesson.vocab.map(speakerCard).join('')+'</div>')+panel('ໂຄງສ້າງປະໂຫຍກ','<p>'+esc(lesson.grammar)+'</p>'),
    dialog:dialogView,reading:readingView,practice:practiceView
  })[section]();
  for (const input of $('content').querySelectorAll('[data-field]')) input.value = saved[day+'-'+input.dataset.field] || '';
}
function persist(input) {
  saved[day+'-'+input.dataset.field] = input.value;
  try { localStorage.setItem('sabaidee-hsk1-responses', JSON.stringify(saved)); } catch {}
}
function normalize(value) { return value.normalize('NFKC').replace(/[\s\p{P}]/gu,''); }
$('lessonSelect').innerHTML = lessons.map((x,i)=>'<option value="'+(i+1)+'">'+(i+1)+'. '+esc(x.title)+'</option>').join('');
$('lessonSelect').onchange = () => { location.hash = link($('lessonSelect').value); };
$('stop').onclick = stop;
$('closePronunciation').onclick = () => { $('pronunciation').hidden = true; stop(); };
function contextualMeaning(context) {
  return context?.meaning ? 'ຄຳແປບົດອ່ານ · '+context.meaning : '';
}
let pointerDown = false;
let selectionHandled = false;
let selectionTimer;
function selectedTranslation(context, text) {
  const normalizeText = value => value.replace(/[\s\p{P}]/gu,'');
  const same = (a,b) => normalizeText(a) === normalizeText(b);
  if (same(text,context.text)) return [context.pinyin,context.meaning];
  const entry = dictionary.get(normalizeText(text));
  if (entry) return entry.slice(1);
  const sentences = value => (value.match(/[^。！？!?]+[。！？!?]+|[^。！？!?]+$/gu) || []).map(x=>x.trim());
  const spoken = value => (value.match(/[^.!?]+[.!?]+|[^.!?]+$/gu) || []).map(x=>x.trim());
  const source = sentences(context.text);
  const lao = spoken(context.meaning);
  const pinyin = spoken(context.pinyin);
  if (source.length === lao.length && source.length === pinyin.length) {
    for (let start = 0; start < source.length; start++) {
      for (let end = start+1; end <= source.length; end++) {
        if (same(text,source.slice(start,end).join(''))) {
          return [pinyin.slice(start,end).join(' '),lao.slice(start,end).join(' ')];
        }
      }
    }
  }
  const entries = splitWords(text).filter(word=>/\p{Script=Han}/u.test(word)).map(word=>dictionary.get(word));
  if (entries.length && entries.every(Boolean)) {
    return [entries.map(entry=>entry[1]).join(' '),entries.map(([word,,meaning])=>word+' · '+meaning).join(' / ')];
  }
  return ['',contextualMeaning(context)];
}
function readSelection(fallbackRange) {
  const selection = window.getSelection();
  const range = fallbackRange || (selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null);
  if (!range) return false;
  const matches = [];
  for (const line of $('content').querySelectorAll('[data-passage] .reading')) {
    if (!range.intersectsNode(line)) continue;
    const clipped = document.createRange();
    clipped.selectNodeContents(line);
    if (range.compareBoundaryPoints(Range.START_TO_START,clipped)>0) clipped.setStart(range.startContainer,range.startOffset);
    if (range.compareBoundaryPoints(Range.END_TO_END,clipped)<0) clipped.setEnd(range.endContainer,range.endOffset);
    const text = clipped.toString().replace(/\s+/gu,'');
    if (/\p{Script=Han}/u.test(text)) {
      const [pinyin,meaning] = selectedTranslation(line.closest('[data-passage]').dataset,text);
      matches.push({text,pinyin,meaning});
    }
  }
  if (!matches.length) return false;
  const text = matches.map(match=>match.text).join(' ');
  const signature = JSON.stringify(matches);
  if (signature === lastSelection && !$('pronunciation').hidden) return true;
  lastSelection = signature;
  showPronunciation(text,matches.every(match=>match.pinyin) ? matches.map(match=>match.pinyin).join(' ') : '',
    matches.map(match=>match.meaning).join(' '));
  return true;
}
let lastSelection = '';
let firstWord;
document.addEventListener('pointerdown', event => {
  pointerDown = true;
  firstWord = event.button === 0 ? event.target.closest('[data-word]') : null;
  selectionHandled = false;
  lastSelection = '';
  clearTimeout(selectionTimer);
});
document.addEventListener('pointerup', event => {
  pointerDown = false;
  const lastWord = document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-word]');
  if (firstWord && lastWord && firstWord !== lastWord) {
    const [start,end] = firstWord.compareDocumentPosition(lastWord) & Node.DOCUMENT_POSITION_FOLLOWING
      ? [firstWord,lastWord] : [lastWord,firstWord];
    const range = document.createRange();
    range.setStartBefore(start);
    range.setEndAfter(end);
    selectionHandled = readSelection(range);
    return;
  }
  selectionHandled = readSelection();
});
document.addEventListener('pointercancel', () => { pointerDown = false; });
document.addEventListener('selectionchange', () => {
  clearTimeout(selectionTimer);
  if (!pointerDown && !selectionHandled) selectionTimer = setTimeout(readSelection,180);
});
$('replayPronunciation').onclick = () => speak($('spokenText').textContent);
$('content').addEventListener('input',e=>{ if(e.target.matches('[data-field]')) persist(e.target); });
$('content').addEventListener('click', ({target}) => {
  const button = target.closest('button');
  if (!button) return;
  const d = button.dataset;
  if ('say' in d) {
    const item = dictionary.get(d.say);
    if (button.classList.contains('wordcard') && item) showPronunciation(...item);
    else speak(d.say);
  }
  if ('dictate' in d) speak(lesson.answers[4][Number(d.dictate)],true);
  const context = button.closest('[data-passage]')?.dataset;
  if ('word' in d && !selectionHandled) {
    const item = dictionary.get(d.word);
    showPronunciation(d.word, item?.[1] ?? '', item?.[2] ?? contextualMeaning(context));
  }
  if ('whole' in d) showPronunciation(context.text, context.pinyin, context.meaning);
  if ('part' in d || 'reset' in d) {
    const row = button.closest('.q');
    const input = row.querySelector('input');
    if ('reset' in d) {
      row.querySelectorAll('[data-part]').forEach(part=>part.setAttribute('aria-pressed','false'));
      input.value = '';
    } else if (button.getAttribute('aria-pressed') === 'false') {
      input.value += d.part;
      button.setAttribute('aria-pressed','true');
    }
    persist(input);
  }
  if ('check' in d) {
    const key = d.check;
    const answers = lesson.answers['ABCDE'.indexOf(key)];
    let correct = 0;
    answers.forEach((answer,i)=>{
      const row = $('content').querySelector('[data-question="'+key+i+'"]');
      const value = row.querySelector('[data-field]').value;
      const result = row.querySelector('.result');
      const match = normalize(value) === normalize(answer);
      if (match) correct++;
      result.classList.toggle('wrong', !match && key !== 'D');
      result.textContent = match && key !== 'D' ? 'ຖືກຕ້ອງ ✓' : (key === 'D' ? 'ແນວຄຳຕອບ ' : 'ຄຳຕອບ ') + answer;
    });
    button.parentElement.querySelector('.score').textContent = key === 'D' ? 'ທຽບຄຳຕອບຂອງເຈົ້າກັບຕົວຢ່າງ.' : correct+' / '+answers.length+' ຂໍ້ຖືກ';
  }
});
window.addEventListener('hashchange',()=>{render(); window.scrollTo(0,0);});
render();
