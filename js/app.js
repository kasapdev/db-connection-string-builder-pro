/* =====================================================================
   DB Connection String Builder Pro — app.js
   Build & parse MySQL / PostgreSQL / MongoDB / Redis connection strings.
   100% client-side. Classic script (no modules). Depends on window.WUS.
   ===================================================================== */
(function () {
  'use strict';

  var WUS = window.WUS;
  var STORE_KEY = 'dbconn.state';

  var DRIVERS = {
    mysql:      { label: 'MySQL',      scheme: 'mysql',      defaultPort: 3306,  dbLabel: 'Database name',        dbPlaceholder: 'my_app' },
    postgresql: { label: 'PostgreSQL', scheme: 'postgresql', defaultPort: 5432,  dbLabel: 'Database name',        dbPlaceholder: 'my_app' },
    mongodb:    { label: 'MongoDB',    scheme: 'mongodb',    defaultPort: 27017, dbLabel: 'Database name',        dbPlaceholder: 'my_app' },
    redis:      { label: 'Redis',      scheme: 'redis',      defaultPort: 6379,  dbLabel: 'DB index (0–15)', dbPlaceholder: '0' }
  };

  /* ----------------------------- DOM refs ---------------------------- */
  var driverTabs   = document.getElementById('driverTabs');
  var fieldHost    = document.getElementById('fieldHost');
  var fieldPort    = document.getElementById('fieldPort');
  var fieldDatabase= document.getElementById('fieldDatabase');
  var fieldDatabaseLabel = document.getElementById('fieldDatabaseLabel');
  var fieldUsername= document.getElementById('fieldUsername');
  var fieldPassword= document.getElementById('fieldPassword');
  var fieldParams  = document.getElementById('fieldParams');

  var optMysqlWrap = document.getElementById('optMysqlWrap');
  var optMysqlJdbc = document.getElementById('optMysqlJdbc');
  var optPgWrap    = document.getElementById('optPgWrap');
  var optPgAlias   = document.getElementById('optPgAlias');
  var optMongoWrap = document.getElementById('optMongoWrap');
  var optMongoSrv  = document.getElementById('optMongoSrv');
  var optRedisWrap = document.getElementById('optRedisWrap');
  var optRedisTls  = document.getElementById('optRedisTls');

  var outputCode   = document.getElementById('outputCode');
  var btnRevealOutput = document.getElementById('btnRevealOutput');
  var btnCopyOutput   = document.getElementById('btnCopyOutput');
  var btnTogglePasswordField = document.getElementById('btnTogglePasswordField');

  var secondaryOutputWrap  = document.getElementById('secondaryOutputWrap');
  var secondaryOutputLabel = document.getElementById('secondaryOutputLabel');
  var secondaryOutput      = document.getElementById('secondaryOutput');
  var btnCopySecondary     = document.getElementById('btnCopySecondary');

  var reverseInput = document.getElementById('reverseInput');
  var btnParse     = document.getElementById('btnParse');
  var parseError   = document.getElementById('parseError');

  var currentDriver = 'mysql';
  var revealed = false;
  var lastFull = '';
  var lastSecondaryFull = '';

  /* =================================================================
     ENCODING HELPERS
     ================================================================= */
  function encPart(s) { return s === '' ? '' : encodeURIComponent(s); }

  function maskFor(pass) {
    // Dots of similar visual length to the real password (min 4).
    var len = Math.max(4, String(pass || '').length);
    return new Array(len + 1).join('•');
  }

  function buildAuthority(user, pass, masked) {
    if (!user && !pass) return '';
    var authUser = encPart(user);
    var authPass = pass ? (masked ? maskFor(pass) : encPart(pass)) : '';
    var out = authUser;
    if (pass) out += ':' + authPass;
    return out + '@';
  }

  function buildParamsString(text) {
    var lines = String(text || '').split('\n');
    var parts = [];
    lines.forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var idx = line.indexOf('=');
      var key = idx === -1 ? line : line.slice(0, idx);
      var val = idx === -1 ? '' : line.slice(idx + 1);
      key = key.trim();
      val = val.trim();
      if (!key) return;
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(val));
    });
    return parts.length ? '?' + parts.join('&') : '';
  }

  /* =================================================================
     SCHEME / STRING BUILDING
     ================================================================= */
  function computeScheme(driver) {
    if (driver === 'mongodb' && optMongoSrv.checked) return 'mongodb+srv';
    if (driver === 'redis' && optRedisTls.checked) return 'rediss';
    if (driver === 'postgresql' && optPgAlias.checked) return 'postgres';
    return DRIVERS[driver].scheme;
  }

  function buildMainString(masked) {
    var driver = currentDriver;
    var scheme = computeScheme(driver);
    var host = fieldHost.value.trim() || 'localhost';
    var port = fieldPort.value.trim();
    var showPort = !(driver === 'mongodb' && optMongoSrv.checked);
    var db = fieldDatabase.value.trim();
    var user = fieldUsername.value;
    var pass = fieldPassword.value;

    var auth = buildAuthority(user, pass, masked);
    var portPart = (showPort && port) ? ':' + port : '';
    var pathPart = db ? '/' + encodeURIComponent(db) : '';
    var query = buildParamsString(fieldParams.value);

    return scheme + '://' + auth + host + portPart + pathPart + query;
  }

  function buildJdbcString(masked) {
    var host = fieldHost.value.trim() || 'localhost';
    var port = fieldPort.value.trim();
    var db = fieldDatabase.value.trim();
    var user = fieldUsername.value;
    var pass = fieldPassword.value;

    var portPart = port ? ':' + port : '';
    var pathPart = db ? '/' + encodeURIComponent(db) : '';

    var params = [];
    if (user) params.push('user=' + encodeURIComponent(user));
    if (pass) params.push('password=' + (masked ? maskFor(pass) : encodeURIComponent(pass)));
    var extra = buildParamsString(fieldParams.value).replace(/^\?/, '');
    if (extra) params.push(extra);

    var query = params.length ? '?' + params.join('&') : '';
    return 'jdbc:mysql://' + host + portPart + pathPart + query;
  }

  /* =================================================================
     RENDER
     ================================================================= */
  function updateFieldVisibility() {
    optMysqlWrap.hidden = currentDriver !== 'mysql';
    optPgWrap.hidden = currentDriver !== 'postgresql';
    optMongoWrap.hidden = currentDriver !== 'mongodb';
    optRedisWrap.hidden = currentDriver !== 'redis';

    var cfg = DRIVERS[currentDriver];
    fieldDatabaseLabel.textContent = cfg.dbLabel;
    fieldDatabase.placeholder = cfg.dbPlaceholder;

    if (fieldPort.dataset.userEdited !== 'true') {
      fieldPort.value = cfg.defaultPort;
    }
    fieldPort.disabled = (currentDriver === 'mongodb' && optMongoSrv.checked);
  }

  function render() {
    lastFull = buildMainString(false);
    var masked = buildMainString(true);
    outputCode.textContent = revealed ? lastFull : masked;

    if (currentDriver === 'mysql' && optMysqlJdbc.checked) {
      lastSecondaryFull = buildJdbcString(false);
      var secondaryMasked = buildJdbcString(true);
      secondaryOutputLabel.textContent = 'JDBC form';
      secondaryOutput.textContent = revealed ? lastSecondaryFull : secondaryMasked;
      secondaryOutputWrap.hidden = false;
    } else {
      secondaryOutputWrap.hidden = true;
      lastSecondaryFull = '';
    }

    persist();
  }

  /* =================================================================
     DRIVER TABS
     ================================================================= */
  function selectDriver(driver) {
    currentDriver = driver;
    var btns = driverTabs.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var isActive = btns[i].getAttribute('data-driver') === driver;
      btns[i].setAttribute('aria-selected', isActive ? 'true' : 'false');
      btns[i].classList.toggle('is-active', isActive);
    }
    updateFieldVisibility();
    render();
  }

  driverTabs.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-driver]');
    if (!btn) return;
    selectDriver(btn.getAttribute('data-driver'));
  });

  /* =================================================================
     REVERSE MODE — parse an existing connection string
     ================================================================= */
  function parseConnectionString(raw) {
    var str = String(raw || '').trim();
    if (!str) throw new Error('Paste a connection string first.');

    var isJdbc = /^jdbc:/i.test(str);
    var working = isJdbc ? str.replace(/^jdbc:/i, '') : str;

    var url;
    try { url = new URL(working); }
    catch (e) { throw new Error('Could not parse that string — check the URI syntax.'); }

    var scheme = url.protocol.replace(':', '').toLowerCase();
    var driver, mongoSrv = false, redisTls = false, pgAlias = false;

    if (scheme === 'mysql' || scheme === 'mysql2') driver = 'mysql';
    else if (scheme === 'postgresql' || scheme === 'postgres') { driver = 'postgresql'; pgAlias = scheme === 'postgres'; }
    else if (scheme === 'mongodb' || scheme === 'mongodb+srv') { driver = 'mongodb'; mongoSrv = scheme === 'mongodb+srv'; }
    else if (scheme === 'redis' || scheme === 'rediss') { driver = 'redis'; redisTls = scheme === 'rediss'; }
    else throw new Error('Unrecognized scheme "' + scheme + '" — expected mysql, postgresql, mongodb or redis.');

    var user = url.username ? decodeURIComponent(url.username) : '';
    var pass = url.password ? decodeURIComponent(url.password) : '';
    var qp = new URLSearchParams(url.search);
    var jdbcMysql = false;

    if (isJdbc && driver === 'mysql') {
      jdbcMysql = true;
      if (qp.has('user')) { user = decodeURIComponent(qp.get('user')); qp.delete('user'); }
      if (qp.has('password')) { pass = decodeURIComponent(qp.get('password')); qp.delete('password'); }
    }

    var paramLines = [];
    qp.forEach(function (v, k) { paramLines.push(k + '=' + v); });

    fieldHost.value = url.hostname || '';
    fieldPort.dataset.userEdited = url.port ? 'true' : 'false';
    fieldPort.value = url.port || (mongoSrv ? '' : DRIVERS[driver].defaultPort);
    fieldDatabase.value = url.pathname && url.pathname !== '/' ? decodeURIComponent(url.pathname.replace(/^\//, '')) : '';
    fieldUsername.value = user;
    fieldPassword.value = pass;
    fieldParams.value = paramLines.join('\n');

    optMongoSrv.checked = mongoSrv;
    optRedisTls.checked = redisTls;
    optPgAlias.checked = pgAlias;
    optMysqlJdbc.checked = jdbcMysql;

    selectDriver(driver);
  }

  btnParse.addEventListener('click', function () {
    try {
      parseConnectionString(reverseInput.value);
      parseError.hidden = true;
      WUS.toast('Parsed as ' + DRIVERS[currentDriver].label);
    } catch (err) {
      parseError.hidden = false;
      parseError.textContent = err.message;
      WUS.toast(err.message, 'error');
    }
  });

  reverseInput.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      btnParse.click();
    }
  });

  /* =================================================================
     OUTPUT ACTIONS
     ================================================================= */
  function toggleReveal() {
    revealed = !revealed;
    render();
  }

  btnRevealOutput.addEventListener('click', toggleReveal);

  btnCopyOutput.addEventListener('click', function () {
    if (!lastFull) { WUS.toast('Nothing to copy yet', 'error'); return; }
    WUS.copy(lastFull, 'Connection string copied');
  });

  btnCopySecondary.addEventListener('click', function () {
    if (!lastSecondaryFull) { WUS.toast('Nothing to copy yet', 'error'); return; }
    WUS.copy(lastSecondaryFull, 'JDBC string copied');
  });

  btnTogglePasswordField.addEventListener('click', function () {
    fieldPassword.type = fieldPassword.type === 'password' ? 'text' : 'password';
  });

  /* =================================================================
     PERSISTENCE — non-sensitive fields only. Passwords are never
     written to localStorage.
     ================================================================= */
  function persist() {
    WUS.store.set(STORE_KEY, {
      driver: currentDriver,
      host: fieldHost.value,
      port: fieldPort.value,
      portUserEdited: fieldPort.dataset.userEdited === 'true',
      database: fieldDatabase.value,
      username: fieldUsername.value,
      params: fieldParams.value,
      optMysqlJdbc: optMysqlJdbc.checked,
      optPgAlias: optPgAlias.checked,
      optMongoSrv: optMongoSrv.checked,
      optRedisTls: optRedisTls.checked
    });
  }
  var persistDebounced = WUS.debounce(persist, 400);

  function restore() {
    var saved = WUS.store.get(STORE_KEY, null);
    if (!saved) { updateFieldVisibility(); render(); return; }

    fieldHost.value = saved.host || '';
    fieldDatabase.value = saved.database || '';
    fieldUsername.value = saved.username || '';
    fieldParams.value = saved.params || '';
    optMysqlJdbc.checked = !!saved.optMysqlJdbc;
    optPgAlias.checked = !!saved.optPgAlias;
    optMongoSrv.checked = !!saved.optMongoSrv;
    optRedisTls.checked = !!saved.optRedisTls;

    if (saved.portUserEdited && saved.port) {
      fieldPort.dataset.userEdited = 'true';
      fieldPort.value = saved.port;
    }

    selectDriver(saved.driver && DRIVERS[saved.driver] ? saved.driver : 'mysql');
  }

  /* =================================================================
     SHORTCUTS HELP MODAL
     ================================================================= */
  var helpBackdrop = document.getElementById('helpBackdrop');
  var helpClose    = document.getElementById('helpClose');
  var shortcutRows = document.getElementById('shortcutRows');

  var SHORTCUTS = [
    { keys: ['mod', '⏎'], desc: 'Parse pasted string (in reverse field)' },
    { keys: ['?'], desc: 'Show this help' },
    { keys: ['Esc'], desc: 'Close dialog' }
  ];

  function buildShortcutTable() {
    var html = '';
    SHORTCUTS.forEach(function (s) {
      var kbds = s.keys.map(function (k) { return '<kbd>' + WUS.escapeHtml(k) + '</kbd>'; }).join('');
      html += '<tr><td>' + WUS.escapeHtml(s.desc) + '</td><td>' + kbds + '</td></tr>';
    });
    shortcutRows.innerHTML = html;
  }

  function openHelp() { helpBackdrop.hidden = false; helpClose.focus(); }
  function closeHelp() { helpBackdrop.hidden = true; }

  helpClose.addEventListener('click', closeHelp);
  helpBackdrop.addEventListener('click', function (e) {
    if (e.target === helpBackdrop) closeHelp();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !helpBackdrop.hidden) closeHelp();
  });

  var helpBtns = document.querySelectorAll('[data-shortcut-help]');
  for (var i = 0; i < helpBtns.length; i++) helpBtns[i].addEventListener('click', openHelp);

  WUS.registerShortcut('?', function () { openHelp(); }, 'Show shortcuts');

  /* =================================================================
     WIRING
     ================================================================= */
  [fieldHost, fieldDatabase, fieldUsername, fieldPassword, fieldParams].forEach(function (el) {
    el.addEventListener('input', function () { persistDebounced(); render(); });
  });

  fieldPort.addEventListener('input', function () {
    fieldPort.dataset.userEdited = 'true';
    persistDebounced();
    render();
  });

  [optMysqlJdbc, optPgAlias, optRedisTls].forEach(function (el) {
    el.addEventListener('change', function () { render(); });
  });
  optMongoSrv.addEventListener('change', function () {
    updateFieldVisibility();
    render();
  });

  /* =================================================================
     INIT
     ================================================================= */
  buildShortcutTable();
  restore();
})();
