'use strict';
const { url, key, categories, regions } = window.HAZAL;
const db = window.supabase.createClient(url, key, { auth: { storageKey: 'hazal-yonetim' } });
const app = document.getElementById('app');
const dlg = document.getElementById('dlg');

// Kullanıcı verisi yalnızca metin düğümü olarak basılır; innerHTML kullanılmaz.
function h(tag, props, ...kids) {
  const e = tag === 'svg' || tag === 'rect' ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
}

const ERRORS = {
  ADMIN_ONLY: 'Bu hesabın yönetici yetkisi yok.', SELF: 'Bu işlemi kendi hesabında yapamazsın.',
  HAS_ORDERS: 'Siparişi olan hesap silinemez. Bunun yerine engelle.', NOT_CONFIRMED: 'Önce e-postanın onaylı olması gerekir.',
  'violates foreign key': 'Bağlı kayıtlar olduğu için işlem yapılamadı (ör. siparişi olan atölye silinemez).',
  'duplicate key': 'Bu kayıt zaten var.', 'violates check constraint': 'Alanlardan biri geçersiz değer içeriyor.',
  'violates not-null': 'Zorunlu bir alan boş.', 'Invalid login': 'E-posta ya da şifre yanlış.',
};
const message = (e) => Object.entries(ERRORS).find(([k]) => String(e.message).includes(k))?.[1] ?? e.message;
let toastTimer;
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.className = 'on';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 4000);
}
async function rpc(name, args) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data;
}
/** Düğme işlemleri: çift tıklamayı engeller, hatayı gösterir. */
const act = (fn) => async (ev) => {
  ev.preventDefault();
  const b = ev.submitter || ev.currentTarget;
  b.disabled = true;
  try { await fn(ev); } catch (e) { toast(message(e)); } finally { b.disabled = false; }
};

const STATUS = { alindi: 'Sipariş alındı', hazirlaniyor: 'Hazırlanıyor', kargoda: 'Kargoda', dagitimda: 'Dağıtımda', teslim: 'Teslim edildi',
  kullanimda: 'Kullanımda', iadebekleniyor: 'İade bekleniyor', depozitoiade: 'Depozito iade edildi' };
const LABELS = { id: 'Kimlik', name: 'Ad', title: 'Başlık', price: 'Fiyat (₺)', old_price: 'Eski fiyat (₺)', stock: 'Stok', status: 'Durum',
  seller_id: 'Atölye kimliği', owner_id: 'Sahip kimliği', master_name: 'Usta adı', city: 'Şehir', region_id: 'Yöre', category_id: 'Kategori',
  verified: 'Doğrulanmış usta', vacation: 'Tatil modu', is_demo: 'Örnek kayıt', created_at: 'Oluşturma', number: 'Sipariş no',
  buyer_name: 'Alıcı', totals: 'Tutarlar', images: 'Görseller', story: 'Hikâye', rating: 'Puan', review_count: 'Yorum sayısı',
  followers: 'Takipçi', author: 'Yazan', text: 'Metin', question: 'Soru', answer: 'Yanıt', asker: 'Soran', code: 'Kod', kind: 'Tür',
  value: 'Değer', active: 'Etkin', phone: 'Telefon', since: 'Başlangıç yılı', week_start: 'Hafta', product_id: 'Ürün kimliği',
  body: 'İçerik', garment: 'Kıyafet çizimi', gender: 'Cinsiyet', age_group: 'Yaş grubu', rental: 'Kiralama (dailyPrice, deposit, minDays)',
  buyable: 'Satışta', sizes: 'Bedenler', measurements: 'Ölçüler', fabric: 'Kumaş', lining: 'Astar', variants: 'Seçenekler', techniques: 'Teknikler',
  motifs: 'Motifler', handmade: 'El işi', made_to_order_days: 'Siparişe dikim (gün)', custom_tailoring: 'Ölçüye dikim', condition: 'Ürün durumu',
  era: 'Dönem / kullanım', palette: 'Renkler', labor_hours: 'Emek (saat)', care: 'Bakım', tags: 'Etiketler', fast_shipping: 'Hızlı kargo',
  booked_dates: 'Dolu kiralama günleri', quote: 'Söz', specialties: 'Uzmanlıklar', response_time: 'Yanıt süresi', cover_motif: 'Kapak motifi',
  cover_color: 'Kapak rengi', return_requested: 'İade talebi', tracking_no: 'Kargo takip no', items: 'Ürünler', address: 'Teslimat adresi',
  payment: 'Ödeme', timeline: 'Geçmiş', from_role: 'Gönderen', last_message_at: 'Son mesaj', user_id: 'Kullanıcı kimliği',
  buyer_id: 'Alıcı kimliği', il: 'İl', ilce: 'İlçe', line: 'Adres', type: 'Tür', read: 'Okundu', key: 'Anahtar', oid: 'İşlem no', amount: 'Tutar (kuruş)', state: 'Durum', action: 'İşlem', target: 'Hedef', detail: 'Ayrıntı', full_name: 'Ad soyad' };
const label = (n) => LABELS[n] ?? n;

// sayfa: [başlık, tablo, listede görünen sütunlar, { add, del }]
const PAGES = {
  atolyeler: ['Atölyeler', 'sellers', ['name', 'master_name', 'city', 'verified', 'vacation', 'is_demo', 'created_at'], { add: true, del: true }],
  urunler: ['Ürünler', 'products', ['images', 'title', 'price', 'stock', 'status', 'category_id', 'created_at'], { add: true, del: true }],
  siparisler: ['Siparişler', 'orders', ['number', 'buyer_name', 'status', 'totals', 'return_requested', 'created_at'], {}],
  odemeler: ['Kart ödemeleri', 'payments', ['oid', 'amount', 'state', 'created_at'], {}],
  yorumlar: ['Yorumlar', 'reviews', ['author', 'rating', 'text', 'product_id', 'created_at'], { del: true }],
  sorular: ['Sorular', 'questions', ['asker', 'question', 'answer', 'created_at'], { del: true }],
  sohbetler: ['Sohbetler', 'conversations', ['buyer_name', 'seller_id', 'last_message_at'], { del: true }],
  mesajlar: ['Mesajlar', 'messages', ['from_role', 'kind', 'text', 'created_at'], { del: true }],
  kuponlar: ['Kuponlar', 'coupons', ['code', 'kind', 'value', 'active'], { add: true, del: true }],
  vitrin: ['Haftanın Vitrini', 'showcase_slots', ['week_start', 'seller_id', 'product_id'], { add: true, del: true }],
  profiller: ['Profiller', 'profiles', ['name', 'phone', 'city', 'created_at'], {}],
  adresler: ['Adresler', 'addresses', ['full_name', 'phone', 'il', 'ilce', 'title'], { del: true }],
  bildirimler: ['Gönderilen bildirimler', 'notifications', ['type', 'title', 'body', 'read', 'created_at'], { del: true }],
  favoriler: ['Favoriler', 'favorites', ['user_id', 'product_id', 'created_at'], { del: true }],
  takipler: ['Takipler', 'follows', ['user_id', 'seller_id', 'created_at'], { del: true }],
  koleksiyonlar: ['Koleksiyonlar', 'favorite_collections', ['name', 'user_id', 'created_at'], { del: true }],
  ayarkayitlari: ['Ham ayarlar', 'app_config', ['key', 'value'], { add: true, del: true }],
  kayitlar: ['İşlem kayıtları', 'log', ['created_at', 'action', 'target', 'detail'], {}],
};
const MENU = [['ozet', 'Özet'], ['kullanicilar', 'Kullanıcılar'], ...['atolyeler', 'urunler', 'siparisler', 'odemeler', 'yorumlar', 'sorular', 'sohbetler', 'mesajlar', 'kuponlar', 'vitrin'].map((k) => [k, PAGES[k][0]]),
  ['duyuru', 'Bildirim gönder'], ['ayarlar', 'Ayarlar'], ...['profiller', 'adresler', 'bildirimler', 'favoriler', 'takipler', 'koleksiyonlar', 'ayarkayitlari', 'kayitlar'].map((k) => [k, PAGES[k][0]])];

const SELECTS = {
  'products.condition': { new: 'Yeni', used: 'İkinci el', vintage: 'Vintage', antique: 'Antika' },
  'products.status': { published: 'Yayında', draft: 'Taslak', soldout: 'Tükendi' },
  'products.category_id': categories, 'products.region_id': regions, 'sellers.region_id': regions,
  'products.gender': { kadin: 'Kadın', erkek: 'Erkek', unisex: 'Unisex' },
  'products.age_group': { yetiskin: 'Yetişkin', cocuk: 'Çocuk' },
  'coupons.kind': { percent: 'Yüzde indirim', freeShipping: 'Ücretsiz kargo' },
  'payments.state': { pending: 'Bekliyor', paid: 'Ödendi', failed: 'Başarısız', expired: 'Süresi doldu', review: 'İncelenecek' },
};

function cell(col, v) {
  if (col === 'images') return v?.[0] ? h('img', { src: v[0], alt: '', loading: 'lazy' }) : '—';
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? '✓' : '—';
  if (col === 'status') return STATUS[v] ?? SELECTS['products.status'][v] ?? v;
  if (col === 'category_id') return categories[v] ?? v;
  if (col === 'region_id') return regions[v] ?? v;
  if (col === 'state') return SELECTS['payments.state'][v] ?? v;
  if (col === 'totals') return `${v.total} ₺`;
  if (col.endsWith('_at')) return new Date(v).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

function table(cols, rows, onRow) {
  if (!rows.length) return h('p', {}, 'Kayıt yok.');
  return h('div', { class: 'table' }, h('table', {},
    h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, label(c))))),
    h('tbody', {}, rows.map((r) => h('tr', { tabindex: 0, onclick: () => onRow(r), onkeydown: (e) => e.key === 'Enter' && onRow(r) },
      cols.map((c) => h('td', {}, cell(c, r[c]))))))));
}

/** Arama + sayfalama. load(arama, başlangıç) → { total, rows } */
function listing(main, title, extra, load, render) {
  let offset = 0, q = '', turn = 0;
  const body = h('div', {}), pager = h('div', { class: 'bar' });
  const draw = async () => {
    const mine = ++turn;
    try {
      const { total, rows } = await load(q, offset);
      if (mine !== turn) return;
      body.replaceChildren(render(rows, draw));
      pager.replaceChildren(
        h('button', { disabled: offset === 0, onclick: () => { offset -= 50; draw(); } }, '‹ Önceki'),
        h('span', {}, `${total ? offset + 1 : 0}–${offset + rows.length} / ${total}`),
        h('button', { disabled: offset + 50 >= total, onclick: () => { offset += 50; draw(); } }, 'Sonraki ›'));
    } catch (e) { body.replaceChildren(h('p', { class: 'err' }, message(e))); }
  };
  let timer;
  main.replaceChildren(h('h1', {}, title), h('div', { class: 'bar' },
    h('input', { type: 'search', placeholder: 'Ara…', 'aria-label': 'Ara', oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value; offset = 0; draw(); }, 300); } }),
    h('span', { class: 'grow' }), extra ? extra(draw) : null), body, pager);
  draw();
}

function open(...kids) {
  dlg.replaceChildren(...kids);
  if (!dlg.open) dlg.showModal();
}
const closeButton = () => h('button', { type: 'button', onclick: () => dlg.close() }, 'Kapat');

function images(value) {
  let list = [...(value ?? [])];
  const box = h('div', { class: 'thumbs' });
  const draw = () => box.replaceChildren(...list.map((src, i) => h('div', {}, h('img', { src, alt: '' }),
    h('button', { type: 'button', 'aria-label': 'Görseli kaldır', onclick: () => { list.splice(i, 1); draw(); } }, '×'))));
  draw();
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true, onchange: async () => {
    const { data: { user } } = await db.auth.getUser();
    for (const f of file.files) {
      const path = `${user.id}/${crypto.randomUUID()}.${f.type.split('/')[1]}`;
      const { error } = await db.storage.from('product-images').upload(path, f, { contentType: f.type });
      if (error) { toast(message(error)); break; }
      list.push(db.storage.from('product-images').getPublicUrl(path).data.publicUrl); draw();
    }
    file.value = '';
  } });
  return { node: h('div', {}, box, file), read: () => list };
}

/** Sütun tipine göre form alanı; read() veritabanına gidecek değeri döndürür. */
function field(tableName, col, value) {
  const { name, type } = col;
  if (name === 'images') { const g = images(value); return { node: h('label', {}, label(name), g.node), read: g.read }; }
  if (type === 'boolean') {
    const i = h('input', { type: 'checkbox', checked: !!value });
    return { node: h('label', { class: 'check' }, i, label(name)), read: () => i.checked };
  }
  const options = tableName === 'orders' && name === 'status' ? STATUS : SELECTS[`${tableName}.${name}`];
  let input, read;
  if (options) {
    input = h('select', {}, h('option', { value: '' }, '—'), Object.entries(options).map(([v, t]) => h('option', { value: v }, t)));
    input.value = value ?? '';
    read = () => input.value || null;
  } else if (type === 'jsonb' || type.endsWith('[]')) {
    input = h('textarea', { spellcheck: 'false' });
    input.value = value == null ? '' : type.endsWith('[]') ? value.join('\n') : JSON.stringify(value, null, 2);
    read = () => {
      if (type.endsWith('[]')) return input.value.split('\n').map((s) => s.trim()).filter(Boolean);
      if (!input.value.trim()) return null;
      try { return JSON.parse(input.value); } catch { throw new Error(`${label(name)}: JSON biçimi hatalı`); }
    };
  } else if (/^(integer|bigint|numeric)/.test(type)) {
    input = h('input', { type: 'number', step: 'any', value: value ?? '' });
    read = () => (input.value === '' ? null : Number(input.value));
  } else {
    const long = ['story', 'quote', 'text', 'body', 'question', 'answer'].includes(name);
    input = h(long ? 'textarea' : 'input', {});
    input.value = value ?? '';
    read = () => (input.value === '' ? (type === 'text' && col.required ? '' : null) : input.value);
  }
  return { node: h('label', {}, label(name) + (type.endsWith('[]') ? ' (her satıra bir tane)' : ''), input), read };
}

const AUTO = ['created_at', 'rating', 'review_count', 'followers'];

async function editor(tableName, cols, row, opts, refresh) {
  const pk = cols.filter((c) => c.pk).map((c) => c.name);
  const keyOf = row && Object.fromEntries(pk.map((k) => [k, row[k]]));
  const editable = tableName === 'log' ? [] : tableName === 'payments' ? cols.filter((c) => c.name === 'state')
    : cols.filter((c) => !(c.pk && row) && !AUTO.includes(c.name) && !(tableName === 'orders' && c.name === 'timeline'));
  const fields = editable.map((c) => {
    const f = field(tableName, c, row?.[c.name]);
    return { ...c, ...f, before: row ? JSON.stringify(f.read()) : undefined };
  });
  const locked = row ? cols.filter((c) => !editable.includes(c)) : [];

  const save = act(async () => {
    const out = {};
    for (const f of fields) {
      const v = f.read();
      // Ekleme: boş alanları veritabanı varsayılanına bırak. Güncelleme: yalnızca değişenleri yaz.
      if (row ? JSON.stringify(v) !== f.before : v !== null && !(Array.isArray(v) && !v.length)) out[f.name] = v;
    }
    if (!Object.keys(out).length) return dlg.close();
    if (tableName === 'orders' && ('status' in out || 'tracking_no' in out)) {
      await rpc('admin_order_status', { p_order: row.id, p_status: out.status ?? row.status, p_tracking: 'tracking_no' in out ? out.tracking_no : row.tracking_no });
      delete out.status; delete out.tracking_no;
    }
    if (Object.keys(out).length) await rpc('admin_save', { p_table: tableName, p_key: keyOf, p_row: out });
    dlg.close(); toast('Kaydedildi.'); refresh();
  });

  open(h('h1', {}, row ? 'Kaydı düzenle' : 'Yeni kayıt'), h('form', { onsubmit: save },
    fields.map((f) => f.node),
    locked.map((c) => h('label', {}, label(c.name), h('textarea', { readonly: true, rows: 1, value: row[c.name] == null ? '—' : typeof row[c.name] === 'object' ? JSON.stringify(row[c.name], null, 2) : String(row[c.name]) }))),
    h('div', { class: 'actions' },
      editable.length ? h('button', { class: 'primary' }, 'Kaydet') : null,
      row && opts.del ? h('button', { type: 'button', class: 'danger', onclick: act(async () => {
        if (!confirm('Bu kayıt ve ona bağlı veriler kalıcı olarak silinecek. Emin misin?')) return;
        await rpc('admin_delete', { p_table: tableName, p_key: keyOf });
        dlg.close(); toast('Silindi.'); refresh();
      }) }, 'Sil') : null,
      tableName === 'conversations' && row ? h('button', { type: 'button', onclick: act(() => thread(row)) }, 'Mesajları gör') : null,
      h('span', { class: 'grow' }), closeButton())));
}

async function thread(c) {
  const { rows } = await rpc('admin_list', { p_table: 'messages', p_filter: { conversation_id: c.id }, p_limit: 200 });
  open(h('h1', {}, c.buyer_name || 'Sohbet'), ...rows.reverse().map((m) => h('p', {},
    h('b', {}, m.from_role === 'buyer' ? 'Alıcı: ' : 'Usta: '),
    m.text || m.image_url || JSON.stringify(m.offer || m.quote || m.measure || m.product_id))), closeButton());
}

async function crud(main, name) {
  const [title, t, cols, opts] = PAGES[name];
  const meta = await rpc('admin_columns', { p_table: t });
  listing(main, title,
    (refresh) => opts.add ? h('button', { class: 'primary', onclick: () => editor(t, meta, null, opts, refresh) }, '+ Yeni') : null,
    (q, offset) => rpc('admin_list', { p_table: t, p_search: q, p_offset: offset }),
    (rows, refresh) => table(cols, rows, (r) => editor(t, meta, r, opts, refresh)));
}

function users(main) {
  let guests = false;
  const userDialog = (u, refresh) => {
    const run = (action, text, confirmText, danger) => h('button', { class: danger ? 'danger' : '', onclick: act(async () => {
      if (confirmText && !confirm(confirmText)) return;
      await rpc('admin_user_action', { p_user: u.id, p_action: action });
      dlg.close(); toast('Tamam.'); refresh();
    }) }, text);
    open(h('h1', {}, u.name || u.email || 'Misafir'),
      [['E-posta', u.email], ['Telefon', u.phone], ['Şehir', u.city], ['Atölye', u.shop], ['Sipariş sayısı', u.orders],
        ['Son giriş', u.last_sign_in_at && new Date(u.last_sign_in_at).toLocaleString('tr-TR')], ['Kimlik', u.id]]
        .map(([k, v]) => h('p', {}, h('b', {}, `${k}: `), String(v ?? '—'))),
      h('div', { class: 'actions' },
        u.banned ? run('unban', 'Engeli kaldır') : run('ban', 'Engelle', 'Kullanıcı giriş yapamayacak. Devam?', true),
        !u.confirmed && u.email ? run('confirm', 'E-postayı onayla') : null,
        u.admin ? run('remove_admin', 'Yöneticiliği al', 'Yönetici yetkisi kaldırılsın mı?')
          : u.email ? run('make_admin', 'Yönetici yap', `${u.email} paneldeki her şeyi yapabilecek. Devam?`) : null,
        u.email ? h('button', { onclick: act(async () => {
          const { error } = await db.auth.resetPasswordForEmail(u.email);
          if (error) throw error;
          toast('Şifre sıfırlama e-postası istendi.');
        }) }, 'Şifre sıfırlama gönder') : null,
        h('button', { onclick: () => notifyForm(u) }, 'Bildirim gönder'),
        run('delete', 'Hesabı sil', 'Hesap, atölyesi, ürünleri ve mesajları kalıcı olarak silinecek. Emin misin?', true),
        h('span', { class: 'grow' }), closeButton()));
  };
  listing(main, 'Kullanıcılar',
    (refresh) => h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { guests = e.target.checked; refresh(); } }), 'Misafirleri de göster'),
    (q, offset) => rpc('admin_users', { p_search: q, p_guests: guests, p_offset: offset }),
    (rows, refresh) => {
      const view = rows.map((u) => ({ ...u, role: u.admin ? 'Yönetici' : u.banned ? 'Engelli' : u.guest ? 'Misafir' : 'Üye' }));
      return table(['name', 'email', 'shop', 'orders', 'role', 'created_at'], view, (u) => userDialog(u, refresh));
    });
  Object.assign(LABELS, { email: 'E-posta', shop: 'Atölye', orders: 'Sipariş', role: 'Rol' });
}

function broadcastForm(user) {
  const title = h('input', { required: true, maxlength: 80 }), body = h('textarea', { maxlength: 300 });
  return h('form', { class: 'panel', onsubmit: act(async () => {
    if (!user && !confirm('Bildirim TÜM üyelere gönderilecek. Devam?')) return;
    const n = await rpc('admin_broadcast', { p_title: title.value, p_body: body.value, p_user: user?.id ?? null });
    title.value = body.value = ''; toast(`${n} kişiye gönderildi.`);
    if (user) dlg.close();
  }) }, h('label', {}, 'Başlık', title), h('label', {}, 'Mesaj', body),
    h('div', { class: 'actions' }, h('button', { class: 'primary' }, 'Gönder'), user ? closeButton() : null));
}
const notifyForm = (u) => open(h('h1', {}, `Bildirim: ${u.name || u.email || 'Misafir'}`), broadcastForm(u));

async function settings(main) {
  const { rows } = await rpc('admin_list', { p_table: 'app_config', p_limit: 100 });
  const cfg = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const put = async (k, value) => {
    await rpc('admin_save', { p_table: 'app_config', p_key: k in cfg ? { key: k } : null, p_row: k in cfg ? { value } : { key: k, value } });
    cfg[k] = value; toast('Kaydedildi.');
  };
  const panel = (title, k, fields, note) => {
    const inputs = fields.map(([f, text, type]) => {
      const i = h('input', { type });
      if (type === 'checkbox') i.checked = cfg[k]?.[f] === true; else i.value = cfg[k]?.[f] ?? '';
      return { f, type, i, node: type === 'checkbox' ? h('label', { class: 'check' }, i, text) : h('label', {}, text, i) };
    });
    return h('form', { class: 'panel', onsubmit: act(async () => {
      const value = { ...cfg[k] };
      for (const x of inputs) value[x.f] = x.type === 'checkbox' ? x.i.checked : x.type === 'number' ? Number(x.i.value) : x.i.value.trim();
      // Banka alanlarının tümü boşsa havale seçeneği kapanır.
      if (k === 'bank' && !Object.values(value).some(Boolean)) {
        if (k in cfg) { await rpc('admin_delete', { p_table: 'app_config', p_key: { key: k } }); delete cfg[k]; }
        return toast('Havale seçeneği kapatıldı.');
      }
      if (k === 'bank' && !(value.bank && value.holder && value.iban)) throw new Error('Banka, hesap sahibi ve IBAN birlikte girilmeli.');
      await put(k, value);
    }) }, h('h2', {}, title), inputs.map((x) => x.node), note ? h('p', {}, note) : null, h('div', { class: 'actions' }, h('button', { class: 'primary' }, 'Kaydet')));
  };
  const pass = h('input', { type: 'password', minlength: 10, required: true, autocomplete: 'new-password' });
  main.replaceChildren(h('h1', {}, 'Ayarlar'),
    panel('Havale / EFT', 'bank', [['bank', 'Banka adı', 'text'], ['holder', 'Hesap sahibi', 'text'], ['iban', 'IBAN', 'text']], 'Üç alanı da boşaltırsan havale seçeneği kapanır.'),
    panel('Kartla ödeme (PayTR)', 'paytr', [['enabled', 'Kartla ödeme açık', 'checkbox']], 'PayTR anahtarları ve canlı mod onayı olmadan açma.'),
    panel('Haftanın Vitrini', 'showcase', [['limit', 'Haftalık atölye sayısı', 'number']]),
    panel('Mobil anlık bildirim', 'mobilePush', [['ios', 'iOS açık', 'checkbox'], ['android', 'Android açık', 'checkbox']]),
    panel('Uygulama özellikleri', 'features', [['passwordReset', 'E-posta ile şifre sıfırlama açık', 'checkbox']], 'Yalnızca e-posta gönderimi (SMTP) kurulduysa aç.'),
    h('form', { class: 'panel', onsubmit: act(async () => {
      const { error } = await db.auth.updateUser({ password: pass.value });
      if (error) throw error;
      pass.value = ''; toast('Şifren değişti.');
    }) }, h('h2', {}, 'Şifremi değiştir'), h('label', {}, 'Yeni şifre (en az 10 karakter)', pass), h('div', { class: 'actions' }, h('button', { class: 'primary' }, 'Değiştir'))));
}

async function dashboard(main) {
  const s = await rpc('admin_stats');
  const card = (text, v, link) => h('a', { class: 'card', href: `#${link}` }, h('span', {}, text), h('strong', {}, String(v)));
  const max = Math.max(1, ...s.daily.map((d) => d.orders));
  main.replaceChildren(h('h1', {}, 'Özet'), h('div', { class: 'cards' },
    card('Üye', s.users, 'kullanicilar'), card('Misafir', s.guests, 'kullanicilar'), card('Atölye (örnek hariç)', s.sellers, 'atolyeler'),
    card('Onay bekleyen atölye', s.unverified, 'atolyeler'), card('Ürün (örnek hariç)', s.products, 'urunler'), card('Sipariş', s.orders, 'siparisler'),
    card('Açık sipariş', s.openOrders, 'siparisler'), card('Toplam tutar', `${s.revenue.toLocaleString('tr-TR')} ₺`, 'siparisler'),
    card('İade talebi', s.returns, 'siparisler'), card('Yanıtsız soru', s.unanswered, 'sorular'), card('İncelenecek ödeme', s.review, 'odemeler')),
  h('div', { class: 'panel' }, h('h2', {}, 'Son 14 gün sipariş'), h('div', { class: 'chart' }, s.daily.map((d) => h('div', {}, String(d.orders),
    h('svg', { viewBox: '0 0 10 80', preserveAspectRatio: 'none' }, h('rect', { x: 0, width: 10, y: 80 - (d.orders / max) * 80, height: (d.orders / max) * 80 })),
    d.day.slice(8))))));
}

async function route() {
  const main = document.querySelector('main');
  if (!main) return;
  const name = location.hash.slice(1) || 'ozet';
  if (dlg.open) dlg.close();
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('on', a.hash === `#${name}`));
  const target = h('div', {});
  main.replaceChildren(target);
  try {
    if (name === 'kullanicilar') users(target);
    else if (name === 'ayarlar') await settings(target);
    else if (name === 'duyuru') target.replaceChildren(h('h1', {}, 'Bildirim gönder'), broadcastForm());
    else if (PAGES[name]) await crud(target, name);
    else await dashboard(target);
  } catch (e) { target.replaceChildren(h('p', { class: 'err' }, message(e))); }
}

async function start() {
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    const { data: ok, error } = await db.rpc('is_admin');
    if (ok) {
      app.replaceChildren(h('div', { class: 'shell' },
        h('nav', {}, h('b', {}, 'HAZAL'), MENU.map(([k, t]) => h('a', { href: `#${k}` }, t)),
          h('button', { onclick: async () => { await db.auth.signOut(); start(); } }, 'Çıkış')),
        h('main', {})));
      return route();
    }
    await db.auth.signOut();
    return login(error ? message(error) : ERRORS.ADMIN_ONLY);
  }
  login();
}

function login(problem) {
  const email = h('input', { type: 'email', required: true, autocomplete: 'username' });
  const password = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  dlg.close();
  app.replaceChildren(h('form', { class: 'login', onsubmit: act(async () => {
    const { error } = await db.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
    if (error) throw error;
    await start();
  }) }, h('h1', {}, 'Hazal Yönetim'), problem ? h('p', { class: 'err' }, problem) : null,
    h('label', {}, 'E-posta', email), h('label', {}, 'Şifre', password), h('button', { class: 'primary' }, 'Giriş yap')));
}

window.addEventListener('hashchange', route);
start();
