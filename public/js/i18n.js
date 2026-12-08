// Translations for the page. English is the default and the fallback: a key
// missing in another language shows in English.
//
// In index.html: data-i18n="key" sets an element's text, and
// data-i18n-attr="placeholder:key, aria-label:key" sets attributes.
// In code: t('key', { name: value }) fills {name}; a translation can also be a
// function of those values (for plurals).

export const LOCALES = [
  // short: what the top bar shows; name: the choices in the list.
  { code: 'en', short: 'EN', name: 'English', google: 'en' },
  { code: 'it', short: 'IT', name: 'Italiano', google: 'it' },
  { code: 'zh-CN', short: '中文', name: '简体中文', google: 'zh_CN' },
];
export const DEFAULT_LOCALE = 'en';
const STORAGE_KEY = 'bookcase.locale';

const en = {
  'menu.open': 'Open menu',
  'menu.label': 'Menu',
  'nav.sections': 'Sections',
  'nav.books': 'Books',
  'nav.add': 'Add a book',
  'nav.reports': 'Reports',
  'report.langYear.title': 'Books by language and year',
  'report.langYear.note': 'By year of publication. Each language on its own; capitals don\'t matter.',
  'report.otherLanguages': 'Other languages',
  'report.noLanguage': 'No language',
  'report.publisher.title': 'Books by publisher',
  'report.publisher.note': "Capitals don't matter.",
  'report.books': 'Books',
  'report.noPublisher': 'No publisher',
  'report.total': 'Total',
  'report.noYear': 'No year',
  'user.signedInAs': 'Signed in as',
  'user.badgeTitle': 'Signed in as {email}',
  'signIn': 'Sign in',
  'signOut': 'Sign out',
  'server': 'Server',
  'language': 'Language',
  'version': 'Version {version}',
  'version.server': ' · server {version}',

  'filter.placeholder': 'Filter by title, author…',
  'filter.label': 'Filter books',
  'filter.more': 'More filters',
  'filter.count': ({ n, total }) => `${n} of ${total} ${total === 1 ? 'book' : 'books'}`,
  'filters.yearFrom': 'Year from',
  'filters.yearTo': 'Year to',
  'filters.sortBy': 'Sort by',
  'filters.order': 'Order',
  'filters.asc': 'Ascending',
  'filters.desc': 'Descending',
  'filters.dateAdded': 'Date added',
  'filters.reset': 'Clear filters',
  'list.empty': 'No books found.',
  'book.volumes': ({ n }) => (n === 1 ? '1 volume' : `${n} volumes`),

  'all.showGrid': 'Show covers',
  'all.showList': 'Show as a list',
  'all.index': 'Alphabetical index',
  'all.count': ({ n }) => (n === 1 ? '1 book in the library' : `${n} books in the library`),
  'all.empty': 'The library is empty.',

  'field.title': 'Title',
  'field.subtitle': 'Subtitle',
  'field.authors': 'Authors',
  'field.author': 'Author',
  'field.isbn': 'ISBN',
  'field.publisher': 'Publisher',
  'field.publicationYear': 'Year published',
  'field.year': 'Year',
  'field.edition': 'Edition',
  'field.language': 'Language',
  'field.genre': 'Genre',
  'field.pageCount': 'Pages',
  'field.volumes': 'Volumes',
  'field.location': 'Location',
  'field.notes': 'Notes',
  'field.createdAt': 'Added on',

  'title.add': 'Add a book',
  'title.edit': 'Edit book',
  'form.new': 'New book',
  'form.titleRequired': 'Title *',
  'form.authorsHint': '(one per line)',
  'form.lookup': 'Look up online',
  'form.languagePlaceholder': 'English',
  'form.locationPlaceholder': 'Living room, shelf 3',
  'form.cancel': 'Cancel',
  'form.save': 'Save',
  'form.titleMissing': 'The title is required.',

  'cover.legend': 'Cover',
  'cover.previewAlt': 'Cover preview',
  'cover.none': 'No photo',
  'cover.choose': 'Choose photo',
  'cover.useFound': 'Use the cover found',
  'cover.remove': 'Remove photo',
  'cover.ready': 'Photo ready ({kb} KB): it will be saved with the book.',
  'cover.foundNote': 'Cover found online: it will be saved with the book.',
  'cover.willRemove': 'The photo will be removed when you save.',
  'cover.unreadable': "This picture can't be read: use a JPEG, PNG or WebP photo.",
  'cover.convertFailed': "The picture couldn't be converted.",

  'lookup.needIsbn': 'Type the ISBN first (it is on the back of the book, above the barcode).',
  'lookup.searching': 'Searching…',
  'lookup.foundOn': 'Found on {sources}.',
  'lookup.filled': 'Filled in: {fields}.',
  'lookup.nothingToFill': 'No empty fields to fill in.',
  'lookup.kept': 'Left as you typed them: {fields}.',
  'lookup.hasCover': "There's a cover too.",
  'lookup.invalidIsbn': 'Not a valid ISBN: check the digits.',
  'scan.button': 'Scan the barcode',
  'scan.title': 'Scan the barcode',
  'scan.hint': 'Point the camera at the barcode on the back of the book.',
  'scan.cancel': 'Cancel',
  'scan.denied': 'The camera is blocked. Allow it for this site in the browser settings, then try again.',
  'scan.noCamera': 'No camera found on this device.',
  'scan.busy': 'The camera is being used by another app.',
  'scan.failed': "The camera couldn't be started. Type the ISBN instead.",
  'sentence.sep': ' ',

  'detail.delete': 'Delete',
  'detail.edit': 'Edit',
  'close': 'Close',
  'confirm.title': 'Delete this book?',
  'confirm.message': '"{title}" will be removed from the library.',
  'confirm.irreversible': "This can't be undone.",
  'confirm.cancel': 'Cancel',
  'confirm.ok': 'Delete',

  'banner.deleted': '"{title}" deleted.',
  'banner.alreadyDeleted': 'This book had already been deleted.',
  'banner.added': '"{title}" added to the library.',
  'banner.updated': '"{title}" updated.',
  'banner.coverFailed': "{done} But the cover wasn't saved: {problem}",
  'banner.signedIn': 'Signed in as {email}.',
  'banner.signedOut': 'Signed out.',
  'session.expired': 'Your sign-in has expired: to edit the library, sign in again from the ☰ menu.',

  'signin.title': 'Sign in',
  'signin.intro': 'Anyone can browse the library. To add, edit or delete books, sign in with an authorised Google account.',
  'signin.checking': 'Checking your account…',
  'signin.notAllowed': "{email} isn't allowed to edit the library.",
  'signin.scriptFailed': "Couldn't load Google sign-in: check your connection.",
  'signin.android': "Sign-in isn't available in the Android app yet: use the browser to add books.",

  'settings.title': 'Server',
  'settings.address': 'Server address',
  'settings.hint': 'Leave empty if this page comes from the same server as the API.',
  'settings.test': 'Test connection',
  'settings.save': 'Save',
  'settings.testing': 'Checking…',
  'settings.ok': '✓ Server reachable.',
  'settings.dbDown': 'The server answers, but its database is not reachable.',

  'error.unreachable': 'Server not reachable. Check its address in the settings (⚙).',
  'error.status': 'Error {status}',
  'error.sign_in_required': 'Sign in with Google to edit the library.',
  'error.invalid_token': 'Your sign-in has expired: sign in again.',
  'error.not_allowed': "This account isn't allowed to edit the library.",
  'error.auth_not_configured': "Google sign-in isn't set up on the server.",
  'error.conflict': 'A book with this ISBN is already in the library.',
  'error.isbn_not_found': 'No book with this ISBN was found on Open Library or Google Books.',
  'error.lookup_unavailable': "Open Library and Google Books aren't answering: try again later.",
  'error.unsupported_image': 'Picture format not supported: use JPEG, PNG or WebP.',
  'error.cover_download_failed': "The cover found online couldn't be downloaded.",
};

const it = {
  'menu.open': 'Apri il menu',
  'menu.label': 'Menu',
  'nav.sections': 'Sezioni',
  'nav.books': 'Libri',
  'nav.add': 'Aggiungi un libro',
  'nav.reports': 'Report',
  'report.langYear.title': 'Libri per lingua e anno',
  'report.langYear.note': 'Per anno di pubblicazione. Ogni lingua a sé; maiuscole e minuscole non contano.',
  'report.otherLanguages': 'Altre lingue',
  'report.noLanguage': 'Lingua non indicata',
  'report.publisher.title': 'Libri per editore',
  'report.publisher.note': 'Maiuscole e minuscole non contano.',
  'report.books': 'Libri',
  'report.noPublisher': 'Editore non indicato',
  'report.total': 'Totale',
  'report.noYear': 'Senza anno',
  'user.signedInAs': 'Accesso come',
  'user.badgeTitle': 'Accesso come {email}',
  'signIn': 'Accedi',
  'signOut': 'Esci',
  'server': 'Server',
  'language': 'Lingua',
  'version': 'Versione {version}',
  'version.server': ' · server {version}',

  'filter.placeholder': 'Filtra per titolo, autore…',
  'filter.label': 'Filtra i libri',
  'filter.more': 'Altri filtri',
  'filter.count': ({ n, total }) => `${n} di ${total} ${total === 1 ? 'libro' : 'libri'}`,
  'filters.yearFrom': "Dall'anno",
  'filters.yearTo': "Fino all'anno",
  'filters.sortBy': 'Ordina per',
  'filters.order': 'Ordine',
  'filters.asc': 'Crescente',
  'filters.desc': 'Decrescente',
  'filters.dateAdded': 'Data inserimento',
  'filters.reset': 'Azzera filtri',
  'list.empty': 'Nessun libro trovato.',
  'book.volumes': ({ n }) => (n === 1 ? '1 volume' : `${n} volumi`),

  'all.showGrid': 'Mostra le copertine',
  'all.showList': 'Mostra come elenco',
  'all.index': 'Indice alfabetico',
  'all.count': ({ n }) => (n === 1 ? '1 libro in libreria' : `${n} libri in libreria`),
  'all.empty': 'La libreria è vuota.',

  'field.title': 'Titolo',
  'field.subtitle': 'Sottotitolo',
  'field.authors': 'Autori',
  'field.author': 'Autore',
  'field.isbn': 'ISBN',
  'field.publisher': 'Editore',
  'field.publicationYear': 'Anno di pubblicazione',
  'field.year': 'Anno',
  'field.edition': 'Edizione',
  'field.language': 'Lingua',
  'field.genre': 'Genere',
  'field.pageCount': 'Pagine',
  'field.volumes': 'Volumi',
  'field.location': 'Posizione',
  'field.notes': 'Note',
  'field.createdAt': 'Inserito il',

  'title.add': 'Aggiungi un libro',
  'title.edit': 'Modifica libro',
  'form.new': 'Nuovo libro',
  'form.titleRequired': 'Titolo *',
  'form.authorsHint': '(uno per riga)',
  'form.lookup': 'Cerca online',
  'form.languagePlaceholder': 'italiano',
  'form.locationPlaceholder': 'Soggiorno, scaffale 3',
  'form.cancel': 'Annulla',
  'form.save': 'Salva',
  'form.titleMissing': 'Il titolo è obbligatorio.',

  'cover.legend': 'Copertina',
  'cover.previewAlt': 'Anteprima copertina',
  'cover.none': 'Nessuna foto',
  'cover.choose': 'Scegli foto',
  'cover.useFound': 'Usa copertina trovata',
  'cover.remove': 'Rimuovi foto',
  'cover.ready': 'Foto pronta ({kb} KB): verrà salvata con il libro.',
  'cover.foundNote': 'Copertina trovata online: verrà salvata con il libro.',
  'cover.willRemove': 'La foto verrà rimossa al salvataggio.',
  'cover.unreadable': 'Questa immagine non si può leggere: usa una foto JPEG, PNG o WebP.',
  'cover.convertFailed': 'Conversione non riuscita.',

  'lookup.needIsbn': "Scrivi prima l'ISBN (lo trovi sul retro del libro, sopra il codice a barre).",
  'lookup.searching': 'Ricerca in corso…',
  'lookup.foundOn': 'Trovato su {sources}.',
  'lookup.filled': 'Compilati: {fields}.',
  'lookup.nothingToFill': 'Nessun campo vuoto da compilare.',
  'lookup.kept': 'Lasciati come li avevi scritti: {fields}.',
  'lookup.hasCover': "C'è anche una copertina.",
  'lookup.invalidIsbn': 'ISBN non valido: controlla le cifre.',
  'scan.button': 'Scansiona il codice a barre',
  'scan.title': 'Scansiona il codice a barre',
  'scan.hint': 'Inquadra il codice a barre sul retro del libro.',
  'scan.cancel': 'Annulla',
  'scan.denied': 'La fotocamera è bloccata. Consentila per questo sito nelle impostazioni del browser e riprova.',
  'scan.noCamera': 'Nessuna fotocamera trovata su questo dispositivo.',
  'scan.busy': "La fotocamera è usata da un'altra app.",
  'scan.failed': "Impossibile avviare la fotocamera. Scrivi l'ISBN a mano.",
  'sentence.sep': ' ',

  'detail.delete': 'Elimina',
  'detail.edit': 'Modifica',
  'close': 'Chiudi',
  'confirm.title': 'Eliminare il libro?',
  'confirm.message': '"{title}" verrà eliminato dalla libreria.',
  'confirm.irreversible': "L'operazione non si può annullare.",
  'confirm.cancel': 'Annulla',
  'confirm.ok': 'Elimina',

  'banner.deleted': '"{title}" eliminato.',
  'banner.alreadyDeleted': 'Il libro era già stato eliminato.',
  'banner.added': '"{title}" aggiunto alla libreria.',
  'banner.updated': '"{title}" aggiornato.',
  'banner.coverFailed': '{done} La copertina però non è stata salvata: {problem}',
  'banner.signedIn': 'Accesso effettuato come {email}.',
  'banner.signedOut': 'Disconnesso.',
  'session.expired': 'La sessione è scaduta: per modificare la libreria accedi di nuovo dal menu ☰.',

  'signin.title': 'Accedi',
  'signin.intro': 'Chiunque può consultare la libreria. Per aggiungere, modificare o eliminare libri accedi con un account Google autorizzato.',
  'signin.checking': "Verifica dell'account…",
  'signin.notAllowed': '{email} non è autorizzato a modificare la libreria.',
  'signin.scriptFailed': "Impossibile caricare l'accesso Google: controlla la connessione.",
  'signin.android': "Dall'app Android l'accesso non è ancora disponibile: per aggiungere libri usa il browser.",

  'settings.title': 'Server',
  'settings.address': 'Indirizzo del server',
  'settings.hint': "Lascia vuoto se la pagina è servita dallo stesso server dell'API.",
  'settings.test': 'Prova connessione',
  'settings.save': 'Salva',
  'settings.testing': 'Verifica in corso…',
  'settings.ok': '✓ Server raggiungibile.',
  'settings.dbDown': 'Il server risponde ma il database non è raggiungibile.',

  'error.unreachable': "Server non raggiungibile. Controlla l'indirizzo nelle impostazioni (⚙).",
  'error.status': 'Errore {status}',
  'error.sign_in_required': 'Accedi con Google per modificare la libreria.',
  'error.invalid_token': 'La sessione è scaduta: accedi di nuovo.',
  'error.not_allowed': 'Questo account non è autorizzato a modificare la libreria.',
  'error.auth_not_configured': "L'accesso con Google non è configurato sul server.",
  'error.conflict': 'Un libro con questo ISBN è già nella libreria.',
  'error.isbn_not_found': 'Nessun libro con questo ISBN trovato su Open Library o Google Books.',
  'error.lookup_unavailable': 'Open Library e Google Books non rispondono: riprova più tardi.',
  'error.unsupported_image': 'Formato immagine non supportato: usa JPEG, PNG o WebP.',
  'error.cover_download_failed': 'Non è stato possibile scaricare la copertina trovata.',
};

const zhCN = {
  'menu.open': '打开菜单',
  'menu.label': '菜单',
  'nav.sections': '栏目',
  'nav.books': '图书',
  'nav.add': '添加图书',
  'nav.reports': '报表',
  'report.langYear.title': '按语言和年份统计',
  'report.langYear.note': '按出版年份统计。每种语言分别计数，不区分大小写。',
  'report.otherLanguages': '其他语言',
  'report.noLanguage': '未填写语言',
  'report.publisher.title': '按出版社统计',
  'report.publisher.note': '不区分大小写。',
  'report.books': '图书',
  'report.noPublisher': '未填写出版社',
  'report.total': '合计',
  'report.noYear': '年份不详',
  'user.signedInAs': '当前登录',
  'user.badgeTitle': '当前登录：{email}',
  'signIn': '登录',
  'signOut': '退出登录',
  'server': '服务器',
  'language': '语言',
  'version': '版本 {version}',
  'version.server': ' · 服务器 {version}',

  'filter.placeholder': '按书名、作者筛选…',
  'filter.label': '筛选图书',
  'filter.more': '更多筛选',
  'filter.count': ({ n, total }) => `${total} 本书中的 ${n} 本`,
  'filters.yearFrom': '起始年份',
  'filters.yearTo': '截止年份',
  'filters.sortBy': '排序方式',
  'filters.order': '顺序',
  'filters.asc': '升序',
  'filters.desc': '降序',
  'filters.dateAdded': '添加日期',
  'filters.reset': '清除筛选',
  'list.empty': '未找到图书。',
  'book.volumes': ({ n }) => `${n} 册`,

  'all.showGrid': '显示封面',
  'all.showList': '以列表显示',
  'all.index': '字母索引',
  'all.count': ({ n }) => `书库中共有 ${n} 本书`,
  'all.empty': '书库是空的。',

  'field.title': '书名',
  'field.subtitle': '副标题',
  'field.authors': '作者',
  'field.author': '作者',
  'field.isbn': 'ISBN',
  'field.publisher': '出版社',
  'field.publicationYear': '出版年份',
  'field.year': '年份',
  'field.edition': '版次',
  'field.language': '语言',
  'field.genre': '类型',
  'field.pageCount': '页数',
  'field.volumes': '册数',
  'field.location': '位置',
  'field.notes': '备注',
  'field.createdAt': '添加于',

  'title.add': '添加图书',
  'title.edit': '编辑图书',
  'form.new': '新书',
  'form.titleRequired': '书名 *',
  'form.authorsHint': '（每行一位）',
  'form.lookup': '在线查找',
  'form.languagePlaceholder': '中文',
  'form.locationPlaceholder': '客厅，第 3 层书架',
  'form.cancel': '取消',
  'form.save': '保存',
  'form.titleMissing': '书名为必填项。',

  'cover.legend': '封面',
  'cover.previewAlt': '封面预览',
  'cover.none': '暂无图片',
  'cover.choose': '选择图片',
  'cover.useFound': '使用找到的封面',
  'cover.remove': '移除图片',
  'cover.ready': '图片已就绪（{kb} KB），将随图书一起保存。',
  'cover.foundNote': '已找到在线封面，将随图书一起保存。',
  'cover.willRemove': '保存时将移除图片。',
  'cover.unreadable': '无法读取此图片，请使用 JPEG、PNG 或 WebP 格式的照片。',
  'cover.convertFailed': '图片转换失败。',

  'lookup.needIsbn': '请先输入 ISBN（通常印在书背面的条形码上方）。',
  'lookup.searching': '正在查找…',
  'lookup.foundOn': '已在 {sources} 上找到。',
  'lookup.filled': '已填写：{fields}。',
  'lookup.nothingToFill': '没有需要填写的空白字段。',
  'lookup.kept': '以下字段保留了你的输入：{fields}。',
  'lookup.hasCover': '还找到了一张封面。',
  'lookup.invalidIsbn': 'ISBN 无效，请检查数字。',
  'scan.button': '扫描条形码',
  'scan.title': '扫描条形码',
  'scan.hint': '将摄像头对准书背面的条形码。',
  'scan.cancel': '取消',
  'scan.denied': '摄像头已被阻止。请在浏览器设置中允许此网站使用摄像头，然后重试。',
  'scan.noCamera': '此设备上未找到摄像头。',
  'scan.busy': '摄像头正被其他应用使用。',
  'scan.failed': '无法启动摄像头。请手动输入 ISBN。',
  'sentence.sep': '',

  'detail.delete': '删除',
  'detail.edit': '编辑',
  'close': '关闭',
  'confirm.title': '删除这本书？',
  'confirm.message': '“{title}”将从书库中删除。',
  'confirm.irreversible': '此操作无法撤销。',
  'confirm.cancel': '取消',
  'confirm.ok': '删除',

  'banner.deleted': '已删除“{title}”。',
  'banner.alreadyDeleted': '这本书已被删除。',
  'banner.added': '已将“{title}”添加到书库。',
  'banner.updated': '已更新“{title}”。',
  'banner.coverFailed': '{done}但封面未能保存：{problem}',
  'banner.signedIn': '已登录：{email}。',
  'banner.signedOut': '已退出登录。',
  'session.expired': '登录已过期：如需修改书库，请从 ☰ 菜单重新登录。',

  'signin.title': '登录',
  'signin.intro': '任何人都可以浏览书库。如需添加、编辑或删除图书，请使用已授权的 Google 账号登录。',
  'signin.checking': '正在验证账号…',
  'signin.notAllowed': '{email} 无权修改书库。',
  'signin.scriptFailed': '无法加载 Google 登录，请检查网络连接。',
  'signin.android': 'Android 应用暂不支持登录，请使用浏览器添加图书。',

  'settings.title': '服务器',
  'settings.address': '服务器地址',
  'settings.hint': '如果本页面与 API 来自同一服务器，请留空。',
  'settings.test': '测试连接',
  'settings.save': '保存',
  'settings.testing': '正在检查…',
  'settings.ok': '✓ 服务器可以访问。',
  'settings.dbDown': '服务器有响应，但无法连接数据库。',

  'error.unreachable': '无法连接服务器。请在设置（⚙）中检查地址。',
  'error.status': '错误 {status}',
  'error.sign_in_required': '请使用 Google 登录后再修改书库。',
  'error.invalid_token': '登录已过期，请重新登录。',
  'error.not_allowed': '此账号无权修改书库。',
  'error.auth_not_configured': '服务器尚未配置 Google 登录。',
  'error.conflict': '书库中已有相同 ISBN 的图书。',
  'error.isbn_not_found': '在 Open Library 和 Google Books 上均未找到此 ISBN 的图书。',
  'error.lookup_unavailable': 'Open Library 和 Google Books 暂无响应，请稍后再试。',
  'error.unsupported_image': '不支持的图片格式，请使用 JPEG、PNG 或 WebP。',
  'error.cover_download_failed': '无法下载找到的封面。',
};

const MESSAGES = { en, it, 'zh-CN': zhCN };

function storedLocale() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved in MESSAGES ? saved : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

let current = storedLocale();

export function getLocale() {
  return current;
}

export function setLocale(code) {
  current = code in MESSAGES ? code : DEFAULT_LOCALE;
  try {
    localStorage.setItem(STORAGE_KEY, current);
  } catch {
    // private mode: the choice lasts for this visit only
  }
  applyTranslations();
}


export function t(key, params = {}) {
  const message = MESSAGES[current][key] ?? en[key] ?? key;
  if (typeof message === 'function') return message(params);
  return message.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
}

/** "A, B and C" in the current language. */
export function listText(items) {
  return new Intl.ListFormat(current, { type: 'conjunction' }).format(items);
}

/** Translates the static page: data-i18n and data-i18n-attr. */
export function applyTranslations(root = document) {
  document.documentElement.lang = current;
  for (const node of root.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of node.dataset.i18nAttr.split(',')) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      node.setAttribute(attr, t(key));
    }
  }
}

// For the tests (every language has the same keys).
export { MESSAGES };
