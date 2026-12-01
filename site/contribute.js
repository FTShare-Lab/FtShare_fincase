const copyButton = document.querySelector('#copy-pr');
const template = document.querySelector('#pr-template');
const status = document.querySelector('#copy-status');

copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(template.value.trim());
    status.textContent = '已复制 PR 模板';
  } catch {
    template.hidden = false;
    template.focus();
    template.select();
    status.textContent = '已选中模板，可以手动复制';
  }
});
