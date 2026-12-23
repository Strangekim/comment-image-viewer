'use strict';
const vscode = acquireVsCodeApi();
const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const image = new Image();
const marks = [], undone = [];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
let color = '#ff526b', tool = 'box', scale = 100, limit = 420;
let pending, drag, sizing, fit, visibleMax = 100, sending = false;

function select(group, item) {
  for (const button of $(group).children) {
    button.setAttribute('aria-pressed', String(item === button));
  }
}
for (const [name, hex] of Object.entries({ Coral: color, Amber: '#ffbf40', Blue: '#4085ff', Mint: '#30d3b5', White: '#ffffff' })) {
  const btn = document.createElement('button');
  btn.title = name;
  btn.setAttribute('aria-label', name);
  btn.setAttribute('aria-pressed', String(color === hex));
  btn.style.setProperty('--dot', hex);
  btn.onclick = () => { color = hex; select('colors', btn); };
  $('colors').append(btn);
}
for (const button of $('tools').children) {
  button.onclick = () => {
    tool = button.dataset.tool;
    select('tools', button);
    canvas.style.cursor = tool === 'text' ? 'text' : 'crosshair';
  };
}
function resize(value) {
  scale = clamp(Math.round(Number(value) || 1), 1, 100);
  $('size').value = $('percent').value = scale;
  fit = Math.max(1, Math.min($('stage').clientWidth - 62, canvas.width * 480 / canvas.height));
  visibleMax = Math.max(1, Math.min(100, 100 * limit / canvas.width, 28000 / canvas.height));
  $('stage').style.minHeight = Math.max(260, Math.ceil(fit * canvas.height / canvas.width) + 62) + 'px';
  canvas.style.width = Math.max(1, fit * Math.min(scale / visibleMax, 1)) + 'px';
  const ratio = Math.min(scale / 100, limit / canvas.width, 280 / canvas.height);
  const dims = [canvas.width, canvas.height].map(n => Math.max(1, Math.round(n * ratio)));
  $('pixels').textContent = dims.join(' × ') + ' px inline' + (scale > visibleMax ? ' (capped)' : '');
}
$('size').oninput = event => resize(event.target.value);
$('percent').onchange = event => resize(event.target.value);
window.addEventListener('resize', () => resize(scale));
$('grip').onpointerdown = e => {
  if (e.button !== 0) return;
  sizing = { scale, x: e.clientX, y: e.clientY, width: fit };
  e.currentTarget.setPointerCapture(e.pointerId);
};
$('grip').onpointermove = e => {
  if (!sizing) return;
  const aspect = canvas.height / canvas.width;
  const delta = (e.clientX - sizing.x + (e.clientY - sizing.y) * aspect) / (1 + aspect * aspect);
  const next = Math.min(sizing.scale, visibleMax) + 2 * visibleMax * delta / sizing.width;
  resize(next >= visibleMax ? 100 : next);
};
$('grip').onlostpointercapture = () => { sizing = undefined; };
function paint(mark) {
  const { x, y, x2, y2, tool, color } = mark;
  const unit = Math.max(1, Math.min(canvas.width, canvas.height * 2) / 150);
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineWidth = unit;
  ctx.lineCap = ctx.lineJoin = 'round';
  if (tool === 'box') {
    ctx.strokeRect(x, y, x2 - x, y2 - y);
  } else if (tool === 'arrow') {
    const theta = Math.atan2(y2 - y, x2 - x);
    const len = Math.min(4 * unit, Math.hypot(y2 - y, x2 - x) * .45);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    for (const t of [theta - .48, theta + .48]) {
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - len * Math.cos(t), y2 - len * Math.sin(t));
    }
    ctx.stroke();
  } else {
    const font = Math.max(10, unit * 5.5);
    ctx.font = 'bold ' + font + 'px sans-serif';
    ctx.textBaseline = 'top';
    const w = Math.min(canvas.width, ctx.measureText(mark.text).width + unit * 4);
    const h = font + unit * 3;
    const px = clamp(x, 0, canvas.width - w), py = clamp(y, 0, canvas.height - h);
    ctx.fillStyle = '#101725';
    ctx.fillRect(px, py, w, h);
    ctx.fillStyle = color;
    ctx.fillText(mark.text, px + unit * 2, py + unit * 1.5, Math.max(1, w - unit * 4));
  }
  ctx.restore();
}
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  for (const mark of marks) paint(mark);
  if (drag) paint(drag);
  $('undo').disabled = !marks.length;
  $('redo').disabled = !undone.length;
}
function commit(mark) { marks.push(mark); undone.length = 0; draw(); }
function point(e) {
  const r = canvas.getBoundingClientRect();
  return { x: clamp((e.clientX - r.left) / r.width, 0, 1) * canvas.width,
    y: clamp((e.clientY - r.top) / r.height, 0, 1) * canvas.height };
}
const input = $('label');
function finishText(cancel = false) {
  if (!pending) return;
  const text = input.value.trim(), mark = pending;
  pending = undefined;
  input.hidden = true;
  if (!cancel && text) commit({ ...mark, text });
}
input.onblur = () => finishText();
input.onkeydown = e => {
  if (!e.isComposing && ['Enter', 'Escape'].includes(e.key)) {
    e.stopPropagation();
    finishText(e.key === 'Escape');
  }
};
canvas.onpointerdown = e => {
  if (e.button !== 0 || sending) return;
  finishText();
  const { x, y } = point(e);
  if (tool === 'text') {
    e.preventDefault();
    pending = { tool, color, x, y };
    input.value = '';
    input.hidden = false;
    input.style.left = clamp(e.offsetX, 0, canvas.clientWidth - input.offsetWidth) + 'px';
    input.style.top = clamp(e.offsetY, 0, canvas.clientHeight - input.offsetHeight) + 'px';
    input.focus();
    return;
  }
  drag = { tool, color, x, y, x2: x, y2: y };
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = e => {
  if (!drag) return;
  const p = point(e);
  drag.x2 = p.x; drag.y2 = p.y;
  draw();
};
canvas.onpointerup = e => {
  if (!drag) return;
  const mark = drag, p = point(e);
  drag = undefined;
  if (Math.hypot(mark.x - p.x, mark.y - p.y) >= 2) commit({ ...mark, x2: p.x, y2: p.y });
  else draw();
};
canvas.onlostpointercapture = () => { drag = undefined; draw(); };
$('undo').onclick = () => { if (marks.length) { undone.push(marks.pop()); draw(); } };
$('redo').onclick = () => { if (undone.length) { marks.push(undone.pop()); draw(); } };
$('cancel').onclick = () => vscode.postMessage({ type: 'cancel' });
$('apply').onclick = () => {
  finishText();
  if (sending) return;
  const payload = { type: 'apply', scale };
  if (marks.length) {
    payload.png = canvas.toDataURL('image/png');
    if (payload.png.length > 6990530) {
      $('error').textContent = 'The annotated PNG exceeds 5 MiB. Try a smaller source image.';
      return;
    }
  }
  sending = $('apply').disabled = true;
  vscode.postMessage(payload);
};
window.onkeydown = e => {
  if (e.target === input) return;
  if (e.key === 'Escape') { drag = undefined; draw(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    $(e.shiftKey ? 'redo' : 'undo').click();
  }
};
window.addEventListener('message', e => {
  const m = e.data;
  if (m.type === 'error') {
    sending = $('apply').disabled = false;
    $('error').textContent = m.text;
  } else if (m.type === 'open') {
    image.onload = () => {
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      limit = m.limit;
      if (m.url.startsWith('data:image/gif') || m.url.startsWith('data:image/webp')) {
        $('help').textContent = 'Resize without changing the original. Annotations save a still PNG, even for animated images.';
      }
      resize(m.scale);
      draw();
      $('apply').disabled = false;
    };
    image.onerror = () => { $('error').textContent = 'Cannot decode this image.'; };
    image.src = m.url;
  }
});
vscode.postMessage({ type: 'ready' });
