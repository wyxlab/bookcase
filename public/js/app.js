import { api, apiUrl, getApiBaseUrl, getToken, setApiBaseUrl, setToken, tokenExpiresAt } from './api.js';
import { applyTranslations, getLocale, listText, LOCALES, setLocale, t } from './i18n.js';
import { searchableIsbn } from './isbn.js';
import { canScan, scanIsbn } from './scanner.js';
import { APP_VERSION } from './version.js';

const $ = (id) => document.getElementById(id);

const TEXT_FIELDS = ['title', 'subtitle', 'isbn', 'publisher', 'edition', 'language', 'genre', 'location', 'notes'];
const NUMBER_FIELDS = ['publicationYear', 'pageCount'];
const fieldLabel = (field) => t(`field.${field}`);

// The app's name, in every language; the top bar shows it on the books screen.
const APP_NAME = '闲人书屋';
const state = { allLoaded: false, current: null, editingId: null, serverVersion: null };
const auth = { clientId: null, user: null, gis: null };

// ---------- helpers ----------

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== ''));
  return node;
}

function showBanner(message, kind = 'error') {
  const banner = $('banner');
  banner.textContent = message;
  banner.className = `banner ${kind}`;
  banner.hidden = false;
  clearTimeout(showBanner.timer);
  if (kind !== 'error') showBanner.timer = setTimeout(() => (banner.hidden = true), 3000);
}

function hideBanner() {
  $('banner').hidden = true;
}

/** A server error code in the page's language; the server's (English) message otherwise. */
function errorText(err) {
  const key = `error.${err.code}`;
  const text = t(key);
  if (text !== key) return text;
  return err.message || t('error.status', { status: err.status });
}

/** A failed change because of the sign-in: drop the session so the UI matches. */
function handleAuthError(err) {
  if (err.status === 401) {
    setToken(null);
    applyUser(null);
  }
}

// ---------- sections and side menu ----------

const drawer = $('drawer');

function showView(name) {
  for (const view of ['list', 'form', 'reports']) $(`view-${view}`).hidden = view !== name;
  for (const view of ['list', 'reports']) {
    if (view === name) $(`nav-${view}`).setAttribute('aria-current', 'page');
    else $(`nav-${view}`).removeAttribute('aria-current');
  }
  $('add-book-btn').classList.toggle('active', name === 'form');
  updatePageTitle();
  window.scrollTo({ top: 0 });
  hideBanner();
}

function updatePageTitle() {
  const title = $('page-title');
  if (!$('view-list').hidden) {
    title.textContent = APP_NAME;
    title.lang = 'zh-CN';
  } else if (!$('view-reports').hidden) {
    title.textContent = t('nav.reports');
    title.removeAttribute('lang');
  } else {
    title.textContent = t(state.editingId !== null ? 'title.edit' : 'title.add');
    title.removeAttribute('lang');
  }
  $('form-title').textContent = t(state.editingId !== null ? 'title.edit' : 'form.new');
}

function openDrawer() {
  drawer.showModal();
  $('menu-btn').setAttribute('aria-expanded', 'true');
}

/** Closes the menu with its slide-out animation, then runs `then` (e.g. opening a dialog). */
function closeDrawer(then) {
  if (!drawer.open) return then?.();
  drawer.classList.add('closing');
  const finish = () => {
    drawer.classList.remove('closing');
    drawer.close();
    $('menu-btn').setAttribute('aria-expanded', 'false');
    then?.();
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
  else setTimeout(finish, 180);
}

$('menu-btn').addEventListener('click', openDrawer);
$('user-badge').addEventListener('click', openDrawer);
// A click on the dimmed area outside the panel closes the menu.
drawer.addEventListener('click', (event) => {
  if (event.target === drawer) closeDrawer();
});
drawer.addEventListener('close', () => $('menu-btn').setAttribute('aria-expanded', 'false'));

$('nav-list').addEventListener('click', () => closeDrawer(() => showView('list')));
$('nav-reports').addEventListener('click', () =>
  closeDrawer(() => {
    showView('reports');
    loadReports();
  }),
);
// Top bar "+": a new book (a book being edited stays open until saved or cancelled).
$('add-book-btn').addEventListener('click', () => {
  if (!canEditNow()) return;
  if (state.editingId === null && $('view-form').hidden) resetForm();
  showView('form');
});

// ---------- book list items ----------

function renderBook(book) {
  const meta = [
    book.publicationYear,
    book.volumes > 1 && t('book.volumes', { n: book.volumes }),
    book.publisher,
    book.edition,
    book.location && `📍 ${book.location}`,
  ].filter(Boolean).join(' · ');
  const thumb = book.coverUrl
    ? el('img', { className: 'book-thumb', src: apiUrl(book.coverUrl), alt: '', loading: 'lazy' })
    : el('span', { className: 'book-thumb placeholder', textContent: '📖', ariaHidden: 'true' });
  const button = el(
    'button',
    { type: 'button', className: 'book-item' },
    thumb,
    el(
      'span',
      { className: 'book-text' },
      // Author above, so title and subtitle read together.
      book.authors.length ? el('span', { className: 'book-authors', textContent: book.authors.join(', ') }) : null,
      el('span', { className: 'book-title', textContent: book.title }),
      book.subtitle ? el('span', { className: 'book-subtitle', textContent: book.subtitle }) : null,
      meta ? el('span', { className: 'book-meta muted', textContent: meta }) : null,
    ),
  );
  button.addEventListener('click', () => openDetails(book));
  return el('li', {}, button);
}

// ---------- Reports ----------

/** Languages the chart shows each in its own colour; past that, the least used share one. */
const CHART_SERIES = 8;

/** A book's value of a text field, without regard to case or spaces; '' when none is given. */
const valueKey = (book, field) => book[field]?.trim().toLowerCase() ?? '';
const languageKey = (book) => valueKey(book, 'language');

/**
 * Every value of a text field in the books (language, publisher, title), each
 * on its own: capitals don't matter, and the most used spelling names it. Most
 * books first; the books with no value last, named by the noneKey translation.
 */
function valueSeries(books, field, noneKey) {
  return countSeries(
    books.map((book) => [book[field] ?? '']),
    noneKey,
  );
}

/**
 * Like valueSeries, from each book's list of values (a book's authors): a book
 * counts once for each of its values, and once as "none" when it has none.
 */
function countSeries(valuesPerBook, noneKey) {
  const byKey = new Map();
  const add = (spelling) => {
    const key = spelling.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, { key, total: 0, spellings: new Map() });
    const entry = byKey.get(key);
    entry.total += 1;
    entry.spellings.set(spelling, (entry.spellings.get(spelling) ?? 0) + 1);
  };
  for (const values of valuesPerBook) {
    const spellings = values.map((v) => v.trim()).filter(Boolean);
    const seen = new Set();
    for (const spelling of spellings) {
      if (seen.has(spelling.toLowerCase())) continue; // the same name twice in one book
      seen.add(spelling.toLowerCase());
      add(spelling);
    }
    if (!spellings.length) add('');
  }
  const name = (entry) =>
    [...entry.spellings].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1))[0][0];
  return [...byKey.values()]
    .map((entry) => ({ key: entry.key, total: entry.total, label: entry.key ? name(entry) : t(noneKey) }))
    .sort((a, b) => (a.key === '') - (b.key === '') || b.total - a.total || a.label.localeCompare(b.label, undefined, { numeric: true }));
}

/** Every book, read again each time the section opens, so the figures are current. */
async function loadReports() {
  const section = $('view-reports');
  section.setAttribute('aria-busy', 'true');
  try {
    state.reportBooks = await fetchAllBooks();
    renderReports();
  } catch (err) {
    showBanner(errorText(err));
  } finally {
    section.removeAttribute('aria-busy');
  }
}

function renderReports() {
  const books = state.reportBooks;
  if (!books) return;
  renderLanguageYearReport(books);
  renderCountReport('publisher', books, valueSeries(books, 'publisher', 'report.noPublisher'));
  renderCountReport(
    'author',
    books,
    countSeries(
      books.map((book) => book.authors),
      'report.noAuthor',
    ),
  );
  renderCountReport('title', books, valueSeries(books, 'title', 'report.noTitle'));
}

// One report at a time, chosen with the tabs; the last one chosen is remembered.
const REPORTS = ['lang-year', 'publisher', 'author', 'title'];
const REPORT_KEY = 'bookcase.report';

function showReport(name, { focus = false } = {}) {
  for (const report of REPORTS) {
    const tab = $(`tab-${report}`);
    const selected = report === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $(`panel-${report}`).hidden = !selected;
    if (selected && focus) tab.focus();
  }
  localStorage.setItem(REPORT_KEY, name);
}

for (const report of REPORTS) $(`tab-${report}`).addEventListener('click', () => showReport(report));
// Arrow keys move between the tabs, as in any tab list.
document.querySelector('.report-tabs').addEventListener('keydown', (event) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  const current = REPORTS.findIndex((report) => $(`tab-${report}`).getAttribute('aria-selected') === 'true');
  let next = null;
  if (step) next = (current + step + REPORTS.length) % REPORTS.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = REPORTS.length - 1;
  if (next === null) return;
  event.preventDefault();
  showReport(REPORTS[next], { focus: true });
});
showReport(REPORTS.includes(localStorage.getItem(REPORT_KEY)) ? localStorage.getItem(REPORT_KEY) : REPORTS[0]);

/** The publisher, author and title charts show this many bars until "Show all". */
const CHART_ROWS = 20;
/** The count reports showing all their bars. */
const expandedReports = new Set();

/**
 * Books per value (publisher, author, title): a bar chart, most books first,
 * no value last (grey), and the number of books under it.
 */
function renderCountReport(name, books, series) {
  const container = $(`report-${name}`);
  if (!books.length) {
    container.replaceChildren(el('p', { className: 'empty muted', textContent: t('all.empty') }));
    return;
  }
  // One colour: each bar's name says what it counts; "none" is grey.
  const groups = [
    { label: t('report.books'), color: 's1' },
    { label: '', color: 'none' },
  ];
  const named = series.filter((s) => s.key);
  const none = series.filter((s) => !s.key);
  const long = named.length > CHART_ROWS;
  const expanded = expandedReports.has(name);
  const charted = [...(long && !expanded ? named.slice(0, CHART_ROWS) : named), ...none];
  const chartRows = charted.map((s) => ({ label: s.label, counts: s.key ? [s.total, 0] : [0, s.total], tip: `${s.label}: ${s.total}` }));
  const more = long
    ? el('button', {
        type: 'button',
        className: 'link-btn report-more',
        textContent: expanded ? t('report.showFewer', { n: CHART_ROWS }) : t('report.showAll', { n: named.length }),
        onclick: () => {
          if (expanded) expandedReports.delete(name);
          else expandedReports.add(name);
          renderCountReport(name, books, series);
        },
      })
    : null;
  container.replaceChildren(
    barChart(groups, chartRows, { legend: false }),
    more,
    el('p', { className: 'report-total', textContent: t('report.totalBooks', { n: books.length }) }),
  );
}

/** Books per year of publication and language. Newest year first; no year last. */
function renderLanguageYearReport(books) {
  const container = $('report-lang-year');
  if (!books.length) {
    container.replaceChildren(el('p', { className: 'empty muted', textContent: t('all.empty') }));
    return;
  }
  const series = valueSeries(books, 'language', 'report.noLanguage');
  const byYear = new Map();
  for (const book of books) {
    const year = book.publicationYear ?? null;
    if (!byYear.has(year)) byYear.set(year, new Map());
    const counts = byYear.get(year);
    counts.set(languageKey(book), (counts.get(languageKey(book)) ?? 0) + 1);
  }
  const years = [...byYear.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : b - a));
  const label = (year) => (year === null ? t('report.noYear') : String(year));

  // Chart groups: each language in its own colour, in order; the least used
  // share the last colour when there are too many; "no language" is grey.
  const named = series.filter((s) => s.key);
  const fold = named.length > CHART_SERIES;
  const shown = fold ? named.slice(0, CHART_SERIES - 1) : named;
  const groups = shown.map((s, i) => ({ keys: [s.key], label: s.label, color: `s${i + 1}` }));
  if (fold) groups.push({ keys: named.slice(CHART_SERIES - 1).map((s) => s.key), label: t('report.otherLanguages'), color: 's8' });
  if (series.some((s) => !s.key)) groups.push({ keys: [''], label: t('report.noLanguage'), color: 'none' });
  const chartRows = years.map((year) => {
    const counts = byYear.get(year);
    return { label: label(year), counts: groups.map((g) => g.keys.reduce((n, k) => n + (counts.get(k) ?? 0), 0)) };
  });
  container.replaceChildren(
    barChart(groups, chartRows),
    el('p', { className: 'report-total', textContent: t('report.totalBooks', { n: books.length }) }),
  );
}

/**
 * Horizontal bars, one per row ({ label, counts, tip? }), stacked with a
 * segment per group ({ label, color }) and the row's total at the end. Each
 * bar is a button: hover, tap or focus it for its figures, which are also its
 * name for screen readers. Every report has one.
 */
function barChart(groups, rows, { legend = true } = {}) {
  const max = Math.max(...rows.map((r) => r.counts.reduce((a, b) => a + b, 0)));
  const tip = el('div', { className: 'chart-tip', role: 'status', hidden: true });
  const tipText = (r, total) =>
    [
      ...groups.map((g, i) => (r.counts[i] ? `${g.label} ${r.counts[i]}` : null)).filter(Boolean),
      `${t('report.total')} ${total}`,
    ].join(' · ');
  const bars = rows.map((r) => {
    const total = r.counts.reduce((a, b) => a + b, 0);
    const text = r.tip ?? `${r.label}: ${tipText(r, total)}`;
    const segments = groups.map((g, i) =>
      r.counts[i] ? el('span', { className: `chart-seg ${g.color}`, style: `flex-grow:${r.counts[i]}` }) : null,
    );
    const row = el(
      'button',
      { type: 'button', className: 'chart-row', ariaLabel: text },
      el('span', { className: 'chart-label', textContent: r.label }),
      el(
        'span',
        { className: 'chart-track' },
        el('span', { className: 'chart-bar', style: `width:calc((100% - 2.2rem) * ${total / max})` }, ...segments),
        el('span', { className: 'chart-value', textContent: String(total) }),
      ),
    );
    const show = () => {
      for (const other of bars) other.classList.toggle('dim', other !== row);
      tip.textContent = text;
      tip.hidden = false;
    };
    row.addEventListener('pointerenter', show);
    row.addEventListener('click', show);
    row.addEventListener('focus', show);
    return row;
  });
  const chart = el('div', { className: 'chart-rows' }, ...bars);
  const clear = () => {
    for (const row of bars) row.classList.remove('dim');
    tip.hidden = true;
  };
  chart.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse' && !chart.contains(document.activeElement)) clear(); // on touch the last tapped bar stays
  });
  chart.addEventListener('focusout', (event) => {
    if (!chart.contains(event.relatedTarget)) clear();
  });
  const key = (g) => el('span', { className: 'chart-key' }, el('span', { className: `chart-swatch ${g.color}` }), g.label);
  return el(
    'figure',
    { className: 'chart' },
    // The colours' names; each bar's own name says them too.
    legend ? el('div', { className: 'chart-legend', ariaHidden: 'true' }, ...groups.map(key)) : null,
    chart,
    tip,
  );
}

// ---------- "Tutti i libri": the whole catalogue, by language ----------

async function fetchAllBooks() {
  const books = [];
  for (let offset = 0; ; offset += 100) {
    const page = await api.listBooks({ sort: 'title', order: 'asc', limit: 100, offset });
    books.push(...page.items);
    if (page.items.length === 0 || books.length >= page.total) return books;
  }
}

// ---- list or grid of covers (the choice is remembered on this device) ----

const ALL_VIEW_KEY = 'bookcase.allView';
state.allView = localStorage.getItem(ALL_VIEW_KEY) === 'grid' ? 'grid' : 'list';
state.allBooks = [];

/** A stable, muted colour per title for books without a cover. */
function placeholderHue(title) {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.codePointAt(0)) | 0;
  return Math.abs(hash) % 360;
}

function renderCoverCard(book) {
  const cover = book.coverUrl
    ? el('img', { className: 'grid-cover', src: apiUrl(book.coverUrl), alt: '', loading: 'lazy' })
    : el(
        'span',
        { className: 'grid-cover placeholder', ariaHidden: 'true' },
        el('span', { textContent: book.title }),
      );
  if (!book.coverUrl) cover.style.setProperty('--hue', placeholderHue(book.title));
  const button = el(
    'button',
    { type: 'button', className: 'grid-item', title: book.title },
    cover,
    el('span', { className: 'grid-title', textContent: book.title }),
    book.authors.length ? el('span', { className: 'grid-author muted', textContent: book.authors[0] }) : null,
  );
  button.addEventListener('click', () => openDetails(book));
  return el('li', {}, button);
}

function setAllView(view) {
  state.allView = view;
  localStorage.setItem(ALL_VIEW_KEY, view);
  showViewToggle();
  renderAllBooks();
}

/** The list/covers button shows (and names) the view it switches to. */
function showViewToggle() {
  const toGrid = state.allView === 'list';
  $('view-icon-grid').style.display = toGrid ? '' : 'none';
  $('view-icon-list').style.display = toGrid ? 'none' : '';
  const label = t(toGrid ? 'all.showGrid' : 'all.showList');
  $('view-toggle').title = label;
  $('view-toggle').setAttribute('aria-label', label);
}

$('view-toggle').addEventListener('click', () => setAllView(state.allView === 'list' ? 'grid' : 'list'));

async function loadAllBooks() {
  const container = $('all-books');
  container.setAttribute('aria-busy', 'true');
  try {
    state.allBooks = await fetchAllBooks();
    state.allLoaded = true;
    renderAllBooks();
  } catch (err) {
    showBanner(errorText(err));
  } finally {
    container.removeAttribute('aria-busy');
  }
}

// ---- filter box: narrows the catalogue as you type, on the device ----

/** For comparing text: lower case, accents removed ("Città" matches "citta"). */
function fold(text) {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

const EXTRA_FILTERS = ['author', 'genre', 'language', 'location', 'publisher', 'isbn', 'yearFrom', 'yearTo'];

function readFilters() {
  const data = Object.fromEntries(new FormData($('filters')));
  const year = (value) => (String(value ?? '').trim() === '' ? null : Number(value));
  return {
    // Each word also in ISBN form when it can be one ("88-04-36754-7" finds 9788804367543).
    words: fold(data.q).split(/\s+/).filter(Boolean).map((word) => ({ text: word, isbn: isbnWord(word) })),
    author: fold(data.author),
    genre: fold(data.genre),
    language: fold(data.language),
    location: fold(data.location),
    publisher: fold(data.publisher),
    isbn: searchableIsbn(String(data.isbn ?? '').replace(/[^0-9Xx]/g, '')),
    yearFrom: year(data.yearFrom),
    yearTo: year(data.yearTo),
    sort: data.sort || 'title',
    order: data.order || 'asc',
  };
}

/** A typed word as ISBN digits (hyphens removed, ISBN-10 as ISBN-13), or null if it can't be part of one. */
function isbnWord(word) {
  return /^[\d-]+x?$/i.test(word) && /\d/.test(word) ? searchableIsbn(word) : null;
}

/** Whether any filter is set (the box, or the extra ones). */
function filtering(f) {
  return f.words.length > 0 || EXTRA_FILTERS.some((key) => f[key] !== '' && f[key] !== null);
}

function matches(book, f) {
  const has = (value, needle) => !needle || fold(value).includes(needle);
  if (f.words.length) {
    // Every word typed must appear somewhere: "calvino barone" finds Il barone rampante.
    const text = fold(
      [book.title, book.subtitle, ...book.authors, book.publisher, book.genre, book.location, book.notes, book.isbn]
        .filter(Boolean)
        .join('\n'),
    );
    const found = (word) => text.includes(word.text) || (word.isbn !== null && (book.isbn ?? '').includes(word.isbn));
    if (!f.words.every(found)) return false;
  }
  if (f.author && !book.authors.some((a) => fold(a).includes(f.author))) return false;
  if (!has(book.genre, f.genre) || !has(book.language, f.language)) return false;
  if (!has(book.location, f.location) || !has(book.publisher, f.publisher)) return false;
  if (f.isbn && !(book.isbn ?? '').includes(f.isbn)) return false;
  if (f.yearFrom !== null && !(book.publicationYear >= f.yearFrom)) return false;
  if (f.yearTo !== null && !(book.publicationYear <= f.yearTo)) return false;
  return true;
}

/**
 * Sorted copy; books without the sort value (no author, no year) go last either
 * way. Equal values are ordered by title; books with the same title by
 * subtitle (the one without a subtitle first) and then by date added, oldest
 * first, whatever the direction.
 */
function sortBooks(books, f) {
  const collator = new Intl.Collator(getLocale(), { sensitivity: 'base', numeric: true });
  const sameTitle = (a, b) =>
    Boolean(a.subtitle) - Boolean(b.subtitle) ||
    collator.compare(a.subtitle ?? '', b.subtitle ?? '') ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
    a.id - b.id;
  const byTitle = (a, b) => collator.compare(a.title, b.title) || sameTitle(a, b);
  const key = {
    title: (b) => b.title,
    author: (b) => b.authors[0] ?? null,
    year: (b) => b.publicationYear,
    createdAt: (b) => b.createdAt,
  }[f.sort] ?? ((b) => b.title);
  const direction = f.order === 'desc' ? -1 : 1;
  return [...books].sort((a, b) => {
    const x = key(a);
    const y = key(b);
    if (x === null || y === null) return x === y ? byTitle(a, b) : x === null ? 1 : -1;
    const order = typeof x === 'number' ? x - y : collator.compare(String(x), String(y));
    return order * direction || byTitle(a, b);
  });
}

function renderAllBooks() {
  const container = $('all-books');
  if (!state.allLoaded) return; // not fetched yet
  const f = readFilters();
  $('filters-dot').hidden = !(EXTRA_FILTERS.some((key) => f[key] !== '' && f[key] !== null) || f.sort !== 'title' || f.order !== 'asc');
  const total = state.allBooks.length;
  const books = sortBooks(state.allBooks.filter((book) => matches(book, f)), f);
  // Badge at the end of the box: "120", or "2/120" while filtering.
  $('count-short').textContent = filtering(f) ? `${books.length}/${total}` : String(total);
  $('all-count').textContent = filtering(f) ? t('filter.count', { n: books.length, total }) : t('all.count', { n: total });

  const empty = () => el('p', { className: 'empty muted', textContent: t(total === 0 ? 'all.empty' : 'list.empty') });
  // One tab per language (capitals don't matter), the languages with the most
  // books in the whole catalogue first, so the tabs don't move while filtering;
  // no language last, then All. Each tab shows how many books match.
  const languages = valueSeries(state.allBooks, 'language', 'report.noLanguage');
  const tabs = [...languages.map((s) => ({ key: s.key, label: s.label })), { key: ALL_LANGUAGES, label: t('all.allLanguages') }];
  if (!tabs.some((tab) => tab.key === state.languageTab)) state.languageTab = tabs[0].key;
  const shown = state.languageTab === ALL_LANGUAGES ? books : books.filter((book) => languageKey(book) === state.languageTab);
  const counts = new Map();
  for (const book of books) counts.set(languageKey(book), (counts.get(languageKey(book)) ?? 0) + 1);
  counts.set(ALL_LANGUAGES, books.length);
  renderLanguageTabs(tabs, counts);
  showSelectedLanguageTab();

  if (shown.length === 0 && books.length > 0) {
    // Nothing in this language, but matches in others: say so, with a way to see them.
    const language = tabs.find((tab) => tab.key === state.languageTab).label;
    return container.replaceChildren(
      el(
        'p',
        { className: 'empty muted' },
        t('all.noneInLanguage', { language }),
        ' ',
        el('button', { type: 'button', className: 'link-btn', textContent: t('all.seeAll', { n: books.length }), onclick: () => chooseLanguage(ALL_LANGUAGES) }),
      ),
    );
  }
  if (shown.length === 0) return container.replaceChildren(empty());
  container.replaceChildren(
    state.allView === 'grid'
      ? el('ul', { className: 'cover-grid' }, ...shown.map(renderCoverCard))
      : el('ul', { className: 'book-list' }, ...shown.map(renderBook)),
  );
}

// The book list's language tabs; the choice is remembered on this device.
const ALL_LANGUAGES = '*all*';
const LANGUAGE_TAB_KEY = 'bookcase.languageTab';
state.languageTab = localStorage.getItem(LANGUAGE_TAB_KEY);

function renderLanguageTabs(tabs, counts) {
  const box = $('language-tabs');
  box.hidden = tabs.length < 2;
  box.replaceChildren(
    ...tabs.map((tab, i) => {
      const selected = tab.key === state.languageTab;
      const n = counts.get(tab.key) ?? 0;
      const button = el(
        'button',
        {
          type: 'button',
          role: 'tab',
          id: `language-tab-${i}`,
          className: n ? '' : 'none',
          ariaSelected: String(selected),
          tabIndex: selected ? 0 : -1,
          onclick: () => chooseLanguage(tab.key),
        },
        tab.label,
        el('span', { className: 'tab-count', textContent: String(n) }),
      );
      if (selected) $('all-books').setAttribute('aria-labelledby', button.id);
      return button;
    }),
  );
}

// Scroll the language row sideways, only as far as needed, to show the chosen tab.
function showSelectedLanguageTab() {
  const box = $('language-tabs');
  const tab = box.querySelector('[aria-selected="true"]');
  if (!tab || box.hidden) return;
  const left = tab.offsetLeft - box.offsetLeft;
  const right = left + tab.offsetWidth;
  if (left < box.scrollLeft) box.scrollLeft = left - 8;
  else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth + 8;
}

function chooseLanguage(key) {
  state.languageTab = key;
  localStorage.setItem(LANGUAGE_TAB_KEY, key);
  renderAllBooks();
}

// Arrow keys, Home and End move between the language tabs.
$('language-tabs').addEventListener('keydown', (event) => {
  const buttons = [...$('language-tabs').querySelectorAll('[role="tab"]')];
  const current = buttons.findIndex((b) => b.getAttribute('aria-selected') === 'true');
  const last = buttons.length - 1;
  const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: last }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  buttons[(next + buttons.length) % buttons.length].click();
  $('language-tabs').querySelector('[aria-selected="true"]')?.focus();
});

setAllView(state.allView);

// Every key typed, filter changed or sort picked redraws the list (no server round trip).
$('filters').addEventListener('input', renderAllBooks);
$('filters').addEventListener('submit', (event) => {
  event.preventDefault();
  document.activeElement?.blur(); // Enter / Search on a phone: put the keyboard away
});
$('filters').addEventListener('reset', () => setTimeout(renderAllBooks)); // after the fields are cleared
// The filters card floats under the row; a tap anywhere outside it, or Esc, closes it.
function showFiltersCard(open) {
  $('filters-more').hidden = !open;
  $('filters-toggle').setAttribute('aria-expanded', String(open));
}
$('filters-toggle').addEventListener('click', () => showFiltersCard($('filters-more').hidden));
let swallowBookClick = false;
document.addEventListener('pointerdown', (event) => {
  if ($('filters-more').hidden) return;
  if ($('filters-more').contains(event.target) || $('filters-toggle').contains(event.target)) return;
  showFiltersCard(false);
  // The tap that closes the card shouldn't also open the book under the finger.
  if (event.target.closest?.('.book-item, .grid-item')) {
    swallowBookClick = true;
    setTimeout(() => { swallowBookClick = false; }, 600);
  }
});
document.addEventListener(
  'click',
  (event) => {
    if (!swallowBookClick) return;
    swallowBookClick = false;
    event.stopPropagation();
    event.preventDefault();
  },
  true,
);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || $('filters-more').hidden) return;
  showFiltersCard(false);
  $('filters-toggle').focus();
});

/** After a change, reload the catalogue. */
function refreshLists() {
  loadAllBooks();
}

// ---------- details ----------

function openDetails(book) {
  canEditNow(); // an expired sign-in hides Modifica and Elimina before the dialog opens
  state.current = book;
  $('detail-title').textContent = book.title;
  const cover = $('detail-cover');
  cover.hidden = !book.coverUrl;
  if (book.coverUrl) cover.src = apiUrl(book.coverUrl);
  else cover.removeAttribute('src');
  $('detail-subtitle').textContent = book.subtitle ?? '';
  const rows = [
    ['authors', book.authors.join(', ')],
    ['isbn', book.isbn],
    ['publisher', book.publisher],
    ['year', book.publicationYear],
    ['edition', book.edition],
    ['language', book.language],
    ['genre', book.genre],
    ['pageCount', book.pageCount],
    ['volumes', book.volumes],
    ['location', book.location],
    ['notes', book.notes],
    ['createdAt', new Date(book.createdAt).toLocaleDateString(getLocale())],
  ].filter(([, value]) => value !== null && value !== undefined && value !== '');
  $('detail-fields').replaceChildren(
    ...rows.flatMap(([field, value]) => [el('dt', { textContent: fieldLabel(field) }), el('dd', { textContent: String(value) })]),
  );
  $('book-dialog').showModal();
}

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}

$('edit-book').addEventListener('click', () => {
  if (!canEditNow()) return $('book-dialog').close();
  $('book-dialog').close();
  fillForm(state.current);
  showView('form');
});

// ---------- delete (editors only) ----------

/** In-app confirmation (also works inside the Android app's WebView). */
function confirmDelete(title) {
  const dialog = $('confirm-dialog');
  $('confirm-message').textContent = t('confirm.message', { title });
  return new Promise((resolve) => {
    const finish = (answer) => {
      dialog.close();
      resolve(answer);
    };
    $('confirm-ok').onclick = () => finish(true);
    $('confirm-cancel').onclick = () => finish(false);
    dialog.oncancel = () => resolve(false); // Esc
    dialog.showModal();
  });
}

$('delete-book').addEventListener('click', async () => {
  if (!canEditNow()) return $('book-dialog').close();
  const book = state.current;
  if (!(await confirmDelete(book.title))) return;
  try {
    await api.deleteBook(book.id);
    $('book-dialog').close();
    showBanner(t('banner.deleted', { title: book.title }), 'success');
    refreshLists();
  } catch (err) {
    $('book-dialog').close();
    handleAuthError(err);
    showBanner(err.status === 404 ? t('banner.alreadyDeleted') : errorText(err));
    if (err.status === 404) refreshLists();
  }
});

// ---------- insert / edit form (editors only) ----------

const form = $('book-form');

/**
 * The cover change waiting for "Salva":
 * null (keep as is), { kind: 'file', blob }, { kind: 'url', url } or { kind: 'remove' }.
 */
const cover = { pending: null, currentUrl: null, foundUrl: null, objectUrl: null };

function showCoverPreview(src, note = '') {
  const img = $('cover-preview-img');
  img.hidden = !src;
  if (src) img.src = src;
  else img.removeAttribute('src');
  $('cover-preview-empty').hidden = Boolean(src);
  $('cover-remove').hidden = !src;
  $('cover-use-found').hidden = !cover.foundUrl || cover.pending?.kind === 'url';
  $('cover-note').textContent = note;
}

function resetCover(currentUrl = null) {
  if (cover.objectUrl) URL.revokeObjectURL(cover.objectUrl);
  Object.assign(cover, { pending: null, currentUrl, foundUrl: null, objectUrl: null });
  $('cover-file').value = '';
  showCoverPreview(currentUrl ? apiUrl(currentUrl) : null);
}

/** Shrinks a photo (phone pictures are often 5+ MB) to at most 1200 px, as JPEG. */
async function shrinkImage(file, maxSide = 1200) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(t('cover.unreadable'));
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(bitmap.width * scale),
    height: Math.round(bitmap.height * scale),
  });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('cover.convertFailed')))), 'image/jpeg', 0.85),
  );
}

$('cover-file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const blob = await shrinkImage(file);
    if (cover.objectUrl) URL.revokeObjectURL(cover.objectUrl);
    cover.objectUrl = URL.createObjectURL(blob);
    cover.pending = { kind: 'file', blob };
    showCoverPreview(cover.objectUrl, t('cover.ready', { kb: Math.round(blob.size / 1024) }));
  } catch (err) {
    showCoverPreview(cover.currentUrl ? apiUrl(cover.currentUrl) : null, err.message);
  }
});

$('cover-use-found').addEventListener('click', () => {
  cover.pending = { kind: 'url', url: cover.foundUrl };
  showCoverPreview(cover.foundUrl, t('cover.foundNote'));
});

$('cover-remove').addEventListener('click', () => {
  cover.pending = cover.currentUrl ? { kind: 'remove' } : null;
  $('cover-file').value = '';
  showCoverPreview(null, cover.currentUrl ? t('cover.willRemove') : '');
});

/** Applies the pending cover change to a saved book. */
async function saveCover(bookId) {
  const change = cover.pending;
  if (!change) return;
  if (change.kind === 'file') await api.uploadCover(bookId, change.blob);
  if (change.kind === 'url') await api.coverFromUrl(bookId, change.url);
  if (change.kind === 'remove') await api.deleteCover(bookId).catch((err) => { if (err.status !== 404) throw err; });
}

// ISBN lookup: fills the fields that are still empty.
$('lookup-isbn').addEventListener('click', async () => {
  if (!canEditNow()) return;
  const status = $('lookup-status');
  const isbn = form.elements.isbn.value.trim();
  status.hidden = false;
  if (!isbn) {
    status.textContent = t('lookup.needIsbn');
    return;
  }
  $('lookup-isbn').disabled = true;
  status.textContent = t('lookup.searching');
  try {
    const found = await api.lookupIsbn(isbn, getLocale());
    const filled = [];
    const skipped = [];
    const setField = (field, value) => {
      if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return;
      const input = form.elements[field];
      if (input.value.trim() !== '') {
        skipped.push(fieldLabel(field));
        return;
      }
      if (Array.isArray(value)) input.value = value.join('\n');
      else input.value = CHOICE_FIELDS.includes(field) ? canonicalChoice(field, String(value)) : value;
      filled.push(fieldLabel(field));
    };
    for (const field of ['title', 'subtitle', 'authors', 'publisher', 'publicationYear', 'pageCount', 'language']) {
      setField(field, found[field]);
    }
    const message = [t('lookup.foundOn', { sources: listText(found.sources) })];
    message.push(filled.length ? t('lookup.filled', { fields: listText(filled) }) : t('lookup.nothingToFill'));
    if (skipped.length) message.push(t('lookup.kept', { fields: listText(skipped) }));
    if (found.coverUrl) {
      cover.foundUrl = found.coverUrl;
      // Use the found cover right away if the book has no picture yet.
      if (!cover.pending && !cover.currentUrl) {
        cover.pending = { kind: 'url', url: found.coverUrl };
        showCoverPreview(found.coverUrl, t('cover.foundNote'));
      } else {
        showCoverPreview($('cover-preview-img').getAttribute('src'), $('cover-note').textContent);
      }
      message.push(t('lookup.hasCover'));
    }
    status.textContent = message.join(t('sentence.sep'));
  } catch (err) {
    handleAuthError(err);
    status.textContent = err.details?.length ? t('lookup.invalidIsbn') : errorText(err);
  } finally {
    $('lookup-isbn').disabled = false;
  }
});

// ISBN from the barcode on the back cover: fills the field, then looks it up.
const scan = { abort: null };
$('scan-isbn').hidden = !canScan();
$('scan-isbn').addEventListener('click', async () => {
  if (!canEditNow()) return;
  const dialog = $('scan-dialog');
  const status = $('scan-status');
  const abort = new AbortController();
  scan.abort = abort;
  status.textContent = t('scan.hint');
  status.classList.remove('scan-error');
  dialog.showModal();
  try {
    const isbn = await scanIsbn($('scan-video'), { signal: abort.signal });
    dialog.close();
    form.elements.isbn.value = isbn;
    $('lookup-isbn').click();
  } catch (err) {
    if (abort.signal.aborted) return; // closed by the user
    status.textContent = scanErrorText(err);
    status.classList.add('scan-error');
  }
});
// Closing the dialog (Cancel, Esc) turns the camera off.
$('scan-dialog').addEventListener('close', () => scan.abort?.abort());

function scanErrorText(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return t('scan.denied');
    case 'NotFoundError':
    case 'OverconstrainedError':
      return t('scan.noCamera');
    case 'NotReadableError':
      return t('scan.busy');
    default:
      return t('scan.failed');
  }
}

// ---- publisher, edition, language: pick a value in use or type a new one ----

const CHOICE_FIELDS = ['publisher', 'edition', 'language'];
const choices = { publisher: [], edition: [], language: [] };
const choiceKey = (value) => value.trim().toLowerCase();

/**
 * Fills the lists under the three fields with the values already in the
 * catalogue; while editing, without the book itself, so its capitals can be fixed.
 */
async function loadChoices(exceptBookId) {
  const request = (loadChoices.last = Symbol('choices'));
  let found;
  try {
    found = await api.choices(exceptBookId);
  } catch {
    return; // the fields still work as plain text
  }
  if (request !== loadChoices.last) return; // a newer request (another book) is on its way
  Object.assign(choices, found);
  // A field already being typed in gets the new suggestions at once.
  for (const field of CHOICE_FIELDS) if (document.activeElement === form.elements[field]) suggest[field]();
}

/** "mondadori" -> the "Mondadori" already in use: the same value, whatever the capitals. */
function canonicalChoice(field, value) {
  const key = choiceKey(value);
  if (!key) return value.trim();
  return choices[field].find((existing) => choiceKey(existing) === key) ?? value.trim();
}

/** The values containing the typed text (case ignored), those starting with it first. */
function matchingChoices(field, text) {
  const key = choiceKey(text);
  const found = choices[field].filter((value) => choiceKey(value).includes(key));
  return [...found.filter((v) => choiceKey(v).startsWith(key)), ...found.filter((v) => !choiceKey(v).startsWith(key))];
}

/** A value with the typed part in bold. */
function highlighted(value, text) {
  const key = choiceKey(text);
  const at = key ? value.toLowerCase().indexOf(key) : -1;
  if (at < 0) return [value];
  return [value.slice(0, at), el('strong', { textContent: value.slice(at, at + key.length) }), value.slice(at + key.length)];
}

/**
 * Suggestion list under a field: opens on focus and while typing, shows the
 * matching values in use; a tap (or arrows + Enter) picks one. Anything else
 * typed is kept as a new value.
 */
const suggest = {};
function setupSuggestions(field) {
  const input = form.elements[field];
  const list = $(`choices-${field}`);
  let items = [];
  let active = -1;

  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };
  const highlight = () => {
    list.querySelectorAll('[role=option]').forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    const current = list.children[active];
    if (current) {
      input.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  };
  const open = () => {
    items = matchingChoices(field, input.value);
    // Nothing to offer, or only exactly what is already written: no list.
    if (!items.length || (items.length === 1 && items[0] === input.value.trim())) return close();
    active = -1;
    list.replaceChildren(
      ...items.map((value, i) =>
        el('li', { id: `choices-${field}-${i}`, role: 'option', className: 'combo-option' }, ...highlighted(value, input.value)),
      ),
    );
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    highlight();
  };
  const pick = (value) => {
    input.value = value;
    close();
  };
  suggest[field] = open;

  input.addEventListener('focus', open);
  input.addEventListener('input', open);
  input.addEventListener('blur', () => {
    close();
    input.value = canonicalChoice(field, input.value);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (list.hidden) open();
      if (list.hidden) return;
      event.preventDefault();
      active = event.key === 'ArrowDown' ? Math.min(active + 1, items.length - 1) : Math.max(active - 1, -1);
      highlight();
    } else if (event.key === 'Enter' && !list.hidden && active >= 0) {
      event.preventDefault(); // pick, don't save the form
      pick(items[active]);
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      close();
    }
  });
  // Keep the focus in the field while tapping a suggestion.
  list.addEventListener('pointerdown', (event) => event.preventDefault());
  list.addEventListener('click', (event) => {
    event.preventDefault(); // the field's label must not react
    const option = event.target.closest('[role=option]');
    if (option) pick(items[[...list.children].indexOf(option)]);
  });
}
for (const field of CHOICE_FIELDS) setupSuggestions(field);

function resetForm() {
  form.reset();
  state.editingId = null;
  updatePageTitle();
  $('cancel-edit').hidden = true;
  $('lookup-status').hidden = true;
  showFormErrors([]);
  resetCover();
  loadChoices();
}

function fillForm(book) {
  resetForm();
  state.editingId = book.id;
  updatePageTitle();
  $('cancel-edit').hidden = false;
  for (const field of [...TEXT_FIELDS, ...NUMBER_FIELDS]) form.elements[field].value = book[field] ?? '';
  form.elements.authors.value = book.authors.join('\n');
  form.elements.volumes.value = book.volumes ?? 1;
  resetCover(book.coverUrl);
  loadChoices(book.id);
}

/** Reads the form. Empty fields are left out on insert and cleared (null) on edit. */
function readForm(forUpdate) {
  const book = {};
  const empty = forUpdate ? null : undefined;
  for (const field of TEXT_FIELDS) {
    let value = form.elements[field].value.trim();
    if (CHOICE_FIELDS.includes(field)) value = canonicalChoice(field, value);
    book[field] = value === '' ? empty : value;
  }
  for (const field of NUMBER_FIELDS) {
    const value = form.elements[field].value.trim();
    book[field] = value === '' ? empty : Number(value);
  }
  // Volumes is never empty: left blank, it means one.
  const volumes = form.elements.volumes.value.trim();
  book.volumes = volumes === '' ? 1 : Number(volumes);
  book.authors = form.elements.authors.value.split('\n').map((a) => a.trim()).filter(Boolean);
  return Object.fromEntries(Object.entries(book).filter(([, v]) => v !== undefined));
}

/** A field path from a server validation error, e.g. "publicationYear", as a label. */
function detailLabel(path) {
  const field = path.split('.')[0];
  const label = fieldLabel(field);
  return label === `field.${field}` ? path : label;
}

function showFormErrors(messages) {
  const list = $('form-errors');
  list.replaceChildren(...messages.map((m) => el('li', { textContent: m })));
  list.hidden = messages.length === 0;
}

form.addEventListener('submit', async (event) => {
  if (!canEditNow()) return event.preventDefault();
  event.preventDefault();
  if (form.elements.title.value.trim() === '') {
    showFormErrors([t('form.titleMissing')]);
    form.elements.title.focus();
    return;
  }
  const editing = state.editingId !== null;
  $('save-book').disabled = true;
  let saved;
  try {
    saved = editing
      ? await api.updateBook(state.editingId, readForm(true))
      : await api.createBook(readForm(false));
  } catch (err) {
    handleAuthError(err);
    const messages = err.details?.length
      ? err.details.map((d) => `${detailLabel(d.path)}: ${d.message}`)
      : [errorText(err)];
    showFormErrors(messages);
    $('save-book').disabled = false;
    return;
  }

  // The book is saved; now the picture, if it changed.
  let coverProblem = null;
  try {
    await saveCover(saved.id);
  } catch (err) {
    handleAuthError(err);
    coverProblem = errorText(err);
  }
  $('save-book').disabled = false;
  resetForm();
  showView('list');
  const done = t(editing ? 'banner.updated' : 'banner.added', { title: saved.title });
  if (coverProblem) showBanner(t('banner.coverFailed', { done, problem: coverProblem }));
  else showBanner(done, 'success');
  refreshLists();
});

$('cancel-edit').addEventListener('click', () => {
  resetForm();
  showView('list');
});

// ---------- Google sign-in ----------

/**
 * Shows or hides everything that changes the bookcase. Only an allowed account
 * with a sign-in that has not expired counts; the server checks this again on
 * every change.
 */
function applyUser(user) {
  auth.user = user?.canEdit ? user : null;
  const canEdit = Boolean(auth.user);
  $('add-book-btn').hidden = !canEdit;
  for (const node of document.querySelectorAll('.editor-only')) node.hidden = !canEdit;
  $('drawer-user').hidden = !canEdit;
  $('user-email').textContent = auth.user?.email ?? '';
  $('user-badge').hidden = !canEdit;
  $('user-badge').textContent = auth.user?.email?.charAt(0).toUpperCase() ?? '';
  $('user-badge').title = auth.user ? t('user.badgeTitle', { email: auth.user.email }) : '';
  $('sign-in').hidden = canEdit;
  $('sign-out').hidden = !canEdit;
  // Server address: editors only in the browser. The Android app always needs it
  // (it has no server of its own, and sign-in doesn't work there yet).
  $('open-settings').hidden = !canEdit && !isNativeApp();
  if (!canEdit && !$('view-form').hidden) {
    resetForm();
    showView('list');
  }
  scheduleExpiry();
}

/** True only while an allowed account is signed in; otherwise hides the editor controls. */
function canEditNow() {
  if (auth.user && getToken()) return true;
  if (auth.user) expireSession();
  return false;
}

function expireSession() {
  setToken(null);
  applyUser(null);
  showBanner(t('session.expired'));
}

// Hide the editor controls the moment the session expires (at midnight).
function scheduleExpiry() {
  clearTimeout(auth.expiryTimer);
  if (!auth.user) return;
  const left = tokenExpiresAt() - Date.now();
  if (left <= 0) return expireSession();
  auth.expiryTimer = setTimeout(() => canEditNow(), Math.min(left, 2 ** 31 - 1));
}
// Timers pause while the phone sleeps or the tab is hidden: check again on return.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') canEditNow();
});

function isNativeApp() {
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

function loadGoogleScript() {
  auth.gis ??= new Promise((resolve, reject) => {
    const script = el('script', { src: 'https://accounts.google.com/gsi/client', async: true });
    script.onload = () => resolve(window.google.accounts.id);
    script.onerror = () => {
      auth.gis = null;
      reject(new Error(t('signin.scriptFailed')));
    };
    document.head.append(script);
  });
  return auth.gis;
}

/** The next midnight on this device: the session lasts until then, so one sign-in a day is enough. */
function nextMidnight() {
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  return midnight.toISOString();
}

async function onGoogleCredential(response) {
  const status = $('signin-status');
  status.textContent = t('signin.checking');
  try {
    // The Google token lasts an hour; trade it for a session until midnight.
    const { token, user } = await api.startSession(response.credential, nextMidnight());
    setToken(token);
    applyUser(user);
    $('signin-dialog').close();
    showBanner(t('banner.signedIn', { email: user.email }), 'success');
  } catch (err) {
    setToken(null);
    applyUser(null);
    status.textContent = errorText(err);
  }
}

$('sign-in').addEventListener('click', () => closeDrawer(openSignIn));

async function openSignIn() {
  const status = $('signin-status');
  const buttonBox = $('google-button');
  status.textContent = '';
  buttonBox.replaceChildren();
  $('signin-dialog').showModal();

  if (!auth.clientId) {
    status.textContent = t('error.auth_not_configured');
    return;
  }
  if (isNativeApp()) {
    // Google does not allow its sign-in page inside an app's WebView.
    status.textContent = t('signin.android');
    return;
  }
  try {
    const gis = await loadGoogleScript();
    gis.initialize({ client_id: auth.clientId, callback: onGoogleCredential, auto_select: false });
    gis.renderButton(buttonBox, { theme: 'outline', size: 'large', text: 'signin_with', locale: LOCALES.find((l) => l.code === getLocale()).google });
  } catch (err) {
    status.textContent = err.message;
  }
}

$('sign-out').addEventListener('click', () => {
  closeDrawer();
  setToken(null);
  window.google?.accounts?.id?.disableAutoSelect();
  applyUser(null);
  showBanner(t('banner.signedOut'), 'success');
});

function showVersion(serverVersion) {
  // The page's own version; the server's too when it differs (e.g. an older
  // Android app talking to an updated server).
  let text = t('version', { version: APP_VERSION });
  if (serverVersion && serverVersion !== APP_VERSION) text += t('version.server', { version: serverVersion });
  $('app-version').textContent = text;
}

async function initAuth() {
  showVersion(null);
  try {
    const config = await api.config();
    auth.clientId = config.googleClientId;
    state.serverVersion = config.version;
    showVersion(config.version);
  } catch {
    auth.clientId = null;
  }
  if (!getToken()) return applyUser(null);
  try {
    const user = await api.me();
    applyUser(user.canEdit ? user : null);
    if (!user.canEdit) setToken(null);
  } catch {
    setToken(null);
    applyUser(null);
  }
}

// ---------- server settings ----------

$('open-settings').addEventListener('click', () => closeDrawer(openSettings));

function openSettings() {
  $('settings-form').elements.apiBaseUrl.value = getApiBaseUrl();
  $('settings-status').textContent = '';
  $('settings-dialog').showModal();
}

$('test-server').addEventListener('click', async () => {
  const status = $('settings-status');
  const url = $('settings-form').elements.apiBaseUrl.value.trim().replace(/\/+$/, '');
  status.textContent = t('settings.testing');
  try {
    await api.health(url);
    status.textContent = t('settings.ok');
  } catch (err) {
    status.textContent = `✗ ${err.status === 503 ? t('settings.dbDown') : errorText(err)}`;
  }
});

$('settings-form').addEventListener('submit', () => {
  setApiBaseUrl($('settings-form').elements.apiBaseUrl.value);
  hideBanner();
  initAuth();
  refreshLists();
});

// ---------- language ----------

const langSelect = $('lang-select');
langSelect.replaceChildren(...LOCALES.map(({ code, name }) => el('option', { value: code, textContent: name, lang: code })));
langSelect.value = getLocale();
const showLanguage = () => {
  $('lang-current').textContent = LOCALES.find((l) => l.code === getLocale())?.short ?? getLocale();
};
showLanguage();
langSelect.addEventListener('change', () => {
  setLocale(langSelect.value); // translates the static page
  showLanguage();
  // ...and redraw what the script wrote.
  updatePageTitle();
  showVersion(state.serverVersion);
  applyUser(auth.user);
  showViewToggle();
  renderAllBooks();
  renderReports();
  $('lookup-status').hidden = true;
});

applyTranslations();
updatePageTitle();
applyUser(null);
initAuth();
loadAllBooks();
