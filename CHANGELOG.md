# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [1.0.1] - 2026-09-06

### Fixed

- Driver tab list (`role="tablist"`/`role="tab"` for MySQL/PostgreSQL/MongoDB/Redis) had no
  keyboard support beyond a plain click — it declared an ARIA tabs widget but arrow keys did
  nothing, contradicting the README's claim that the tool is "accessible, and keyboard-driven".
  Added the standard WAI-ARIA tabs keyboard pattern: `Left`/`Right`/`Up`/`Down` move between
  drivers and `Home`/`End` jump to the first/last one, with a proper roving `tabindex` (only the
  active tab is a `Tab` stop, matching `aria-selected`).
