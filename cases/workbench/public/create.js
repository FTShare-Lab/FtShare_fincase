import { deleteDraft, listDrafts } from './drafts.js';

const status = document.querySelector('#draft-status');
const list = document.querySelector('#draft-list');
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
function render() {
  try {
    const drafts = listDrafts();
    status.textContent = drafts.length ? '' : '还没有保存的草稿。';
    list.replaceChildren(...drafts.map(draft => {
      const item = document.createElement('li');
      const content = document.createElement('div');
      const title = Object.assign(document.createElement('a'), {
        textContent: draft.config.title,
        href: '/workbench?author=1&draft=' + draft.id
      });
      const updated = new Date(draft.updatedAt);
      const metadata = Object.assign(document.createElement('p'), {
        textContent: Number.isFinite(+updated) ? date.format(updated) : ''
      });
      content.append(title, metadata);
      const discard = Object.assign(document.createElement('button'), { type: 'button', textContent: '删除' });
      discard.setAttribute('aria-label', '删除草稿 ' + draft.config.title);
      discard.onclick = () => {
        if (!confirm('删除本浏览器里的草稿「' + draft.config.title + '」？')) return;
        try { deleteDraft(draft.id); render(); } catch { status.textContent = '无法删除此草稿。'; }
      };
      item.append(content, discard);
      return item;
    }));
  } catch {
    status.textContent = '此浏览器无法读取草稿。';
  }
}
render();
window.addEventListener('pageshow', render);
