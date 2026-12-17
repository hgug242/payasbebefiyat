// Panel sayfasına eklentinin kurulu olduğunu bildirir; panelden gelen istekleri eklentiye iletir.
document.documentElement.dataset.pbfEklenti = '2';
window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data) return;
  if (e.data.tip === 'pbf-iki-sekme') {
    const adresler = (e.data.adresler || []).filter((a) => /^https?:\/\//.test(a)).slice(0, 2);
    if (adresler.length) chrome.runtime.sendMessage({ tip: 'iki-sekme', adresler });
  }
  if (e.data.tip === 'pbf-tara') chrome.runtime.sendMessage({ tip: 'tara', firma: String(e.data.firma || '') });
});
