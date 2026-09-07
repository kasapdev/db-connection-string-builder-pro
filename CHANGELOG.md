# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [1.1.0] - 2026-09-07

### Added

- **Two new drivers**: Elasticsearch (`http(s)://user:pass@host:9200` node-URL form, no
  fabricated database path) and RabbitMQ/AMQP (`amqp(s)://user:pass@host:port/vhost`, per
  RabbitMQ's own URI spec, with the default vhost `/` correctly percent-encoded as `%2F`).
- **SSL/TLS toggle for every driver**, using the mechanism each one actually uses: a query
  param for MySQL (`ssl-mode=REQUIRED`), PostgreSQL (`sslmode=require`) and MongoDB
  (`tls=true`); a scheme swap for Redis (`rediss://`), Elasticsearch (`https://`) and
  RabbitMQ (`amqps://`, which also flips the default port 5672 → 5671, the IANA-registered
  TLS port for AMQP).
- **MongoDB replica sets**: a new "Replica set (multiple hosts)" toggle builds the real
  comma-separated `host1:port1,host2:port2,.../db?replicaSet=name` form (mutually exclusive
  with `mongodb+srv://`, since SRV already encodes a seed list via DNS). Reverse-mode parsing
  now keeps *all* hosts from a multi-host string instead of only the first.
- **Connection pooling / tuning params**, offered only where a driver genuinely supports
  them via the connection string: MySQL/mysql2 `createPool` options (`connectionLimit`,
  `queueLimit`, `waitForConnections`), PostgreSQL's real libpq `connect_timeout` alongside
  Prisma's documented `connection_limit`/`pool_timeout` convention (labeled as such, not
  claimed to be libpq-native), MongoDB's documented connection-string options (`maxPoolSize`,
  `minPoolSize`, `serverSelectionTimeoutMS`), and RabbitMQ's documented URI query parameters
  (`heartbeat`, `connection_timeout`). Redis and Elasticsearch clients don't pool via the
  URI, so no fake params are shown for them — the UI explains why instead.
- Reverse mode now extracts recognized SSL/pool/`replicaSet` query params into their
  structured form fields (instead of dumping everything into the free-text extra-params box),
  so parsing a string and rebuilding it reproduces the same params.
- `TESTS.md` — traced, cited verification for every new driver/format, since this project
  has no test framework.

### Changed

- Driver tablist now has 6 tabs (added Elasticsearch, RabbitMQ) with adjusted responsive
  wrapping down to 360px.

## [1.0.1] - 2026-09-06

### Fixed

- Driver tab list (`role="tablist"`/`role="tab"` for MySQL/PostgreSQL/MongoDB/Redis) had no
  keyboard support beyond a plain click — it declared an ARIA tabs widget but arrow keys did
  nothing, contradicting the README's claim that the tool is "accessible, and keyboard-driven".
  Added the standard WAI-ARIA tabs keyboard pattern: `Left`/`Right`/`Up`/`Down` move between
  drivers and `Home`/`End` jump to the first/last one, with a proper roving `tabindex` (only the
  active tab is a `Tab` stop, matching `aria-selected`).
