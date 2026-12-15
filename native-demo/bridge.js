// Browser substitute for Electron preload IPC. Never opens a device or uses the network.
const samples = {
  sql: {
    question: 'Чем LEFT JOIN отличается от INNER JOIN?',
    answer: [
      '### LEFT JOIN сохраняет строки без пары', '',
      '**INNER JOIN** возвращает только совпавшие пары. **LEFT JOIN** сохраняет каждого пользователя; поля заказа будут **NULL**, если заказа нет.', '',
      '```sql', 'SELECT u.name, o.id', 'FROM users AS u', 'LEFT JOIN orders AS o', '  ON o.user_id = u.id;', '```', '',
      'Например, Анна без заказов всё равно будет в результате.',
    ].join('\n'),
  },
  python: {
    question: 'Чем генератор отличается от списка?',
    answer: [
      '### Генератор выдаёт элементы по одному', '',
      'Список хранит все значения. Генератор вычисляет следующее значение, когда оно нужно, и после исчерпания не начинает последовательность заново.', '',
      '```python', 'items = (n * n for n in range(10))', 'print(next(items))  # 0', 'print(next(items))  # 1', '```',
    ].join('\n'),
  },
  star: {
    question: 'Расскажи о случае, когда релиз оказался под угрозой.',
    answer: [
      '### Собери ответ по схеме STAR', '',
      '**Ситуация:** за день до релиза упал тест миграции.', '',
      '**Задача:** понять, затронуты ли данные.', '',
      '**Действие:** я воспроизвёл сбой и предложил план отката.', '',
      '**Результат:** команда отложила релиз до повторной проверки.', '',
      'Это учебный пример. Для своего ответа подставь собственный опыт.',
    ].join('\n'),
  },
};

const origin = location.origin;
const handlers = { stream: new Set(), changed: new Set(), command: new Set() };
const subscribe = (key, fn) => { handlers[key].add(fn); return () => handlers[key].delete(fn); };
const emit = (key, value) => { for (const fn of handlers[key]) fn(value); };
const empty = () => () => {};
const noop = () => {};
let seq = 0;
const newInterview = () => ({ id: 'demo-interview-' + ++seq, startedAt: Date.now(), turns: [] });
let current = newInterview();
current.turns.push({ id: 'demo-initial', ...samples.sql });
let archived = [];
let lastSelection = 'sql';
let pending;
const notify = (event, scenario) => {
  if (parent !== window) parent.postMessage({ source: 'quiet-helper-native-demo-v1', event, scenario }, origin);
};

function choose(key) {
  key = Object.hasOwn(samples, key) ? key : 'unknown';
  const example = samples[key] ?? {
    question: 'Учебный пример',
    answer: 'В веб-демо нет подключения к AI. Попробуй готовый вопрос про **SQL**, **генераторы Python** или **случай с релизом**.',
  };
  if (pending) {
    clearTimeout(pending.timer);
    emit('stream', { type: 'done', requestId: pending.id });
    pending = undefined;
  }
  const id = 'demo-answer-' + ++seq;
  const previous = lastSelection;
  lastSelection = key;
  document.querySelectorAll('[data-scenario]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scenario === key)));
  const historyButton = document.querySelector('button[title="История собеседований"]');
  if (historyButton?.getAttribute('aria-pressed') === 'true') historyButton.click();
  // Bring the real app's answer navigator back to the latest answer before adding one.
  const next = document.querySelector('button[title^="Следующий ответ"]');
  if (next && !next.disabled && current.turns.length > 1) {
    for (let i = 0; i < current.turns.length; i++) emit('command', 'next-answer');
  }
  emit('stream', { type: 'start', requestId: id, title: example.question });
  const finish = () => {
    current.turns.push({ id, ...example });
    emit('stream', { type: 'delta', requestId: id, text: example.answer });
    emit('stream', { type: 'done', requestId: id });
    pending = undefined;
    if (key !== 'unknown') notify(previous === key ? 'used' : 'scenario', key);
  };
  pending = { id, timer: setTimeout(finish, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160) };
}

const phraseToExample = phrase => /python|генератор|спис[окк]/i.test(phrase) ? 'python'
  : /релиз|\bstar\b|поведен/i.test(phrase) ? 'star'
  : /\b(sql|join)\b|соединен/i.test(phrase) ? 'sql'
  : 'unknown';

window.api = {
  getInterviewHistory: async () => structuredClone({ current, archived }),
  startInterview: async () => {
    if (pending) clearTimeout(pending.timer);
    pending = undefined;
    if (current.turns.length) archived = [current, ...archived].slice(0, 5);
    current = newInterview();
    emit('changed');
  },
  getSettings: async () => ({ knowledgeBase: { enabled: false }, stt: { captureMicrophone: false, captureSystemAudio: false } }),
  kbList: async () => [],
  onStream: fn => subscribe('stream', fn),
  onInterviewChanged: fn => subscribe('changed', fn),
  onCommand: fn => subscribe('command', fn),
  onTranscript: empty, onSetClickThrough: empty, onKbChanged: empty, onSettingsChanged: empty,
  ask: async ({ prompt } = {}) => choose(phraseToExample(prompt || '')),
  cancelAsk: id => {
    if (!pending || pending.id !== id) return;
    clearTimeout(pending.timer);
    pending = undefined;
    emit('stream', { type: 'done', requestId: id });
  },
  // OS and settings controls are disabled at the browser boundary.
  setInteractive: noop, setClickThrough: noop, resizeOverlay: noop, hideOverlay: noop,
  openSettings: noop, sendAudioSegment: noop, setListeningState: noop, beginRegionSelection: noop,
  captureScreen: async () => { throw new Error('Для захвата экрана нужно приложение Quiet Helper.'); },
};

function disableOsControls() {
  const selector = 'button[title="Слушать разговор"],button[title^="Сделать сквозным"],button[title="Настройки"],button[title="Скрыть"],.toolbar button:not(.ghost)';
  for (const control of document.querySelectorAll(selector)) {
    if (control.disabled) continue;
    control.disabled = true;
    control.setAttribute('aria-disabled', 'true');
    control.title = (control.title || control.textContent.trim()) + ' · только в приложении';
  }
  // Selector is scoped to the real action toolbar, not to the prompt/answer navigator.
}
new MutationObserver(disableOsControls).observe(document.getElementById('root'), { childList: true, subtree: true });
document.querySelector('[aria-label="Учебные сценарии"]').addEventListener('click', event => {
  const example = event.target.closest('[data-scenario]')?.dataset.scenario;
  if (example && handlers.stream.size) choose(example);
});

await import('./overlay/main.tsx');
