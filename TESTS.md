# Manual verification traces

This project has no test framework (zero-dependency, no build step, no `npm test`).
Every feature below was verified two ways before release:

1. **Traced by hand** against each service's own documented connection-string format
   (cited inline).
2. **Executed for real** with a throwaway [jsdom](https://github.com/jsdom/jsdom) harness
   that loads the actual `index.html` + `assets/js/core.js` + `js/app.js`, drives the real
   form fields/checkboxes/buttons exactly as a browser would, and asserts on the real
   `#outputCode` text. The harness is not part of this repo (kept out to stay
   zero-dependency) — the input → expected-output pairs it checked are reproduced below so
   the trace is reviewable without re-running anything. All cases passed.

## Round-trip guarantee

For every driver, `parse(build(x))` reproduces the same connection string (or a
semantically-equivalent one — the query string may reorder because SSL/pool params are
extracted into their structured fields first, then whatever's left is appended from the
free-text "extra parameters" box; key/value pairs are always identical).

## MySQL

Real format: `mysql://user:password@host:port/db`. SSL via `mysql2`'s `ssl-mode` connection
option (`DISABLED` / `REQUIRED` / `VERIFY_CA` / `VERIFY_IDENTITY`). Pool options
(`connectionLimit`, `queueLimit`, `waitForConnections`) are the exact names the
[`mysql`/`mysql2` `createPool`](https://github.com/mysqljs/mysql#pool-options) config
object (and its connection-string form) accepts.

Input (host=`db.example.com`, port=`3306`, db=`my_app`, user=`app_user`,
pass=`s3cr3t`, SSL on, pool on: connectionLimit=10, queueLimit=0, waitForConnections=true):

```
mysql://app_user:s3cr3t@db.example.com:3306/my_app?ssl-mode=REQUIRED&connectionLimit=10&queueLimit=0&waitForConnections=true
```

Parsing that string back: driver=MySQL, host/port/db/user/pass all match, SSL toggle ON,
pool toggle ON with the three values restored, rebuild is byte-identical. ✓

JDBC form (`optMysqlJdbc` on), same fields, no SSL/pool:

```
jdbc:mysql://db.example.com:3306/my_app?user=app_user&password=s3cr3t
```

Parsing `jdbc:mysql://...` strips the `jdbc:` prefix, recognizes `user=`/`password=` as
credentials (not left in the extra-params box), and re-selecting MySQL without the JDBC
toggle reproduces `mysql://app_user:s3cr3t@db.example.com:3306/my_app`. ✓

## PostgreSQL

Real format: `postgresql://user:password@host:port/db` (`postgres://` is the documented
alias — both accepted by `psql`/libpq). SSL via libpq's real `sslmode` parameter
(`disable`/`allow`/`prefer`/`require`/`verify-ca`/`verify-full`) — using `require`.
Pooling/timeout params: `connect_timeout` is a genuine
[libpq connection parameter](https://www.postgresql.org/docs/current/libpq-connect.html#LIBPQ-PARAMKEYWORDS)
(seconds); `connection_limit` and `pool_timeout` are **not** libpq — they're
[Prisma's documented connection-URL convention](https://www.prisma.io/docs/orm/reference/connection-urls).
The UI labels them accordingly instead of pretending they're all libpq-native.

Input (host=`pg.example.com`, port=`5432`, db=`my_app`, user=`app_user`,
pass=`p@ss w/slash` — deliberately includes `@` and `/` to exercise encoding —
`postgres://` alias on, SSL on, pool on: connect_timeout=10, connection_limit=5,
pool_timeout=10):

```
postgres://app_user:p%40ss%20w%2Fslash@pg.example.com:5432/my_app?sslmode=require&connect_timeout=10&connection_limit=5&pool_timeout=10
```

`encodeURIComponent` correctly turns `@` → `%40`, the space → `%20`, and `/` → `%2F` in the
password, so the authority section stays unambiguous. Parsing it back decodes the password
to the exact original `p@ss w/slash`, restores the `postgres://` alias toggle, SSL toggle,
and all three pool fields; rebuild is byte-identical. ✓

## MongoDB

Real format: `mongodb://user:pass@host:port/db` and the DNS-seedlist form
`mongodb+srv://user:pass@host/db` (no port — SRV records resolve it). SSL via the modern
driver's real `tls=true` option (the legacy alias is `ssl=true`; `tls` is what current
[MongoDB connection string docs](https://www.mongodb.com/docs/manual/reference/connection-string/)
specify). Pool options `maxPoolSize`, `minPoolSize`, `serverSelectionTimeoutMS` are
real, documented
[connection string options](https://www.mongodb.com/docs/manual/reference/connection-string-options/).

**SRV form** (host=`cluster0.mongodb.net`, db=`my_app`, user=`app_user`, pass=`s3cr3t`,
SRV on, TLS on):

```
mongodb+srv://app_user:s3cr3t@cluster0.mongodb.net/my_app?tls=true
```

No port in the output (correct — SRV resolves it), `mongodb+srv` scheme, round-trips
identically. ✓

**Replica set / multi-host form** (host=`h1.example.com:27017`, extra hosts
`h2.example.com:27017` and `h3.example.com:27017`, db=`my_app`, user=`app_user`,
pass=`s3cr3t`, replicaSet name=`rs0`, pool on: maxPoolSize=100, minPoolSize=0,
serverSelectionTimeoutMS=30000):

```
mongodb://app_user:s3cr3t@h1.example.com:27017,h2.example.com:27017,h3.example.com:27017/my_app?replicaSet=rs0&maxPoolSize=100&minPoolSize=0&serverSelectionTimeoutMS=30000
```

This is the real shape documented for
[connecting to a replica set](https://www.mongodb.com/docs/manual/reference/connection-string/#std-label-connections-standard-connection-string-format) —
comma-separated `host:port` pairs, no scheme repetition. The WHATWG `URL` constructor
rejects comma-separated authorities outright (`new URL('mongodb://h1:27017,h2:27017/db')`
throws `Invalid URL`), so parsing this falls back to `regexParseConnectionString`, which now
keeps **all** hosts (previously only the first — see CHANGELOG). Parsing it back: driver
MongoDB, replica-set toggle ON, first host/port in the main fields, the other two in the
"additional hosts" box, `replicaSet=rs0` extracted into its own field (not left in the extra
params box), all three pool values restored, rebuild is byte-identical. ✓
Also confirmed: turning SRV on automatically turns replica-set off and vice versa (mutually
exclusive in real MongoDB — SRV already encodes a seed list via DNS).

## Redis

Real format: `redis://[[username]:password@]host:port/db-index`, TLS via the real
`rediss://` scheme (registered at
[iana.org/assignments/uri-schemes](https://www.iana.org/assignments/uri-schemes/prov/redis) —
scheme-based, not a query parameter). DB index 0–15 goes in the path.

Input (host=`redis.example.com`, port=`6379`, db index=`3`, password=`topsecret`,
no username, TLS on):

```
rediss://:topsecret@redis.example.com:6379/3
```

Note the leading `:` before the password with no username — this is the real, documented
form for password-only Redis auth (pre-ACL, i.e. Redis < 6, and still valid post-ACL when no
username is set). Parsing it back: driver Redis, password recovered, db index `3`, TLS
toggle ON, rebuild identical. ✓ (Username+password ACL form was also traced by hand:
`redis://myuser:mypass@host:6379/0` parses/rebuilds the same way since the generic
authority builder already handles a present username.)

Pooling: intentionally **not offered** for Redis — `ioredis`/`node-redis` don't expose
connection pooling through the URI (a Redis client is a single multiplexed connection, not a
pool); the UI says so instead of fabricating a fake parameter.

## Elasticsearch (new driver)

Real format: bare `http://user:password@host:port` (or `https://` for TLS) — the shape
accepted directly by the official clients
(`elasticsearch-js`'s `node`/`nodes` option, Python's `Elasticsearch(hosts=[...])`). There is
no standardized path/index segment or pool query parameter in an ES node URL, so this driver
has no "database" field and no pooling section — both are hidden in the UI rather than
showing empty/fake controls.

Input (host=`es.example.com`, port=`9200`, user=`elastic`, pass=`chang3me`, TLS on):

```
https://elastic:chang3me@es.example.com:9200
```

Parses back to the same fields, TLS toggle ON, rebuild identical. ✓

## RabbitMQ / AMQP (new driver)

Real format per the [RabbitMQ URI spec](https://www.rabbitmq.com/uri-spec.html):
`amqp://user:pass@host:port/vhost`, TLS via the registered `amqps` scheme
(port 5671 is the [IANA-registered](https://www.iana.org/assignments/service-names-port-numbers/service-names-port-numbers.xhtml)
default for `amqps`, vs. 5672 for plain `amqp`). The default vhost is literally named `/`,
which — per the spec — must be percent-encoded as `%2F` when present in the path so it isn't
mistaken for "no vhost". `encodeURIComponent` already escapes `/` to `%2F` for *any* input
(not just the literal default), so no special-casing was needed in `buildPathPart` — it's
the same generic "encode the database field into the path" logic every other driver uses.
Query params `heartbeat` (seconds) and `connection_timeout` (milliseconds) are real,
documented [RabbitMQ URI query parameters](https://www.rabbitmq.com/uri-query-parameters.html).

**Default vhost, omitted** (host=`rabbit.example.com`, port=`5672`, user/pass=`guest`,
vhost field left blank):

```
amqp://guest:guest@rabbit.example.com:5672
```

Per spec, an absent vhost segment means the default vhost `/` — so leaving the field blank
and simply not emitting a path is correct and simpler than always forcing `%2F`. ✓

**Default vhost, explicit** (same, but vhost field = `/`, TLS on, pool on:
heartbeat=60, connection_timeout=60000):

```
amqps://guest:guest@rabbit.example.com:5671/%2F?heartbeat=60&connection_timeout=60000
```

Scheme flips to `amqps`, default port flips from 5672 → 5671 (only touched if the user
hasn't manually edited the port field). `/` in the vhost field becomes `%2F` in the path.
Parsing back: vhost field restored to literal `/` (not `%2F` — decoded), TLS ON, both pool
fields restored, rebuild identical. ✓

**Vhost containing a literal slash** (vhost field = `my/app`):

```
amqp://app:pw@rabbit.example.com:5672/my%2Fapp
```

`encodeURIComponent('my/app')` → `my%2Fapp`; parsing decodes back to `my/app` exactly.
Confirms the "no special-casing" claim above — arbitrary vhost names round-trip too, not
just the default one. ✓

## Cross-cutting checks

- **Password masking** still defaults on for every driver (including the two new ones) and
  Copy always copies the real, unmasked value — verified by toggling reveal and diffing
  `outputCode.textContent` against the known unmasked string per driver above.
- **No duplicate query keys**: if a user types a key into the free-text "extra parameters"
  box that collides with an SSL/pool/replicaSet key already added by a toggle, the
  structured value wins and the manual one is dropped (`buildQueryString`'s `seenKeys` guard)
  — traced with `ssl-mode=DISABLED` typed manually while the SSL toggle was also on; output
  kept only `ssl-mode=REQUIRED` from the toggle.
- `node --check js/app.js` passes.
