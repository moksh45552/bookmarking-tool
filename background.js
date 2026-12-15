let running = false;
const origins = ['http://*/*', 'https://*/*'];

async function fillAll(data) {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const job = { running: true, total: tabs.length, results: [] };
  await chrome.storage.local.set({ batchJob: job });
  let index = 0;
  async function worker() {
    while (index < tabs.length) {
      const tab = tabs[index++];
      const result = { title: tab.title || tab.url || `Tab ${tab.id}`, count: 0 };
      if (!tab.id || !/^https?:/.test(tab.url || '')) {
        result.state = 'Skipped: browser page';
      } else {
        try {
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
          const outputs = await chrome.scripting.executeScript({
            target: { tabId: tab.id }, func: data => window.smartFormFill(data), args: [data]
          });
          result.count = outputs.reduce((sum, output) => sum + (output.result || 0), 0);
          result.state = result.count ? 'Filled' : 'No matching empty fields';
        } catch { result.state = 'Skipped: page unavailable or access denied'; }
      }
      job.results.push(result);
      // Snapshot each update so concurrent workers cannot mutate an in-flight write.
      await chrome.storage.local.set({ batchJob: structuredClone(job) });
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, tabs.length) }, worker));
  job.running = false;
  await chrome.storage.local.set({ batchJob: job });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'FILL_ALL') return;
  if (running) { respond({ error: 'An all-tabs fill is already running.' }); return; }
  const data = message.data;
  if (!data?.profile || !Array.isArray(data.custom)) { respond({ error: 'Invalid saved details' }); return; }
  running = true;
  (async () => {
    try {
      if (!await chrome.permissions.contains({ origins })) throw new Error('Allow website access.');
      await fillAll(data);
      respond({ ok: true });
    } catch (error) {
      await chrome.storage.local.set({ batchJob: { running: false, total: 0, results: [], error: error.message } });
      respond({ error: error.message });
    } finally { running = false; }
  })();
  return true;
});
