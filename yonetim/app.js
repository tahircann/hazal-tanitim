'use strict';
const { url, key, categories, regions, garments } = window.HAZAL;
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
  e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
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

/* ------------------------------------------------------------------ */
/* Günlük kullanım ekranları: kimlik ve JSON göstermez.                */
/* ------------------------------------------------------------------ */

const PAY = { kart: 'Kredi kartı', havale: 'Havale / EFT', kapida: 'Kapıda ödeme' };
const PRODUCT_STATUS = { published: 'Yayında', draft: 'Taslak (gizli)', soldout: 'Tükendi' };
const CONDITIONS = SELECTS['products.condition'];
const money = (n) => `${Number(n ?? 0).toLocaleString('tr-TR')} ₺`;
const when = (v) => (v ? new Date(v).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const day = (v) => new Date(`${v}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
const low = (s) => String(s ?? '').toLocaleLowerCase('tr-TR');

/** Bir tablonun tüm satırları. */
async function all(t) {
  const out = [];
  for (let offset = 0; ; offset += 200) {
    const { rows, total } = await rpc('admin_list', { p_table: t, p_limit: 200, p_offset: offset });
    out.push(...rows);
    if (!rows.length || out.length >= total) return out;
  }
}
const byId = (rows) => new Map(rows.map((r) => [r.id, r]));

/** Mağazanın ne gösterdiği: uygulamadaki kural ile aynı (src/api/catalog.ts). */
async function storeData() {
  const [products, sellers, config] = await Promise.all([all('products'), all('sellers'), all('app_config')]);
  const shops = byId(sellers);
  const isReal = (p) => { const s = shops.get(p.seller_id); return !!s?.owner_id && !s.is_demo; };
  const showDemo = config.find((c) => c.key === 'showDemo')?.value?.enabled === true;
  const realCount = products.filter((p) => p.status !== 'draft' && isReal(p)).length;
  const visible = (p) => p.status !== 'draft' && (isReal(p) || (showDemo && !realCount && !!shops.get(p.seller_id)?.is_demo));
  return { products, sellers, shops, showDemo, realCount, visible };
}

const badge = (text, tone) => h('span', { class: `badge ${tone || ''}` }, text);
const thumb = (src) => (src ? h('img', { class: 'thumb', src, alt: '', loading: 'lazy' }) : h('span', { class: 'thumb empty' }, 'Foto yok'));
function item({ image, title, sub, badges, end, onclick }) {
  return h(onclick ? 'button' : 'div', { class: 'item', type: onclick ? 'button' : null, onclick },
    image !== undefined ? thumb(image) : null,
    h('span', { class: 'grow' }, h('strong', {}, title), sub ? h('small', {}, sub) : null, badges ? h('span', { class: 'badges' }, badges) : null),
    end ? h('span', { class: 'end' }, end) : null);
}
const header = (title, help, action) => [h('div', { class: 'head' }, h('div', { class: 'grow' }, h('h1', {}, title), h('p', { class: 'help' }, help)), action || null)];

/** Arama, filtre düğmeleri ve "daha fazla göster" içeren liste. */
function browser({ rows, text, filters, render, empty, start }) {
  let q = '', current = start || 0, shown = 40;
  const list = h('div', { class: 'list' }), chips = h('div', { class: 'chips' });
  const draw = () => {
    const match = rows.filter((r) => (!filters || filters[current][1](r)) && (!q || low(text(r)).includes(low(q))));
    chips.replaceChildren(...(filters || []).map(([name, test], i) => h('button', { type: 'button', class: i === current ? 'on' : '',
      onclick: () => { current = i; shown = 40; draw(); } }, `${name} (${rows.filter(test).length})`)));
    list.replaceChildren(...(match.length ? match.slice(0, shown).map(render) : [h('p', { class: 'nothing' }, empty || 'Burada henüz bir şey yok.')]),
      match.length > shown ? h('button', { type: 'button', onclick: () => { shown += 40; draw(); } }, `Daha fazla göster (${match.length - shown})`) : '');
  };
  draw();
  return [chips, text ? h('input', { type: 'search', class: 'search', placeholder: 'Aramak için yaz…', 'aria-label': 'Ara', oninput: (e) => { q = e.target.value; shown = 40; draw(); } }) : null, list];
}

/** Açıklamalı form alanları. spec: [anahtar, etiket, tür, { help, options, required }] */
function form(spec, values) {
  const fields = spec.map(([k, text, type, o = {}]) => {
    const v = values?.[k] ?? o.initial;
    let input, read, node;
    if (type === 'switch') {
      input = h('input', { type: 'checkbox', checked: !!v });
      read = () => input.checked;
      node = h('label', { class: 'check' }, input, h('span', {}, text, o.help ? h('small', {}, o.help) : null));
    } else {
      if (type === 'select') {
        input = h('select', { required: o.required }, h('option', { value: '' }, 'Seçiniz…'), Object.entries(o.options).map(([a, b]) => h('option', { value: a }, b)));
        input.value = v ?? '';
        read = () => input.value || null;
      } else if (type === 'photos') {
        const g = images(v);
        input = g.node; read = g.read;
      } else if (type === 'long' || type === 'lines') {
        input = h('textarea', { required: o.required });
        input.value = type === 'lines' ? (v ?? []).join('\n') : v ?? '';
        read = () => (type === 'lines' ? input.value.split('\n').map((x) => x.trim()).filter(Boolean) : input.value.trim());
      } else {
        input = h('input', { type, required: o.required, min: type === 'number' ? 0 : null, value: v ?? '' });
        read = () => (type === 'number' ? (input.value === '' ? null : Number(input.value)) : type === 'date' ? input.value || null : input.value.trim());
      }
      node = h(type === 'photos' ? 'div' : 'label', { class: 'field' }, h('b', {}, text, o.required ? ' *' : ''), o.help ? h('small', {}, o.help) : null, input);
    }
    return { k, node, read };
  });
  const snapshot = () => Object.fromEntries(fields.map((f) => [f.k, f.read()]));
  const before = snapshot();
  return {
    node: (key) => fields.find((f) => f.k === key).node,
    all: snapshot,
    changed: () => Object.fromEntries(Object.entries(snapshot()).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k]))),
  };
}
const section = (title, f, keys, closed) => h(closed ? 'details' : 'section', {}, h(closed ? 'summary' : 'h2', {}, title), keys.map((k) => f.node(k)));

const save = (t, keyOf, row) => rpc('admin_save', { p_table: t, p_key: keyOf, p_row: row });
function removeButton(text, warning, fn) {
  return h('button', { type: 'button', class: 'danger', onclick: act(async () => {
    if (!confirm(warning)) return;
    await fn(); dlg.close(); toast('Silindi.'); route();
  }) }, text);
}
function sheet(title, content, onSave, extra, saveText = 'Kaydet') {
  open(h('h1', {}, title), h('form', { onsubmit: act(async () => { if (onSave) { await onSave(); } }) }, content,
    h('div', { class: 'actions sticky' }, onSave ? h('button', { class: 'primary' }, saveText) : null, extra || null, h('span', { class: 'grow' }), closeButton())));
}
const done = (text = 'Kaydedildi.') => { dlg.close(); toast(text); route(); };

/* ---------------------------- Ürünler ----------------------------- */

function productForm(p, data) {
  const shopNames = Object.fromEntries(data.sellers.map((s) => [s.id, s.is_demo ? `${s.name} (örnek)` : s.name]));
  const r = p?.rental;
  const f = form([
    ['images', 'Fotoğraflar', 'photos', { help: 'Birden fazla seçebilirsin. İlk fotoğraf vitrinde görünür.' }],
    ['title', 'Ürün adı', 'text', { required: true, help: 'Örnek: Bordo Kadife Abiye' }],
    ['seller_id', 'Hangi atölyenin ürünü?', 'select', { required: true, options: shopNames }],
    ['category_id', 'Kategori', 'select', { required: true, options: categories }],
    ['status', 'Yayın durumu', 'select', { required: true, options: PRODUCT_STATUS, initial: 'published' }],
    ['price', 'Satış fiyatı (₺)', 'number', { required: true }],
    ['old_price', 'İndirimden önceki fiyat (₺)', 'number', { help: 'İndirim yoksa boş bırak.' }],
    ['stock', 'Stokta kaç adet var?', 'number', { required: true, initial: 1 }],
    ['buyable', 'Satın alınabilir', 'switch', { initial: true }],
    ['rent', 'Kiralığa da veriliyor', 'switch', { initial: !!r }],
    ['daily', 'Günlük kira (₺)', 'number', { initial: r?.dailyPrice }],
    ['deposit', 'Depozito (₺)', 'number', { initial: r?.deposit }],
    ['minDays', 'En az kaç gün kiralanır?', 'number', { initial: r?.minDays ?? 1 }],
    ['story', 'Ürün açıklaması', 'long'],
    ['region_id', 'Yöre', 'select', { options: regions, help: 'Boş bırakırsan atölyenin yöresi kullanılır.' }],
    ['gender', 'Kimin için?', 'select', { required: true, options: SELECTS['products.gender'], initial: 'kadin' }],
    ['age_group', 'Yaş grubu', 'select', { required: true, options: SELECTS['products.age_group'], initial: 'yetiskin' }],
    ['condition', 'Ürünün hali', 'select', { required: true, options: CONDITIONS, initial: 'new' }],
    ['era', 'Kullanım durumu', 'text', { help: 'İkinci el için zorunlu. Örnek: Bir kez giyildi' }],
    ['sizes', 'Bedenler', 'lines', { help: 'Her satıra bir beden yaz.' }],
    ['variants', 'Renk / model seçenekleri', 'lines', { help: 'Her satıra bir seçenek yaz.' }],
    ['fabric', 'Kumaş', 'text'], ['lining', 'Astar', 'text'],
    ['made_to_order_days', 'Sipariş üzerine dikiliyorsa kaç gün sürer?', 'number', { help: 'Hazır ürünse boş bırak.' }],
    ['custom_tailoring', 'Ölçüye özel dikim yapılır', 'switch'],
    ['handmade', 'El işi', 'switch', { initial: true }],
    ['fast_shipping', 'Hızlı kargo', 'switch'],
  ], p);

  sheet(p ? 'Ürünü düzenle' : 'Yeni ürün', [
    p ? h('p', { class: 'note' }, data.visible(p) ? '✅ Bu ürün mağazada görünüyor.' : `⚠️ Bu ürün mağazada görünmüyor: ${p.status === 'draft' ? 'taslak durumda.' : data.shops.get(p.seller_id)?.is_demo ? 'örnek (deneme) kaydı.' : 'atölyenin sahibi yok.'}`) : null,
    section('Temel bilgiler', f, ['images', 'title', 'seller_id', 'category_id', 'status', 'story']),
    section('Fiyat ve stok', f, ['price', 'old_price', 'stock', 'buyable']),
    section('Kiralama', f, ['rent', 'daily', 'deposit', 'minDays']),
    section('Diğer özellikler (isteğe bağlı)', f, ['region_id', 'gender', 'age_group', 'condition', 'era', 'sizes', 'variants', 'fabric', 'lining', 'made_to_order_days', 'custom_tailoring', 'handmade', 'fast_shipping'], true),
  ], async () => {
    const v = f.all();
    if (v.condition === 'used' && !v.era) throw new Error('İkinci el ürün için "Kullanım durumu" yazılmalı.');
    if (v.rent && !(v.daily > 0 && v.deposit != null)) throw new Error('Kiralık ürün için günlük kira ve depozito yazılmalı.');
    const out = p ? f.changed() : v;
    if (['rent', 'daily', 'deposit', 'minDays'].some((k) => k in out)) out.rental = v.rent ? { dailyPrice: v.daily, deposit: v.deposit, minDays: v.minDays || 1 } : null;
    for (const k of ['rent', 'daily', 'deposit', 'minDays']) delete out[k];
    for (const k of ['era', 'lining']) if (out[k] === '') out[k] = null;
    if ('category_id' in out) out.garment = garments[out.category_id];
    if (!p || ('region_id' in out && !out.region_id)) out.region_id = v.region_id || data.shops.get(v.seller_id).region_id;
    if (!p) for (const k of Object.keys(out)) if (out[k] === null) delete out[k];
    if (Object.keys(out).length) await save('products', p ? { id: p.id } : null, out);
    done();
  }, p ? removeButton('Ürünü sil', `"${p.title}" kalıcı olarak silinecek. Geçici olarak gizlemek istersen silmek yerine "Taslak" yap. Silinsin mi?`, () => rpc('admin_delete', { p_table: 'products', p_key: { id: p.id } })) : null);
}

async function productsPage(main) {
  const data = await storeData();
  main.replaceChildren(...header('Ürünler', 'Düzenlemek için ürüne dokun.',
    h('button', { class: 'primary', onclick: () => productForm(null, data) }, '+ Yeni ürün')),
  data.realCount ? '' : h('p', { class: 'note warn' }, data.showDemo ? 'Gerçek ürün yok; mağazada örnek ürünler gösteriliyor.' : 'Mağazada şu an hiç ürün görünmüyor. Gerçek bir atölyeye ürün ekle ya da Ayarlar’dan örnek ürünleri göster.'),
  ...browser({
    rows: data.products,
    text: (p) => `${p.title} ${data.shops.get(p.seller_id)?.name} ${categories[p.category_id]}`,
    filters: [['Hepsi', () => true], ['Mağazada görünen', data.visible], ['Gizli', (p) => !data.visible(p)], ['Tükendi', (p) => p.status === 'soldout'], ['Örnek', (p) => !!data.shops.get(p.seller_id)?.is_demo]],
    render: (p) => item({
      image: p.images?.[0] ?? null, title: p.title,
      sub: `${data.shops.get(p.seller_id)?.name ?? ''} · ${categories[p.category_id] ?? ''}`,
      badges: [data.visible(p) ? badge('Mağazada görünüyor', 'ok') : badge('Mağazada görünmüyor', 'off'), data.shops.get(p.seller_id)?.is_demo ? badge('Örnek') : null, p.status !== 'published' ? badge(PRODUCT_STATUS[p.status], 'warn') : null],
      end: [h('strong', {}, money(p.price)), h('small', {}, `Stok: ${p.stock}`)],
      onclick: () => productForm(p, data),
    }),
  }));
}

/* ---------------------------- Atölyeler --------------------------- */

function shopForm(s) {
  const f = form([
    ['name', 'Atölye adı', 'text', { required: true }], ['master_name', 'Usta / sorumlu kişi', 'text', { required: true }],
    ['city', 'Şehir', 'text', { required: true }], ['region_id', 'Yöre', 'select', { required: true, options: regions }],
    ['since', 'Hangi yıldan beri?', 'number', { required: true, initial: new Date().getFullYear() }],
    ['verified', 'Doğrulanmış usta rozeti', 'switch', { help: 'Açarsan atölyenin yanında güven rozeti görünür.' }],
    ['vacation', 'Tatil modu', 'switch', { help: 'Açıkken bu atölyeden sipariş verilemez.' }],
    ['story', 'Atölyenin hikâyesi', 'long'], ['quote', 'Ustanın sözü', 'text'],
    ['specialties', 'Uzmanlık alanları', 'lines', { help: 'Her satıra bir tane yaz.' }],
    ['response_time', 'Ne kadar sürede yanıt verir?', 'text'],
  ], s);
  sheet(s ? 'Atölyeyi düzenle' : 'Yeni atölye', [
    s?.is_demo ? h('p', { class: 'note' }, 'Bu bir örnek (deneme) atölyesi. Buradan sipariş alınamaz.') : null,
    !s ? h('p', { class: 'note' }, 'Panelden açılan atölyenin sahibi olmadığı için sipariş alamaz. Satıcının, uygulamada Hesabım → "Atölyeni aç" adımını kendisinin yapması gerekir.') : null,
    section('Bilgiler', f, ['name', 'master_name', 'city', 'region_id', 'since']),
    section('Durum', f, ['verified', 'vacation']),
    section('Tanıtım yazıları (isteğe bağlı)', f, ['story', 'quote', 'specialties', 'response_time'], true),
  ], async () => {
    const out = s ? f.changed() : f.all();
    if (Object.keys(out).length) await save('sellers', s ? { id: s.id } : null, out);
    done();
  }, s ? removeButton('Atölyeyi sil', `"${s.name}" ve TÜM ürünleri kalıcı olarak silinecek. Emin misin?`, () => rpc('admin_delete', { p_table: 'sellers', p_key: { id: s.id } })) : null);
}

async function shopsPage(main) {
  const data = await storeData();
  main.replaceChildren(...header('Atölyeler', 'Satıcılar. Onaylamak ya da düzenlemek için atölyeye dokun.',
    h('button', { class: 'primary', onclick: () => shopForm(null) }, '+ Yeni atölye')),
  ...browser({
    rows: [...data.sellers].sort((a, b) => a.is_demo - b.is_demo),
    text: (s) => `${s.name} ${s.master_name} ${s.city}`,
    filters: [['Hepsi', () => true], ['Gerçek', (s) => !s.is_demo], ['Onay bekleyen', (s) => !s.is_demo && !s.verified], ['Örnek', (s) => s.is_demo]],
    render: (s) => item({
      title: s.name, sub: `${s.master_name} · ${s.city} · ${data.products.filter((p) => p.seller_id === s.id).length} ürün`,
      badges: [s.is_demo ? badge('Örnek') : s.verified ? badge('Doğrulanmış', 'ok') : badge('Onay bekliyor', 'warn'), s.vacation ? badge('Tatilde', 'off') : null],
      onclick: () => shopForm(s),
    }),
  }));
}

/* ---------------------------- Siparişler -------------------------- */

function orderView(o, shop) {
  const f = form([
    ['status', 'Sipariş ne aşamada?', 'select', { required: true, options: STATUS }],
    ['tracking_no', 'Kargo takip numarası', 'text'],
  ], o);
  const a = o.address || {}, t = o.totals || {};
  const line = (k, v) => (v ? h('p', { class: 'line' }, h('span', {}, k), h('b', {}, v)) : null);
  sheet(`Sipariş ${o.number}`, [
    o.return_requested ? h('p', { class: 'note warn' }, 'Müşteri iade talebinde bulundu.') : null,
    h('section', {}, h('h2', {}, 'Durumu güncelle'), f.node('status'), f.node('tracking_no'), h('p', { class: 'help' }, 'Durumu değiştirip kaydedince müşteriye bildirim gider.')),
    h('section', {}, h('h2', {}, 'Ürünler'), o.items.map((i) => line(`${i.qty} × ${i.title} (beden ${i.size}${i.rental ? `, kiralık ${day(i.rental.start)} – ${day(i.rental.end)}` : ''})`, money(i.unitPrice * (i.rental?.days ?? i.qty))))),
    h('section', {}, h('h2', {}, 'Teslimat'), line('Alıcı', a.fullName), line('Telefon', a.phone), line('Adres', [a.line, a.ilce, a.il].filter(Boolean).join(', ')), line('Kargo', o.shipping_method === 'hizli' ? 'Hızlı' : 'Standart'), line('Atölye', shop?.name), line('Sipariş tarihi', when(o.created_at))),
    h('section', {}, h('h2', {}, 'Ödeme'), line('Yöntem', PAY[o.payment?.method] ?? o.payment?.method), line('Ürünler', money(t.subtotal)), line('İndirim', t.discount ? `-${money(t.discount)}` : ''), line('Kargo', money(t.shipping)), line('Depozito', t.deposit ? money(t.deposit) : ''), line('Hediye paketi', t.giftWrap ? money(t.giftWrap) : ''), line('TOPLAM', money(t.total))),
  ], async () => {
    const v = f.all();
    await rpc('admin_order_status', { p_order: o.id, p_status: v.status, p_tracking: v.tracking_no });
    done();
  });
}

async function ordersPage(main) {
  const [orders, sellers] = await Promise.all([all('orders'), all('sellers')]);
  const shops = byId(sellers);
  const openOne = (o) => ['alindi', 'hazirlaniyor'].includes(o.status);
  main.replaceChildren(...header('Siparişler', 'Kargo bilgisi girmek ya da durumu değiştirmek için siparişe dokun.'), ...browser({
    rows: orders, empty: 'Henüz sipariş yok.',
    text: (o) => `${o.number} ${o.buyer_name} ${shops.get(o.seller_id)?.name}`,
    filters: [['Hepsi', () => true], ['Gönderilmeyi bekleyen', openOne], ['Yolda', (o) => ['kargoda', 'dagitimda'].includes(o.status)], ['İade talebi', (o) => o.return_requested && o.status !== 'depozitoiade']],
    render: (o) => item({
      title: `${o.buyer_name} · ${o.number}`, sub: `${o.items.map((i) => i.title).join(', ')} — ${when(o.created_at)}`,
      badges: [badge(STATUS[o.status], openOne(o) ? 'warn' : 'ok'), o.return_requested ? badge('İade talebi', 'off') : null],
      end: h('strong', {}, money(o.totals.total)), onclick: () => orderView(o, shops.get(o.seller_id)),
    }),
  }));
}

/* ------------------------- Soru, yorum, mesaj --------------------- */

async function questionsPage(main) {
  const [rows, products] = await Promise.all([all('questions'), all('products')]);
  const names = byId(products);
  main.replaceChildren(...header('Sorular', 'Müşterilerin ürün sayfasından sorduğu sorular. Yanıtın herkese görünür.'), ...browser({
    rows, empty: 'Burada bekleyen soru yok.', text: (q) => `${q.question} ${q.asker} ${names.get(q.product_id)?.title}`,
    filters: [['Yanıt bekleyen', (q) => !q.answer], ['Yanıtlanan', (q) => !!q.answer], ['Hepsi', () => true]],
    render: (q) => item({
      title: q.question, sub: `${q.asker} · ${names.get(q.product_id)?.title ?? ''} · ${when(q.created_at)}`,
      badges: [q.answer ? badge('Yanıtlandı', 'ok') : badge('Yanıt bekliyor', 'warn')],
      onclick: () => {
        const f = form([['answer', 'Yanıtın', 'long', { required: true }]], q);
        sheet('Soruyu yanıtla', [h('p', { class: 'note' }, q.question), f.node('answer')], async () => {
          await save('questions', { id: q.id }, { answer: f.all().answer, answered_at: new Date().toISOString() });
          done('Yanıt yayınlandı.');
        }, removeButton('Soruyu sil', 'Bu soru silinsin mi?', () => rpc('admin_delete', { p_table: 'questions', p_key: { id: q.id } })), 'Yanıtı yayınla');
      },
    }),
  }));
}

async function reviewsPage(main) {
  const [rows, products] = await Promise.all([all('reviews'), all('products')]);
  const names = byId(products);
  main.replaceChildren(...header('Yorumlar', 'Uygunsuz bir yorumu silmek için üzerine dokun.'), ...browser({
    rows, empty: 'Henüz yorum yok.', text: (r) => `${r.author} ${r.text} ${names.get(r.product_id)?.title}`,
    render: (r) => item({
      image: r.photo_url ?? undefined, title: `${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} ${r.author}`, sub: `${r.text} — ${names.get(r.product_id)?.title ?? ''}`,
      onclick: () => sheet('Yorum', [h('p', {}, r.text), h('p', { class: 'help' }, `${r.author} · ${when(r.created_at)}`)], null,
        removeButton('Yorumu sil', 'Bu yorum kalıcı olarak silinsin mi?', () => rpc('admin_delete', { p_table: 'reviews', p_key: { id: r.id } }))),
    }),
  }));
}

async function messagesPage(main) {
  const [rows, sellers] = await Promise.all([all('conversations'), all('sellers')]);
  const shops = byId(sellers);
  main.replaceChildren(...header('Mesajlar', 'Müşteriler ile atölyeler arasındaki yazışmalar (yalnızca okuma).'), ...browser({
    rows: rows.sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)), empty: 'Henüz mesajlaşma yok.',
    text: (c) => `${c.buyer_name} ${shops.get(c.seller_id)?.name}`,
    render: (c) => item({ title: `${c.buyer_name || 'Müşteri'} ↔ ${shops.get(c.seller_id)?.name ?? ''}`, sub: `Son mesaj: ${when(c.last_message_at)}`,
      onclick: act(async () => {
        const { rows: msgs } = await rpc('admin_list', { p_table: 'messages', p_filter: { conversation_id: c.id }, p_limit: 200 });
        const say = (m) => m.text || (m.image_url ? 'Fotoğraf gönderdi' : m.offer ? `Fiyat teklifi: ${money(m.offer.amount)}` : m.quote ? `Dikim fiyatı: ${money(m.quote.price)}` : m.measure ? 'Ölçülerini gönderdi' : 'Ürün paylaştı');
        sheet(c.buyer_name || 'Yazışma', msgs.reverse().map((m) => h('p', { class: `bubble ${m.from_role}` }, h('small', {}, `${m.from_role === 'buyer' ? 'Müşteri' : 'Usta'} · ${when(m.created_at)}`), say(m),
          m.image_url ? h('img', { src: m.image_url, alt: '' }) : null)), null);
      }) }),
  }));
}

/* ------------------------------ Üyeler ---------------------------- */

async function usersPage(main) {
  const rows = [];
  for (let offset = 0; ; offset += 200) {
    const r = await rpc('admin_users', { p_guests: false, p_limit: 200, p_offset: offset });
    rows.push(...r.rows);
    if (!r.rows.length || rows.length >= r.total) break;
  }
  const userDialog = (u) => {
    const run = (action, text, warning, danger) => h('button', { type: 'button', class: danger ? 'danger' : '', onclick: act(async () => {
      if (warning && !confirm(warning)) return;
      await rpc('admin_user_action', { p_user: u.id, p_action: action });
      done('Tamam.');
    }) }, text);
    const line = (k, v) => h('p', { class: 'line' }, h('span', {}, k), h('b', {}, String(v || '—')));
    open(h('h1', {}, u.name || u.email),
      line('E-posta', u.email), line('Telefon', u.phone), line('Şehir', u.city), line('Atölyesi', u.shop), line('Sipariş sayısı', String(u.orders)), line('Son giriş', when(u.last_sign_in_at)),
      h('div', { class: 'actions' },
        h('button', { type: 'button', onclick: () => notifyForm(u) }, 'Bildirim gönder'),
        h('button', { type: 'button', onclick: act(async () => {
          const { error } = await db.auth.resetPasswordForEmail(u.email);
          if (error) throw error;
          toast('Şifre yenileme e-postası istendi.');
        }) }, 'Şifre yenileme e-postası'),
        !u.confirmed ? run('confirm', 'E-postasını onayla') : null,
        u.admin ? run('remove_admin', 'Yöneticiliğini kaldır', 'Yönetici yetkisi kaldırılsın mı?') : run('make_admin', 'Yönetici yap', `${u.email} bu panelde HER ŞEYİ yapabilecek. Emin misin?`),
        u.banned ? run('unban', 'Engelini kaldır') : run('ban', 'Girişini engelle', 'Bu kişi artık giriş yapamayacak. Devam edilsin mi?', true),
        run('delete', 'Hesabı sil', 'Hesap, atölyesi, ürünleri ve mesajları kalıcı olarak silinecek. Emin misin?', true),
        h('span', { class: 'grow' }), closeButton()));
  };
  main.replaceChildren(...header('Üyeler', 'Kayıtlı müşteriler ve satıcılar. İşlem yapmak için kişiye dokun.'), ...browser({
    rows, text: (u) => `${u.name} ${u.email} ${u.phone} ${u.shop}`,
    filters: [['Hepsi', () => true], ['Satıcılar', (u) => !!u.shop], ['Yöneticiler', (u) => u.admin], ['Engelliler', (u) => u.banned]],
    render: (u) => item({ title: u.name || u.email, sub: [u.email, u.phone].filter(Boolean).join(' · '),
      badges: [u.admin ? badge('Yönetici', 'ok') : null, u.shop ? badge(`Atölye: ${u.shop}`) : null, u.banned ? badge('Engelli', 'off') : null],
      end: h('small', {}, `${u.orders} sipariş`), onclick: () => userDialog(u) }),
  }));
}

/* ------------------------- Kupon ve vitrin ------------------------ */

async function couponsPage(main) {
  const rows = await all('coupons');
  const edit = (c) => {
    const f = form([
      ['code', 'Kupon kodu', 'text', { required: true, help: 'Müşterinin yazacağı kod. Örnek: HOSGELDIN10' }],
      ['kind', 'Ne sağlıyor?', 'select', { required: true, options: SELECTS['coupons.kind'], initial: 'percent' }],
      ['value', 'Yüzde kaç indirim?', 'number', { initial: 10, help: 'Ücretsiz kargo seçtiysen 0 bırakabilirsin.' }],
      ['active', 'Kupon şu an kullanılabilir', 'switch', { initial: true }],
    ], c);
    sheet(c ? 'Kuponu düzenle' : 'Yeni kupon', [f.node('code'), f.node('kind'), f.node('value'), f.node('active')], async () => {
      const v = f.all();
      v.code = v.code.toLocaleUpperCase('en-US').replace(/\s+/g, '');
      v.value = v.value || 0;
      if (v.kind === 'percent' && !(v.value > 0 && v.value <= 100)) throw new Error('İndirim yüzdesi 1 ile 100 arasında olmalı.');
      await save('coupons', c ? { code: c.code } : null, v);
      done();
    }, c ? removeButton('Kuponu sil', `${c.code} kuponu silinsin mi?`, () => rpc('admin_delete', { p_table: 'coupons', p_key: { code: c.code } })) : null);
  };
  main.replaceChildren(...header('İndirim kuponları', 'Müşterilerin sepette kullanacağı kodlar.', h('button', { class: 'primary', onclick: () => edit() }, '+ Yeni kupon')), ...browser({
    rows, empty: 'Henüz kupon yok.',
    render: (c) => item({ title: c.code, sub: c.kind === 'percent' ? `%${c.value} indirim` : 'Ücretsiz kargo', badges: [c.active ? badge('Açık', 'ok') : badge('Kapalı', 'off')], onclick: () => edit(c) }),
  }));
}

async function showcasePage(main) {
  const [rows, data] = await Promise.all([all('showcase_slots'), storeData()]);
  const names = byId(data.products);
  // Haftalar Türkiye saatine göre pazartesi başlar.
  const monday = new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' })}T12:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const weeks = [0, 1, 2, 3].map((i) => new Date(monday.getTime() + i * 7 * 864e5).toISOString().slice(0, 10));
  const add = () => {
    const options = Object.fromEntries(data.products.filter((p) => p.status !== 'draft').map((p) => [p.id, `${p.title} — ${data.shops.get(p.seller_id)?.name}`]));
    const f = form([
      ['week_start', 'Hangi hafta?', 'select', { required: true, initial: weeks[0], options: Object.fromEntries(weeks.map((w, i) => [w, i === 0 ? `Bu hafta (${day(w)})` : `${day(w)} haftası`])) }],
      ['product_id', 'Öne çıkarılacak ürün', 'select', { required: true, options, help: 'Her atölye haftada bir ürün gösterebilir.' }],
    ]);
    sheet('Vitrine ürün ekle', [f.node('week_start'), f.node('product_id')], async () => {
      const v = f.all();
      await save('showcase_slots', null, { ...v, seller_id: names.get(v.product_id).seller_id });
      done('Vitrine eklendi.');
    });
  };
  main.replaceChildren(...header('Haftanın Vitrini', 'Ana sayfanın en üstünde öne çıkan ürünler.', h('button', { class: 'primary', onclick: add }, '+ Ürün ekle')), ...browser({
    rows: rows.filter((r) => r.week_start >= weeks[0]).sort((a, b) => a.week_start.localeCompare(b.week_start)),
    empty: 'Vitrinde ürün yok.',
    render: (r) => {
      const p = names.get(r.product_id);
      return item({ image: p?.images?.[0] ?? null, title: p?.title ?? '', sub: `${day(r.week_start)} haftası · ${data.shops.get(r.seller_id)?.name ?? ''}`,
        badges: [p && data.visible(p) ? badge('Mağazada görünüyor', 'ok') : badge('Mağazada görünmüyor', 'off')],
        onclick: () => sheet('Vitrindeki ürün', [h('p', {}, p?.title)], null, removeButton('Vitrinden çıkar', 'Ürün vitrinden çıkarılsın mı? (Ürün silinmez.)',
          () => rpc('admin_delete', { p_table: 'showcase_slots', p_key: { week_start: r.week_start, seller_id: r.seller_id } }))) });
    },
  }));
}

/* ---------------------- Duyuru, ayarlar, ana sayfa ---------------- */

function broadcastForm(user) {
  const f = form([['title', 'Başlık', 'text', { required: true, help: 'Kısa olsun. Örnek: Bahar indirimi başladı' }], ['body', 'Mesaj', 'long']]);
  return h('form', { class: 'panel', onsubmit: act(async (ev) => {
    if (!user && !confirm('Bu bildirim TÜM üyelere gidecek ve geri alınamayacak. Gönderilsin mi?')) return;
    const v = f.all();
    const n = await rpc('admin_broadcast', { p_title: v.title, p_body: v.body, p_user: user?.id ?? null });
    ev.target.reset(); toast(`${n} kişiye gönderildi.`);
    if (user) dlg.close();
  }) }, f.node('title'), f.node('body'), h('div', { class: 'actions' }, h('button', { class: 'primary' }, 'Gönder'), user ? closeButton() : null));
}
const notifyForm = (u) => open(h('h1', {}, `${u.name || u.email} kişisine bildirim`), broadcastForm(u));

async function announcePage(main) {
  main.replaceChildren(...header('Duyuru gönder', 'Yazdığın mesaj tüm üyelerin Bildirimler ekranına düşer.'), broadcastForm());
}

async function settingsPage(main) {
  const cfg = Object.fromEntries((await all('app_config')).map((r) => [r.key, r.value]));
  const put = async (k, value) => {
    await save('app_config', k in cfg ? { key: k } : null, k in cfg ? { value } : { key: k, value });
    cfg[k] = value;
  };
  const panel = (title, help, k, spec, check) => {
    const f = form(spec, cfg[k]);
    return h('form', { class: 'panel', onsubmit: act(async () => {
      const value = { ...cfg[k], ...f.all() };
      if (check && (await check(value)) === false) return;
      await put(k, value); toast('Kaydedildi.');
    }) }, h('h2', {}, title), h('p', { class: 'help' }, help), spec.map(([key]) => f.node(key)), h('div', { class: 'actions' }, h('button', { class: 'primary' }, 'Kaydet')));
  };
  const pass = form([['password', 'Yeni şifre', 'password', { required: true, help: 'En az 10 karakter.' }]]);
  main.replaceChildren(...header('Ayarlar', 'Mağazanın genel ayarları.'),
    panel('Örnek ürünler', 'Deneme amaçlı hazır ürünleri mağazada gösterir. Gerçek bir ürün yayınlandığında örnekler kendiliğinden gizlenir. Örnek ürünlerden sipariş verilemez.',
      'showDemo', [['enabled', 'Örnek ürünleri mağazada göster', 'switch']]),
    panel('Havale / EFT ile ödeme', 'Üç alanı da doldurursan müşteriler havale seçebilir. Hepsini boşaltırsan seçenek kapanır.', 'bank',
      [['bank', 'Banka adı', 'text'], ['holder', 'Hesap sahibinin adı', 'text'], ['iban', 'IBAN', 'text']], async (v) => {
        const filled = [v.bank, v.holder, v.iban].filter(Boolean).length;
        if (filled && filled < 3) throw new Error('Banka, hesap sahibi ve IBAN birlikte yazılmalı.');
        if (!filled) {
          if ('bank' in cfg) { await rpc('admin_delete', { p_table: 'app_config', p_key: { key: 'bank' } }); delete cfg.bank; }
          toast('Havale seçeneği kapatıldı.');
          return false;
        }
      }),
    panel('Kredi kartı ile ödeme', 'PayTR hesabı onaylanmadan açma; müşteriler ödeme yapamaz.', 'paytr', [['enabled', 'Kartla ödeme açık', 'switch']]),
    panel('Haftanın Vitrini', 'Bir haftada en fazla kaç atölye öne çıkabilir?', 'showcase', [['limit', 'Atölye sayısı', 'number', { required: true }]]),
    h('details', { class: 'panel' }, h('summary', {}, 'Teknik ayarlar'),
      panel('Telefon bildirimleri', 'Uygulama mağazası kurulumu tamamlanmadan açma.', 'mobilePush', [['ios', 'iPhone', 'switch'], ['android', 'Android', 'switch']]),
      panel('E-posta ile şifre yenileme', 'E-posta gönderimi kurulmadan açma.', 'features', [['passwordReset', 'Açık', 'switch']])),
    h('form', { class: 'panel', onsubmit: act(async (ev) => {
      const { password } = pass.all();
      if (password.length < 10) throw new Error('Şifre en az 10 karakter olmalı.');
      const { error } = await db.auth.updateUser({ password });
      if (error) throw error;
      ev.target.reset(); toast('Şifren değişti.');
    }) }, h('h2', {}, 'Giriş şifremi değiştir'), pass.node('password'), h('div', { class: 'actions' }, h('button', { class: 'primary' }, 'Şifreyi değiştir'))));
}

async function homePage(main) {
  const [s, data] = await Promise.all([rpc('admin_stats'), storeData()]);
  const visible = data.products.filter(data.visible).length;
  const todo = [
    [s.openOrders, 'sipariş gönderilmeyi bekliyor', 'siparisler'], [s.returns, 'iade talebi var', 'siparisler'],
    [s.unanswered, 'soru yanıt bekliyor', 'sorular'], [s.unverified, 'atölye onay bekliyor', 'atolyeler'], [s.review, 'kart ödemesi incelenmeli', 'odemeler'],
  ].filter(([n]) => n);
  const quick = (icon, text, fn) => h('button', { type: 'button', class: 'card', onclick: fn }, h('strong', {}, icon), h('span', {}, text));
  const stat = (text, v, link) => h('a', { class: 'card', href: `#${link}` }, h('span', {}, text), h('strong', {}, String(v)));
  main.replaceChildren(...header('Hoş geldin 👋', 'Mağazanın bugünkü durumu.'),
    visible ? h('p', { class: 'note ok' }, `Mağazada ${visible} ürün görünüyor.`)
      : h('p', { class: 'note warn' }, 'Mağazada şu an HİÇ ürün görünmüyor. Listedeki örnek ürünler müşterilerden gizli. ',
        h('a', { href: '#ayarlar' }, 'Örnekleri gösterebilir'), ' ya da gerçek ürün ekleyebilirsin.'),
    h('h2', {}, 'Yapman gerekenler'),
    h('div', { class: 'list' }, todo.length ? todo.map(([n, text, link]) => h('a', { class: 'item', href: `#${link}` }, h('span', { class: 'grow' }, h('strong', {}, `${n} ${text}`)), '›'))
      : h('p', { class: 'nothing' }, 'Bekleyen işin yok. 🎉')),
    h('h2', {}, 'Hızlı işlemler'),
    h('div', { class: 'cards' }, quick('➕', 'Yeni ürün ekle', () => productForm(null, data)), quick('📣', 'Duyuru gönder', () => (location.hash = 'duyuru')),
      quick('🏷️', 'Kupon oluştur', () => (location.hash = 'kuponlar')), quick('🛍️', 'Mağazayı aç', () => window.open('/magaza/', '_blank', 'noopener'))),
    h('h2', {}, 'Rakamlar'),
    h('div', { class: 'cards' }, stat('Üye', s.users, 'uyeler'), stat('Gerçek atölye', s.sellers, 'atolyeler'), stat('Gerçek ürün', s.products, 'urunler'),
      stat('Toplam sipariş', s.orders, 'siparisler'), stat('Sipariş tutarı', money(s.revenue), 'siparisler')));
}

/* ------------------------------ Menü ------------------------------ */

const VIEWS = { '': homePage, siparisler: ordersPage, urunler: productsPage, atolyeler: shopsPage, uyeler: usersPage, sorular: questionsPage,
  yorumlar: reviewsPage, mesajlar: messagesPage, duyuru: announcePage, kuponlar: couponsPage, vitrin: showcasePage, ayarlar: settingsPage };
const MENU = [
  [null, [['', '🏠 Ana sayfa'], ['siparisler', '📦 Siparişler'], ['urunler', '👗 Ürünler'], ['atolyeler', '🧵 Atölyeler'], ['uyeler', '👤 Üyeler']]],
  ['Müşteriler', [['sorular', '❓ Sorular'], ['yorumlar', '⭐ Yorumlar'], ['mesajlar', '💬 Mesajlar'], ['duyuru', '📣 Duyuru gönder']]],
  ['Satış', [['kuponlar', '🏷️ Kuponlar'], ['vitrin', '🖼️ Haftanın Vitrini'], ['ayarlar', '⚙️ Ayarlar']]],
];
const ADVANCED = ['odemeler', 'profiller', 'adresler', 'bildirimler', 'favoriler', 'takipler', 'koleksiyonlar', 'ayarkayitlari', 'kayitlar'];

async function route() {
  const main = document.querySelector('main');
  if (!main) return;
  const name = location.hash.slice(1);
  if (dlg.open) dlg.close();
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === `#${name}`));
  document.querySelector('nav').classList.remove('open');
  const target = h('div', {}, h('p', { class: 'nothing' }, 'Yükleniyor…'));
  main.replaceChildren(target);
  try {
    if (ADVANCED.includes(name)) await crud(target, name);
    else await (VIEWS[name] ?? homePage)(target);
  } catch (e) { target.replaceChildren(h('p', { class: 'err' }, message(e))); }
}

function shell() {
  const link = ([k, t]) => h('a', { href: `#${k}` }, t);
  const nav = h('nav', {},
    h('div', { class: 'brand' }, h('b', {}, 'HAZAL'), h('button', { type: 'button', class: 'burger', onclick: () => nav.classList.toggle('open') }, '☰ Menü')),
    h('div', { class: 'links' },
      MENU.map(([group, links]) => [group ? h('h3', {}, group) : null, links.map(link)]),
      h('details', {}, h('summary', {}, 'Gelişmiş'), ADVANCED.map((k) => link([k, PAGES[k][0]]))),
      h('button', { type: 'button', onclick: async () => { await db.auth.signOut(); start(); } }, 'Çıkış yap')));
  return h('div', { class: 'shell' }, nav, h('main', {}));
}

async function start() {
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    const { data: ok, error } = await db.rpc('is_admin');
    if (ok) {
      app.replaceChildren(shell());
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
