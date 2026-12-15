const form = document.querySelector('#profile');
const status = document.querySelector('#status');
const extras = document.querySelector('#extras');
const overwrite = document.querySelector('#overwrite');
const fields = [...form.querySelectorAll('input[name], textarea[name]')];
const draftControls = [...form.querySelectorAll('input, textarea')];
const batchStatus = document.querySelector('#batch-status');
function renderBatch(job) {
  if (!job) return;
  batchStatus.replaceChildren();
  const summary = document.createElement('p');
  const results = job.results || [];
  summary.textContent = job.error || `${job.running ? 'Filling' : 'Last all-tabs result'}: ${results.length}/${job.total} tabs, ${results.reduce((sum, item) => sum + item.count, 0)} fields.`;
  batchStatus.append(summary);
  const list = document.createElement('ul');
  for (const result of results) {
    const item = document.createElement('li');
    item.textContent = `${result.title}: ${result.state}${result.count ? ` (${result.count} fields)` : ''}`;
    list.append(item);
  }
  batchStatus.append(list);
  document.querySelector('#fill-all').disabled = Boolean(job.running);
}
chrome.storage.local.get('batchJob').then(data => renderBatch(data.batchJob));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.batchJob) renderBatch(changes.batchJob.newValue);
});
document.querySelector('#fill-all').addEventListener('click', async () => {
  const button = document.querySelector('#fill-all');
  if (!form.reportValidity()) return;
  button.disabled = true;
  try {
    const granted = await chrome.permissions.request({ origins: ['http://*/*', 'https://*/*'] });
    if (!granted) { status.textContent = 'Allow website access to fill all open tabs.'; return; }
    const data = await save();
    if (!data) return;
    status.textContent = 'Filling open tabs. Results will appear below.';
    const response = await chrome.runtime.sendMessage({ type: 'FILL_ALL', data });
    if (response?.error) throw new Error(response.error);
    status.textContent = 'All-tabs fill complete. Review each form before submitting.';
  } catch (error) { status.textContent = `All tabs: ${error.message}`; }
  finally { button.disabled = false; }
});

function persistDraft() {
  return chrome.storage.local.set({
    profile: Object.fromEntries(fields.map(input => [input.name, input.value])),
    extraText: extras.value,
    gptSettings: {
      brief: document.querySelector('#brief').value,
      language: document.querySelector('#language').value,
      token: document.querySelector('#backend-token').value
    },
    overwrite: overwrite.checked
  });
}

form.addEventListener('input', () => {
  persistDraft().catch(() => { status.textContent = 'Auto-save failed. Please try again.'; });
});
form.addEventListener('change', () => {
  persistDraft().catch(() => { status.textContent = 'Auto-save failed. Please try again.'; });
});

async function save() {
  if (!form.reportValidity()) return null;
  const profile = Object.fromEntries(fields.map(input => [input.name, input.type === 'password' ? input.value : input.value.trim()]));
  const custom = extras.value.split('\n').filter(line => line.includes('=')).map(line => {
    const index = line.indexOf('=');
    return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
  }).filter(([key, value]) => key && value);
  await chrome.storage.local.set({ profile, custom, extraText: extras.value });
  await persistDraft();
  return { profile, custom, overwrite: overwrite.checked };
}

draftControls.forEach(control => { control.disabled = true; });
chrome.storage.local.get(['profile', 'extraText', 'gptSettings', 'overwrite']).then(data => {
  fields.forEach(input => { input.value = data.profile?.[input.name] || ''; });
  extras.value = data.extraText || '';
  document.querySelector('#brief').value = data.gptSettings?.brief || '';
  document.querySelector('#language').value = data.gptSettings?.language ?? 'English';
  document.querySelector('#backend-token').value = data.gptSettings?.token || '';
  overwrite.checked = Boolean(data.overwrite);
}).catch(() => { status.textContent = 'Could not load saved details. Reopen the extension.'; })
  .finally(() => { draftControls.forEach(control => { control.disabled = false; }); });

form.addEventListener('submit', async event => {
  event.preventDefault();
  try { if (await save()) status.textContent = 'Details saved.'; }
  catch { status.textContent = 'Could not save details. Please try again.'; }
});

document.querySelector('#fill').addEventListener('click', async () => {
  const button = document.querySelector('#fill');
  button.disabled = true;
  try {
    const data = await save();
    if (!data) return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:/.test(tab.url || '')) throw new Error('restricted');
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    const results = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: data => window.smartFormFill(data), args: [data] });
    const count = results.reduce((sum, result) => sum + (result.result || 0), 0);
    status.textContent = count ? `${count} fields filled. Review the details before submitting.` : 'No matching empty fields found. Add the exact field label under Extra fields and try again.';
  } catch { status.textContent = 'Could not fill this page. Open a regular website; Chrome pages and the Web Store are not supported.'; }
  finally { button.disabled = false; }
});

document.querySelector('#clear').addEventListener('click', async () => {
  try { await chrome.storage.local.remove(['profile', 'custom', 'extraText', 'gptSettings', 'overwrite']); form.reset(); extras.value = ''; status.textContent = 'Saved details deleted.'; }
  catch { status.textContent = 'Could not delete details. Please try again.'; }
});

document.querySelector('#generate').addEventListener('click', async () => {
  const button = document.querySelector('#generate');
  const gptStatus = document.querySelector('#gpt-status');
  const show = message => { gptStatus.textContent = message; status.textContent = message; };
  const brief = document.querySelector('#brief').value.trim();
  const token = document.querySelector('#backend-token').value.trim();
  if (!brief || !token) { show('Enter a business brief and local backend token.'); return; }
  button.disabled = true;
  button.textContent = 'Generating...';
  show('Generating GPT content. Please wait...');
  try {
    const response = await fetch('http://127.0.0.1:8787/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ brief, language: document.querySelector('#language').value.trim() || 'English' }),
      signal: AbortSignal.timeout(65000)
    });
    let data;
    try { data = await response.json(); }
    catch { throw new Error(`The backend returned invalid JSON (HTTP ${response.status}). Restart the backend.`); }
    if (!response.ok) throw new Error(data.error || 'Generation failed');
    for (const key of ['website-title', 'description', 'comment']) {
      if (typeof data[key] !== 'string') throw new Error('Invalid GPT response');
    }
    for (const key of ['website-title', 'description', 'comment']) form.elements.namedItem(key).value = data[key];
    await persistDraft();
    show('New title, description, and comment generated and saved. Review the text below.');
    form.elements.namedItem('website-title').scrollIntoView({ block: 'center', behavior: 'smooth' });
  } catch (error) {
    show(error.name === 'TypeError' ? 'Could not connect to the backend. Run node server.mjs.' : error.name === 'TimeoutError' ? 'The GPT request timed out. Please try again.' : `GPT: ${error.message}`);
  } finally { button.disabled = false; button.textContent = 'Generate with GPT'; }
});
