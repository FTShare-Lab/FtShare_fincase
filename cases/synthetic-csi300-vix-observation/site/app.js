import { renderPreview } from '/preview-render.js';

const element = id => document.getElementById(id);
try {
  const response = await fetch('./board.json');
  if (!response.ok) throw new Error('Case snapshot unavailable');
  renderPreview(await response.json(), element('title'), element('summary'), element('charts'));
} catch {
  element('status').textContent = '样例数据暂不可用。';
}
