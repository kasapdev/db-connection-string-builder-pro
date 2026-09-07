/* =====================================================================
   DB Connection String Builder Pro — app.js
   Build & parse MySQL / PostgreSQL / MongoDB / Redis / Elasticsearch /
   RabbitMQ (AMQP) connection strings. 100% client-side. Classic script
   (no modules). Depends on window.WUS.
   ===================================================================== */
(function () {
  'use strict';

  var WUS = window.WUS;
  var STORE_KEY = 'dbconn.state';

  /* =================================================================
     DRIVER METADATA
     Each driver's real-world URI shape, default port, and which of the
     optional "SSL/TLS" and "pooling" mechanisms it genuinely supports.
     Nothing here is invented — see README.md / TESTS.md for citations.
     ================================================================= */
  var DRIVERS = {
    mysql: {
      label: 'MySQL', scheme: 'mysql', defaultPort: 3306,
      hasDb: true, dbLabel: 'Database name', dbPlaceholder: 'my_app',
      ssl: { kind: 'param', key: 'ssl-mode', value: 'REQUIRED' },
      pool: {
        fields: [
          { key: 'connectionLimit' },
          { key: 'queueLimit' },
          { key: 'waitForConnections' }
        ]
      }
    },
    postgresql: {
      label: 'PostgreSQL', scheme: 'postgresql', altScheme: 'postgres', defaultPort: 5432,
      hasDb: true, dbLabel: 'Database name', dbPlaceholder: 'my_app',
      ssl: { kind: 'param', key: 'sslmode', value: 'require' },
      pool: {
        fields: [
          { key: 'connect_timeout' },
          { key: 'connection_limit' },
          { key: 'pool_timeout' }
        ]
      }
    },
    mongodb: {
      label: 'MongoDB', scheme: 'mongodb', srvScheme: 'mongodb+srv', defaultPort: 27017,
      hasDb: true, dbLabel: 'Database name', dbPlaceholder: 'my_app',
      ssl: { kind: 'param', key: 'tls', value: 'true' },
      pool: {
        fields: [
          { key: 'maxPoolSize' },
          { key: 'minPoolSize' },
          { key: 'serverSelectionTimeoutMS' }
        ]
      },
      replicaSet: true
    },
    redis: {
      label: 'Redis', scheme: 'redis', tlsScheme: 'rediss', defaultPort: 6379,
      hasDb: true, dbLabel: 'DB index (0–15)', dbPlaceholder: '0',
      ssl: { kind: 'scheme' },
      pool: null
    },
    elasticsearch: {
      label: 'Elasticsearch', scheme: 'http', tlsScheme: 'https', defaultPort: 9200,
      hasDb: false,
      ssl: { kind: 'scheme' },
      pool: null
    },
    amqp: {
      label: 'RabbitMQ', scheme: 'amqp', tlsScheme: 'amqps', defaultPort: 5672, tlsDefaultPort: 5671,
      hasDb: true, dbLabel: 'Virtual host', dbPlaceholder: '/',
      ssl: { kind: 'scheme' },
      pool: {
        fields: [
          { key: 'heartbeat' },
          { key: 'connection_timeout' }
        ]
      }
    }
  };

  /* ----------------------------- DOM refs ---------------------------- */
  var driverTabs   = document.getElementById('driverTabs');
  var fieldHost    = document.getElementById('fieldHost');
  var fieldPort    = document.getElementById('fieldPort');
  var fieldDatabaseWrap  = document.getElementById('fieldDatabaseWrap');
  var fieldDatabase= document.getElementById('fieldDatabase');
  var fieldDatabaseLabel = document.getElementById('fieldDatabaseLabel');
  var fieldUsername= document.getElementById('fieldUsername');
  var fieldPassword= document.getElementById('fieldPassword');
  var fieldParams  = document.getElementById('fieldParams');
  var fieldExtraHosts = document.getElementById('fieldExtraHosts');
  var fieldReplicaSetName = document.getElementById('fieldReplicaSetName');

  var optMysqlJdbc = document.getElementById('optMysqlJdbc');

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

  /* Per-driver UI wiring, built generically from ids that follow the
     convention opt<Prefix>Ssl / opt<Prefix>Pool / pool<Prefix><Field>,
     where <Prefix> is the short id-friendly form used in index.html
     (matches the driver name except for the two abbreviated ones). */
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  /* Field keys are either camelCase (connectionLimit, maxPoolSize) or
     snake_case (connect_timeout) depending on which driver's real docs
     they come from — normalize either to PascalCase for id lookups. */
  function toPascal(key) {
    return key.split('_').map(cap).join('');
  }
  var ID_PREFIX = {
    mysql: 'Mysql', postgresql: 'Pg', mongodb: 'Mongo',
    redis: 'Redis', elasticsearch: 'Es', amqp: 'Amqp'
  };

  var DRIVER_UI = {};
  Object.keys(DRIVERS).forEach(function (driver) {
    var Prefix = ID_PREFIX[driver];
    var cfg = DRIVERS[driver];
    var ui = {
      optWrap: document.getElementById('opt' + Prefix + 'Wrap'),
      sslToggle: document.getElementById('opt' + Prefix + 'Ssl') || document.getElementById('opt' + Prefix + 'Tls'),
      poolToggle: document.getElementById('opt' + Prefix + 'Pool'),
      poolWrap: document.getElementById('pool' + Prefix + 'Wrap'),
      poolInputs: {}
    };
    if (cfg.pool) {
      cfg.pool.fields.forEach(function (f) {
        ui.poolInputs[f.key] = document.getElementById('pool' + Prefix + toPascal(f.key));
      });
    }
    DRIVER_UI[driver] = ui;
  });
  DRIVER_UI.mongodb.srvToggle = document.getElementById('optMongoSrv');
  DRIVER_UI.mongodb.replicaToggle = document.getElementById('optMongoReplica');
  DRIVER_UI.mongodb.replicaWrap = document.getElementById('replicaMongoWrap');
  DRIVER_UI.postgresql.altToggle = document.getElementById('optPgAlias');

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

  /* =================================================================
     SCHEME / PORT / HOST-LIST / PATH / QUERY BUILDING
     ================================================================= */
  function computeScheme(driver) {
    var cfg = DRIVERS[driver];
    if (driver === 'mongodb' && DRIVER_UI.mongodb.srvToggle.checked) return cfg.srvScheme;
    if (cfg.ssl && cfg.ssl.kind === 'scheme' && DRIVER_UI[driver].sslToggle && DRIVER_UI[driver].sslToggle.checked) return cfg.tlsScheme;
    if (cfg.altScheme && DRIVER_UI[driver].altToggle && DRIVER_UI[driver].altToggle.checked) return cfg.altScheme;
    return cfg.scheme;
  }

  function defaultPortFor(driver, tlsOn) {
    var cfg = DRIVERS[driver];
    if (driver === 'amqp' && tlsOn && cfg.tlsDefaultPort) return cfg.tlsDefaultPort;
    return cfg.defaultPort;
  }

  function effectiveDefaultPort(driver) {
    var tlsOn = !!(DRIVER_UI[driver].sslToggle && DRIVER_UI[driver].sslToggle.checked);
    return defaultPortFor(driver, tlsOn);
  }

  /* MongoDB replica set: comma-separated host:port list. The primary
     host/port fields hold the first member; the "additional hosts"
     textarea (one host[:port] per line — port defaults to 27017 when
     omitted) supplies the rest. */
  function buildMongoHostList(primaryHost, primaryPort) {
    var list = [primaryHost + ':' + (primaryPort || String(DRIVERS.mongodb.defaultPort))];
    var extra = String(fieldExtraHosts.value || '').split('\n')
      .map(function (l) { return l.trim(); })
      .filter(Boolean);
    extra.forEach(function (line) {
      list.push(/:\d+$/.test(line) ? line : line + ':' + String(DRIVERS.mongodb.defaultPort));
    });
    return list.join(',');
  }

  function buildPathPart(driver, cfg) {
    if (!cfg.hasDb) return '';
    var raw = fieldDatabase.value.trim();
    // encodeURIComponent already escapes "/" to %2F, which is exactly the
    // encoding RabbitMQ's URI spec requires for the vhost segment (the
    // default vhost is literally named "/"), so no special-casing needed.
    return raw ? '/' + encodeURIComponent(raw) : '';
  }

  function buildQueryString(driver, cfg) {
    var parts = [];
    var seenKeys = {};

    function push(key, val) {
      var lk = key.toLowerCase();
      if (seenKeys[lk]) return;
      seenKeys[lk] = true;
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(val)));
    }

    if (cfg.ssl && cfg.ssl.kind === 'param' && DRIVER_UI[driver].sslToggle && DRIVER_UI[driver].sslToggle.checked) {
      push(cfg.ssl.key, cfg.ssl.value);
    }

    if (driver === 'mongodb' && DRIVER_UI.mongodb.replicaToggle.checked) {
      var rsName = fieldReplicaSetName.value.trim();
      if (rsName) push('replicaSet', rsName);
    }

    if (cfg.pool && DRIVER_UI[driver].poolToggle && DRIVER_UI[driver].poolToggle.checked) {
      cfg.pool.fields.forEach(function (f) {
        var input = DRIVER_UI[driver].poolInputs[f.key];
        var v = input ? input.value.trim() : '';
        if (v) push(f.key, v);
      });
    }

    String(fieldParams.value || '').split('\n').forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var idx = line.indexOf('=');
      var key = (idx === -1 ? line : line.slice(0, idx)).trim();
      var val = (idx === -1 ? '' : line.slice(idx + 1)).trim();
      if (!key) return;
      push(key, val);
    });

    return parts.length ? '?' + parts.join('&') : '';
  }

  function buildMainString(masked) {
    var driver = currentDriver;
    var cfg = DRIVERS[driver];
    var scheme = computeScheme(driver);
    var host = fieldHost.value.trim() || 'localhost';
    var port = fieldPort.value.trim();
    var user = fieldUsername.value;
    var pass = fieldPassword.value;

    var auth = buildAuthority(user, pass, masked);

    var hostPart;
    if (driver === 'mongodb' && DRIVER_UI.mongodb.replicaToggle.checked) {
      hostPart = buildMongoHostList(host, port);
    } else {
      var showPort = !(driver === 'mongodb' && DRIVER_UI.mongodb.srvToggle.checked);
      hostPart = host + ((showPort && port) ? ':' + port : '');
    }

    var pathPart = buildPathPart(driver, cfg);
    var query = buildQueryString(driver, cfg);

    return scheme + '://' + auth + hostPart + pathPart + query;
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
    var extra = buildQueryString('mysql', DRIVERS.mysql).replace(/^\?/, '');
    if (extra) params.push(extra);

    var query = params.length ? '?' + params.join('&') : '';
    return 'jdbc:mysql://' + host + portPart + pathPart + query;
  }

  /* =================================================================
     RENDER
     ================================================================= */
  function updateFieldVisibility() {
    Object.keys(DRIVER_UI).forEach(function (d) {
      if (DRIVER_UI[d].optWrap) DRIVER_UI[d].optWrap.hidden = (currentDriver !== d);
    });

    var cfg = DRIVERS[currentDriver];
    fieldDatabaseWrap.hidden = !cfg.hasDb;
    if (cfg.hasDb) {
      fieldDatabaseLabel.textContent = cfg.dbLabel;
      fieldDatabase.placeholder = cfg.dbPlaceholder;
    }

    if (fieldPort.dataset.userEdited !== 'true') {
      fieldPort.value = effectiveDefaultPort(currentDriver);
    }
    fieldPort.disabled = (currentDriver === 'mongodb' && DRIVER_UI.mongodb.srvToggle.checked);

    DRIVER_UI.mongodb.replicaWrap.hidden = !(currentDriver === 'mongodb' && DRIVER_UI.mongodb.replicaToggle.checked);

    Object.keys(DRIVER_UI).forEach(function (d) {
      var ui = DRIVER_UI[d];
      if (ui.poolWrap) ui.poolWrap.hidden = !(ui.poolToggle && ui.poolToggle.checked);
    });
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

    persistDebounced();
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
     legitimate connection string. All hosts are kept (populating the
     replica-set "additional hosts" field), not just the first. */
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
      multiHost: hosts.length > 1, hosts: hosts
    };
  }

  function parseConnectionString(raw) {
    var str = String(raw || '').trim();
    if (!str) throw new Error('Paste a connection string first.');

    var isJdbc = /^jdbc:/i.test(str);
    var working = isJdbc ? str.replace(/^jdbc:/i, '') : str;

    var host, port, database, user, pass, paramLines, scheme, usedFallback = false, hostsList = null;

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
      if (parsed.multiHost) hostsList = parsed.hosts;
    }

    var driver, mongoSrv = false, mongoReplica = false, tlsOn = false, pgAlias = false;

    if (scheme === 'mysql' || scheme === 'mysql2') driver = 'mysql';
    else if (scheme === 'postgresql' || scheme === 'postgres') { driver = 'postgresql'; pgAlias = scheme === 'postgres'; }
    else if (scheme === 'mongodb' || scheme === 'mongodb+srv') { driver = 'mongodb'; mongoSrv = scheme === 'mongodb+srv'; }
    else if (scheme === 'redis' || scheme === 'rediss') { driver = 'redis'; tlsOn = scheme === 'rediss'; }
    else if (scheme === 'http' || scheme === 'https') { driver = 'elasticsearch'; tlsOn = scheme === 'https'; }
    else if (scheme === 'amqp' || scheme === 'amqps') { driver = 'amqp'; tlsOn = scheme === 'amqps'; }
    else throw new Error('Unrecognized scheme "' + scheme + '" — expected mysql, postgresql, mongodb, redis, http(s) or amqp(s).');

    if (driver === 'mongodb' && !mongoSrv && hostsList && hostsList.length > 1) {
      mongoReplica = true;
    } else if (usedFallback && hostsList && hostsList.length > 1) {
      WUS.toast('Multiple hosts detected — only the first host:port was kept', 'error');
    }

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

    // Pull recognized SSL / pool / replicaSet params out of the free-text
    // query params into their structured fields, so the form round-trips
    // through the same UI a user would've used to build the string.
    var cfg = DRIVERS[driver];
    var sslFromParam = false;
    var poolValues = {};
    var replicaSetName = '';
    var remaining = [];

    paramLines.forEach(function (line) {
      var idx = line.indexOf('=');
      var k = idx === -1 ? line : line.slice(0, idx);
      var v = idx === -1 ? '' : line.slice(idx + 1);

      if (cfg.ssl && cfg.ssl.kind === 'param' && k.toLowerCase() === cfg.ssl.key.toLowerCase()) {
        sslFromParam = true;
        return;
      }
      if (driver === 'mongodb' && k === 'replicaSet') { replicaSetName = v; return; }
      if (cfg.pool) {
        var matched = cfg.pool.fields.filter(function (f) { return f.key === k; })[0];
        if (matched) { poolValues[matched.key] = v; return; }
      }
      remaining.push(k + '=' + v);
    });

    fieldHost.value = host || '';
    fieldPort.dataset.userEdited = port ? 'true' : 'false';
    fieldPort.value = port || (mongoSrv ? '' : defaultPortFor(driver, tlsOn));
    fieldDatabase.value = cfg.hasDb ? (database || '') : '';
    fieldUsername.value = user || '';
    fieldPassword.value = pass || '';
    fieldParams.value = remaining.join('\n');

    if (driver === 'mongodb') {
      DRIVER_UI.mongodb.srvToggle.checked = mongoSrv;
      DRIVER_UI.mongodb.replicaToggle.checked = mongoReplica;
      fieldReplicaSetName.value = replicaSetName;
      fieldExtraHosts.value = (mongoReplica && hostsList) ? hostsList.slice(1).join('\n') : '';
    }
    if (driver === 'postgresql') DRIVER_UI.postgresql.altToggle.checked = pgAlias;

    if (DRIVER_UI[driver].sslToggle) {
      DRIVER_UI[driver].sslToggle.checked = (cfg.ssl.kind === 'scheme') ? tlsOn : sslFromParam;
    }

    if (cfg.pool) {
      var anyPool = cfg.pool.fields.some(function (f) { return poolValues[f.key] !== undefined; });
      DRIVER_UI[driver].poolToggle.checked = anyPool;
      cfg.pool.fields.forEach(function (f) {
        var input = DRIVER_UI[driver].poolInputs[f.key];
        if (input) input.value = poolValues[f.key] !== undefined ? poolValues[f.key] : '';
      });
    }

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
    var poolState = {};
    Object.keys(DRIVERS).forEach(function (d) {
      var cfg = DRIVERS[d];
      if (!cfg.pool) return;
      var ui = DRIVER_UI[d];
      var vals = {};
      cfg.pool.fields.forEach(function (f) {
        vals[f.key] = ui.poolInputs[f.key] ? ui.poolInputs[f.key].value : '';
      });
      poolState[d] = { enabled: !!(ui.poolToggle && ui.poolToggle.checked), values: vals };
    });

    WUS.store.set(STORE_KEY, {
      driver: currentDriver,
      host: fieldHost.value,
      port: fieldPort.value,
      portUserEdited: fieldPort.dataset.userEdited === 'true',
      database: fieldDatabase.value,
      username: fieldUsername.value,
      params: fieldParams.value,
      optMysqlJdbc: optMysqlJdbc.checked,
      optPgAlias: DRIVER_UI.postgresql.altToggle.checked,
      optMongoSrv: DRIVER_UI.mongodb.srvToggle.checked,
      optMongoReplica: DRIVER_UI.mongodb.replicaToggle.checked,
      extraHosts: fieldExtraHosts.value,
      replicaSetName: fieldReplicaSetName.value,
      sslToggles: {
        mysql: DRIVER_UI.mysql.sslToggle.checked,
        postgresql: DRIVER_UI.postgresql.sslToggle.checked,
        mongodb: DRIVER_UI.mongodb.sslToggle.checked,
        redis: DRIVER_UI.redis.sslToggle.checked,
        elasticsearch: DRIVER_UI.elasticsearch.sslToggle.checked,
        amqp: DRIVER_UI.amqp.sslToggle.checked
      },
      pool: poolState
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
    fieldExtraHosts.value = saved.extraHosts || '';
    fieldReplicaSetName.value = saved.replicaSetName || '';
    optMysqlJdbc.checked = !!saved.optMysqlJdbc;
    DRIVER_UI.postgresql.altToggle.checked = !!saved.optPgAlias;
    DRIVER_UI.mongodb.srvToggle.checked = !!saved.optMongoSrv;
    DRIVER_UI.mongodb.replicaToggle.checked = !!saved.optMongoReplica;

    if (saved.sslToggles) {
      Object.keys(saved.sslToggles).forEach(function (d) {
        if (DRIVER_UI[d] && DRIVER_UI[d].sslToggle) DRIVER_UI[d].sslToggle.checked = !!saved.sslToggles[d];
      });
    }

    if (saved.pool) {
      Object.keys(saved.pool).forEach(function (d) {
        var cfg = DRIVERS[d];
        if (!cfg || !cfg.pool) return;
        var ui = DRIVER_UI[d];
        var st = saved.pool[d];
        if (ui.poolToggle) ui.poolToggle.checked = !!st.enabled;
        cfg.pool.fields.forEach(function (f) {
          if (ui.poolInputs[f.key] && st.values && st.values[f.key] !== undefined) {
            ui.poolInputs[f.key].value = st.values[f.key];
          }
        });
      });
    }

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
  [fieldHost, fieldDatabase, fieldUsername, fieldPassword, fieldParams,
   fieldExtraHosts, fieldReplicaSetName].forEach(function (el) {
    el.addEventListener('input', function () { persistDebounced(); render(); });
  });

  fieldPort.addEventListener('input', function () {
    fieldPort.dataset.userEdited = 'true';
    persistDebounced();
    render();
  });

  [optMysqlJdbc].forEach(function (el) {
    el.addEventListener('change', function () { render(); });
  });

  DRIVER_UI.postgresql.altToggle.addEventListener('change', function () { render(); });

  DRIVER_UI.mongodb.srvToggle.addEventListener('change', function () {
    if (DRIVER_UI.mongodb.srvToggle.checked && DRIVER_UI.mongodb.replicaToggle.checked) {
      DRIVER_UI.mongodb.replicaToggle.checked = false;
    }
    updateFieldVisibility();
    render();
  });
  DRIVER_UI.mongodb.replicaToggle.addEventListener('change', function () {
    if (DRIVER_UI.mongodb.replicaToggle.checked && DRIVER_UI.mongodb.srvToggle.checked) {
      DRIVER_UI.mongodb.srvToggle.checked = false;
    }
    updateFieldVisibility();
    render();
  });

  Object.keys(DRIVER_UI).forEach(function (d) {
    var ui = DRIVER_UI[d];
    if (ui.sslToggle) {
      ui.sslToggle.addEventListener('change', function () {
        if (fieldPort.dataset.userEdited !== 'true') fieldPort.value = effectiveDefaultPort(d);
        render();
      });
    }
    if (ui.poolToggle) {
      ui.poolToggle.addEventListener('change', function () { updateFieldVisibility(); render(); });
    }
    Object.keys(ui.poolInputs).forEach(function (k) {
      var input = ui.poolInputs[k];
      if (input) input.addEventListener('input', function () { persistDebounced(); render(); });
    });
  });

  /* =================================================================
     INIT
     ================================================================= */
  buildShortcutTable();
  restore();
})();
