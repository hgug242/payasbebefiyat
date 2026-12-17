// Panel sayfasına eklentinin kurulu olduğunu bildirir ve "iki sekme aç" isteğini arka plana iletir.
document.documentElement.dataset.pbfEklenti = '1';
window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data || e.data.tip !== 'pbf-iki-sekme') return;
  const adresler = (e.data.adresler || []).filter((a) => /^https?:\/\//.test(a)).slice(0, 2);
  if (adresler.length) chrome.runtime.sendMessage({ tip: 'iki-sekme', adresler });
});
