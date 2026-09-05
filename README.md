# DB Connection String Builder Pro

[![CI](https://github.com/kasapdev/db-connection-string-builder-pro/actions/workflows/ci.yml/badge.svg)](https://github.com/kasapdev/db-connection-string-builder-pro/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) ![Vanilla JS](https://img.shields.io/badge/Vanilla-JS-F7DF1E?logo=javascript&logoColor=black)

Build and parse MySQL, PostgreSQL, MongoDB and Redis connection strings with correct URI syntax and safe URL-encoding — entirely offline.

> A backend developer's connection-string cheat sheet made interactive. Fill in host, port, credentials and extra params to get a correct, properly-encoded URI for four drivers — or paste an existing string to instantly decompose it back into its parts. Nothing you type ever leaves your browser.

## Overview

DB Connection String Builder Pro is part of the **Web Utility Suite**. It runs entirely client-side with no build step, no frameworks, and no network calls — open `index.html` from disk and it works. Switch between MySQL, PostgreSQL, MongoDB and Redis tabs, fill in the form, and get a live, correctly-formatted connection string with the password masked by default. Paste a real connection string into reverse mode and it detects the driver and repopulates every field.

## Features

- **Four drivers, real URI formats**: `mysql://`, `postgresql://` (with the `postgres://` alias), `mongodb://` (with `mongodb+srv://` DNS-seedlist mode), and `redis://` (with `rediss://` for TLS) — each with its correct default port.
- **Correct URL-encoding** — usernames and passwords are run through `encodeURIComponent`, while the structural `:` and `@` separators are left untouched.
- **JDBC form** for MySQL — optionally emits the `jdbc:mysql://host:port/db?user=...&password=...` form used by Java database drivers.
- **Reverse mode** — paste any supported connection string (including `jdbc:mysql://…`) and it parses host, port, database, username, password and query parameters back into the form, auto-detecting the driver and any scheme variant (`postgres`, `mongodb+srv`, `rediss`).
- **Password masking** — the generated string masks the password by default; a reveal toggle shows it, and Copy always copies the real, unmasked value.
- **Extra parameters** — a simple `key=value`-per-line box becomes a properly-encoded query string.
- **Privacy-first persistence** — non-sensitive fields are restored on your next visit via `localStorage`; passwords are never persisted.
- **Dark & light themes**, fully responsive down to 360px, accessible, and keyboard-driven.
- **100% client-side** — there are no network calls anywhere in this tool. Safe to use with real credentials on your own machine.

## Installation

No dependencies, no build step.

```bash
git clone https://github.com/kasapdev/db-connection-string-builder-pro.git
cd db-connection-string-builder-pro
```

Then simply open `index.html` in any modern browser (double-click it, or `file://` it). That's it.

## Usage

1. Pick a driver tab: **MySQL**, **PostgreSQL**, **MongoDB**, or **Redis**.
2. Fill in host, port, database (or DB index for Redis), username, password, and any extra parameters.
3. Toggle driver-specific options as needed — JDBC form for MySQL, the `postgres://` alias, `mongodb+srv://`, or `rediss://` for TLS.
4. Copy the generated connection string with the **Copy connection string** button — it always copies the real, unmasked value.
5. To reverse-engineer an existing string, paste it into the **Reverse mode** field and click **Parse** (or press <kbd>Ctrl/⌘</kbd>+<kbd>Enter</kbd> while focused there).

## Keyboard Shortcuts

| Action                              | Shortcut                       |
| ------------------------------------ | ------------------------------- |
| Parse pasted string (reverse field) | <kbd>Ctrl/⌘</kbd> + <kbd>Enter</kbd> |
| Show shortcuts help                  | <kbd>?</kbd>                    |
| Close dialog                         | <kbd>Esc</kbd>                  |

## Screenshots

> _Screenshots coming soon._

## Roadmap

- [ ] Multi-host support for MongoDB replica set strings
- [ ] SQLite / SQL Server / Oracle connection string formats
- [ ] .env file export (`DB_HOST=`, `DB_PORT=`, …) alongside the URI
- [ ] Connection string strength/sanity linting (missing password, default ports, etc.)

## License

MIT Licensed. Part of the [Web Utility Suite](https://github.com/kasapdev/web-utility-suite).

---

## Part of the kasapdev Tools Suite

One of 45+ zero-dependency vanilla JS tools, all free and open source — [see the full list](https://github.com/kasapdev/kasapdev).
