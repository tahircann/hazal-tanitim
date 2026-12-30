// Token HTTP isteğine, yönlendiren başlığına veya kalıcı depoya yazılmaz.
const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname + location.search);
const message = document.getElementById('message');
if (new URLSearchParams(location.search).has('done')) {
  message.textContent = 'Sonucu görmek için bu pencereyi kapatıp Hazal uygulamasına dön.';
} else if (/^[a-zA-Z0-9_-]{20,200}$/.test(token)) {
  const frame = document.createElement('iframe');
  frame.title = 'PayTR kartla ödeme';
  frame.src = 'https://www.paytr.com/odeme/guvenli/' + token;
  message.replaceWith(frame);
} else {
  message.textContent = 'Ödeme bağlantısı geçersiz. Lütfen mağazaya dönüp ödeme durumunu kontrol et.';
}
