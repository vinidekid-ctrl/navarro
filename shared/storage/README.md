# NAVARRO local storage

`IndexedDbWorkspaceStore` is the first local persistence adapter for the shared workspace model.

## Stores

- `workspaces`: one validated canonical workspace snapshot.
- `assets`: binary attachments as Blobs, keyed by stable asset ID.

All writes are transactional. A workspace snapshot is validated before it is saved. Backup restore replaces the snapshot and its complete asset inventory in one IndexedDB transaction.

## Legacy migration

`migrateLegacyBrowserStorage` reads the existing CifraLab key (`cifralab_workspace_v1`) and Rider key (`tecnica_rider_app_state_v2`). It is one-time: if the new workspace already exists, it does nothing.

The migration:
- Converts CifraLab folders into collections and chord/tablature records into materials.
- Wraps the complete RiderState as a Rider material.
- Does not create projects or associations that did not exist in the source.
- Never deletes or rewrites either legacy localStorage key.
- Reports malformed legacy data as warnings and preserves the original value.


## Backup and restore

The store exports/imports the versioned single-file JSON backup defined in `shared/domain/backup.ts`. Attachments are embedded with SHA-256 integrity checks. A restore is transactional and replaces the full asset inventory to match the snapshot.

## Current boundary

This module does not implement cloud synchronization, user accounts, live collaboration, or cross-device conflict resolution. Those features must remain optional adapters and must not compromise local editing or portability.
