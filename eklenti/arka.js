chrome.runtime.onMessage.addListener((mesaj, gonderen) => {
  if (mesaj?.tip !== 'iki-sekme' || !gonderen.tab) return;
  (async () => {
    const [bizim, rakip] = mesaj.adresler;
    try {
      const pencere = await chrome.windows.get(gonderen.tab.windowId);
      if (pencere.type !== 'normal') throw new Error('uygulama penceresi');
      const ilk = await chrome.tabs.create({ url: bizim, index: gonderen.tab.index + 1, windowId: pencere.id, active: true });
      if (rakip) await chrome.tabs.create({ url: rakip, index: ilk.index + 1, windowId: pencere.id, active: false });
    } catch {
      // Panel uygulama olarak açıksa normal bir Chrome penceresinde açar.
      const yeni = await chrome.windows.create({ url: mesaj.adresler, focused: true });
      if (yeni?.tabs?.[0]) await chrome.tabs.update(yeni.tabs[0].id, { active: true });
    }
  })();
});
