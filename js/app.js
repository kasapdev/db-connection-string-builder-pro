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
      btns[i].setAttribute('tabindex', isActive ? '0' : '-1');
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

  /* Roving-tabindex keyboard navigation for the driver tablist, per the
     WAI-ARIA tabs pattern: Left/Right (and Up/Down) move between tabs,
     Home/End jump to the first/last tab. Plain Tab/Shift+Tab still only
     stops on the active tab, since inactive tabs carry tabindex="-1". */
  driverTabs.addEventListener('keydown', function (e) {
    var btn = e.target.closest('button[data-driver]');
    if (!btn) return;
    var btns = Array.prototype.slice.call(driverTabs.querySelectorAll('button[data-driver]'));
    var idx = btns.indexOf(btn);
    var next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = btns[(idx + 1) % btns.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = btns[(idx - 1 + btns.length) % btns.length];
    else if (e.key === 'Home') next = btns[0];
    else if (e.key === 'End') next = btns[btns.length - 1];
    if (!next) return;
    e.preventDefault();
    selectDriver(next.getAttribute('data-driver'));
    next.focus();
  });

  /* =================================================================
     REVERSE MODE — parse an existing connection string
     ================================================================= */
  function safeDecode(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  /* Manual regex-based fallback for connection strings the WHATWG URL
     constructor rejects outright. The clearest real-world case is a
     multi-host MongoDB replica set string —
     "mongodb://user:pass@h1:27017,h2:27018,h3:27019/db" — whose
     comma-separated host:port list is not valid per the URL spec, so
     `new URL()` throws "Invalid URL" even though it's a perfectly
     legitimate connection string. Only the first host:port pair is kept,
     since the form only has one host/port pair to populate. */
  function regexParseConnectionString(str) {
    var m = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/(?:([^@/?#]*)@)?([^/?#]*)(\/[^?#]*)?(\?[^#]*)?/.exec(str);
    if (!m || !m[3]) throw new Error('Could not parse that string — check the URI syntax.');

    var scheme = m[1].toLowerCase();
    var userinfo = m[2] || '';
    var hostPart = m[3];
    var pathPart = m[4] || '';
    var queryPart = m[5] || '';

    var user = '', pass = '';
    if (userinfo) {
      var ci = userinfo.indexOf(':');
      if (ci === -1) { user = safeDecode(userinfo); }
      else { user = safeDecode(userinfo.slice(0, ci)); pass = safeDecode(userinfo.slice(ci + 1)); }
    }

    var hosts = hostPart.split(',');
    var firstHost = hosts[0];
    var host = firstHost, port = '';
    var hp = /^(.*):(\d+)$/.exec(firstHost);
    if (hp) { host = hp[1]; port = hp[2]; }

    var database = pathPart && pathPart !== '/' ? safeDecode(pathPart.replace(/^\//, '')) : '';

    var paramLines = [];
    if (queryPart) {
      queryPart.replace(/^\?/, '').split('&').forEach(function (pair) {
        if (!pair) return;
        var idx = pair.indexOf('=');
        var k = idx === -1 ? pair : pair.slice(0, idx);
        var v = idx === -1 ? '' : pair.slice(idx + 1);
        paramLines.push(safeDecode(k) + '=' + safeDecode(v));
      });
    }

    return {
      scheme: scheme, host: host, port: port, database: database,
      user: user, pass: pass, paramLines: paramLines,
      multiHost: hosts.length > 1
    };
  }

  function parseConnectionString(raw) {
    var str = String(raw || '').trim();
    if (!str) throw new Error('Paste a connection string first.');

    var isJdbc = /^jdbc:/i.test(str);
    var working = isJdbc ? str.replace(/^jdbc:/i, '') : str;

    var host, port, database, user, pass, paramLines, scheme, usedFallback = false, multiHost = false;

    try {
      var url = new URL(working);
      scheme = url.protocol.replace(':', '').toLowerCase();
      host = url.hostname || '';
      port = url.port || '';
      database = url.pathname && url.pathname !== '/' ? safeDecode(url.pathname.replace(/^\//, '')) : '';
      user = url.username ? safeDecode(url.username) : '';
      pass = url.password ? safeDecode(url.password) : '';
      var qp = new URLSearchParams(url.search);
      paramLines = [];
      qp.forEach(function (v, k) { paramLines.push(k + '=' + v); });
    } catch (e) {
      // The URL constructor rejected this string outright (e.g. a
      // comma-separated multi-host MongoDB replica set) — fall back to
      // a manual regex parse instead of giving up.
      var parsed = regexParseConnectionString(working);
      usedFallback = true;
      scheme = parsed.scheme;
      host = parsed.host;
      port = parsed.port;
      database = parsed.database;
      user = parsed.user;
      pass = parsed.pass;
      paramLines = parsed.paramLines;
      multiHost = parsed.multiHost;
    }

    var driver, mongoSrv = false, redisTls = false, pgAlias = false;

    if (scheme === 'mysql' || scheme === 'mysql2') driver = 'mysql';
    else if (scheme === 'postgresql' || scheme === 'postgres') { driver = 'postgresql'; pgAlias = scheme === 'postgres'; }
    else if (scheme === 'mongodb' || scheme === 'mongodb+srv') { driver = 'mongodb'; mongoSrv = scheme === 'mongodb+srv'; }
    else if (scheme === 'redis' || scheme === 'rediss') { driver = 'redis'; redisTls = scheme === 'rediss'; }
    else throw new Error('Unrecognized scheme "' + scheme + '" — expected mysql, postgresql, mongodb or redis.');

    var jdbcMysql = false;
    if (isJdbc && driver === 'mysql') {
      jdbcMysql = true;
      var keep = [];
      paramLines.forEach(function (line) {
        var idx = line.indexOf('=');
        var k = idx === -1 ? line : line.slice(0, idx);
        var v = idx === -1 ? '' : line.slice(idx + 1);
        if (k === 'user') user = safeDecode(v);
        else if (k === 'password') pass = safeDecode(v);
        else keep.push(line);
      });
      paramLines = keep;
    }

    fieldHost.value = host || '';
    fieldPort.dataset.userEdited = port ? 'true' : 'false';
    fieldPort.value = port || (mongoSrv ? '' : DRIVERS[driver].defaultPort);
    fieldDatabase.value = database || '';
    fieldUsername.value = user || '';
    fieldPassword.value = pass || '';
    fieldParams.value = paramLines.join('\n');

    optMongoSrv.checked = mongoSrv;
    optRedisTls.checked = redisTls;
    optPgAlias.checked = pgAlias;
    optMysqlJdbc.checked = jdbcMysql;

    selectDriver(driver);

    if (usedFallback && multiHost) {
      WUS.toast('Multiple hosts detected — only the first host:port was kept', 'error');
    }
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
