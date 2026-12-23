# Struna personal mode

`STRUNA_MODE=personal` is the default for existing owner-hosted installations. It reads an Obsidian guitar practice system and a local media library. Studio mode is the self-contained option described in the README.

| Variable | Default |
| --- | --- |
| `STRUNA_VAULT_ROOT` | `~/Vault` |
| `STRUNA_THREAD` | `001 Projects/Threads/Guitar` |
| `STRUNA_MEDIA_ROOT` | `~/Documents/Guitar` |
| `STRUNA_CALIBRE_RECEIPT` | None. A JSON list of books copied from Calibre (`calibre_id`, `dest`) |
| `STRUNA_CALIBRE_URL` | None. A Calibre-Web address; with a receipt, books link to their page there |

The thread contains the practice plan, progress ledger, materials, log template and logs. Practice starts the session named by that plan. The library indexes lesson videos, PDFs, ebooks and sheets; Guitar Pro tabs remain a separate browse-and-play collection. A scan reads the source files and writes its index to SQLite. It does not modify the source files.

Session logs are new files under the thread's `Practice/Logs/` folder. A repeated date gets another filename rather than replacing an existing log. Takes live under `STRUNA_MEDIA_ROOT/Recordings/`. The app does not commit vault changes.

The personal coach gets context for the current block, week, session, stage, fragment and tempo. It follows the vault's guitar-practice instructions. Writes are limited to the guitar thread; it cannot commit or push. Use scratch copies of the vault and media folders for tests that write logs, takes or coach notes.

The deployment templates in `deploy/` use an authenticated reverse proxy, a shared edge secret and a Unix socket. They hold placeholders for the host names, addresses, login and paths. They do not migrate a running installation. When updating an existing unit, keep its paths explicit until the corresponding socket, proxy and secret paths have been changed together and checked live.
