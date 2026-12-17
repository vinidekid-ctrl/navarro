# NAVARRO shared domain

This folder defines the canonical, backend-independent data contract for the integrated NAVARRO workspace.

## Architectural decisions

- **Local-first:** the browser's IndexedDB is the planned primary store. No account, paid database, or network connection is required to create and keep local materials.
- **Portable by default:** the versioned backup format is a single JSON package with the workspace snapshot and embedded binary assets (base64). A later ZIP container may be introduced for large libraries without changing the domain model.
- **Editors stay modular:** CifraLab and Rider keep their own content payloads and editor logic. The shared model stores each editor payload intact inside a typed material envelope.
- **Collections are not projects:** old CifraLab folders migrate as collections. Project membership and collection membership are separate many-to-many links.
- **No destructive migration:** migration adapters are pure functions. They do not delete, overwrite, or mutate the legacy localStorage data.
- **No invented relationships:** legacy RiderState imports as a Rider material without silently creating a band, project, show, or collection.

## Canonical entities

- `MaterialRecord`: song, chord voicing, tablature, note, document, repertoire, formation, presentation, Rider, equipment set, or other module-owned content.
- `CollectionRecord`: flexible user-defined grouping; one material may belong to many collections.
- `ProjectRecord`: a real work context such as a band, show, recording, or practice project.
- `WorkspaceLink`: explicit many-to-many relationship between materials, collections, and projects.
- `TrashEntry`: soft-deletion record that retains previous links for restoration.
- `AssetReference`: portable attachment metadata and a relative package path.
- `ConflictRecord`: reserved structure for preserving concurrent versions if cross-device sync is introduced.

All entities use stable IDs and ISO-8601 timestamps. Materials carry a revision counter and retain the original editor payload as JSON.

## Legacy migration

`migrateCifraLabWorkspace` converts current CifraLab folders, chords, and tablatures into collections, materials, and links. Original chord/tablature objects are retained intact in `content.payload`.

`migrateRiderState` wraps the complete current RiderState as a `rider` material. It does not create an associated project.


## Backup format

`createWorkspaceBackup` and `parseWorkspaceBackup` implement a versioned, single-file JSON backup. Attached files are embedded and checked with SHA-256 on export/import. The parser rejects unsupported versions, incomplete file inventories, unsafe package paths, broken references, and checksum mismatches.

For very large binary libraries, measure memory use before adopting this base64 container as the final UX. The domain contract is independent of the physical archive container.

## Current scope and next implementation steps

The shared contract, pure legacy adapters, backup serialization/verification, and automated tests are in place. The CifraLab global Library now reads/writes the shared snapshot in IndexedDB, while the existing editors retain their localStorage persistence during this transition. The Library synchronizes current CifraLab records into the shared model without physically deleting legacy materials.

Next:
1. Implement a transactional IndexedDB repository for snapshots and binary assets.
2. Add a one-time, non-destructive import flow from the existing CifraLab and Rider localStorage keys.
3. Expose a review/confirm screen showing exactly what will be imported; retain legacy data until restore/export has been verified.
4. Adapt the integrated Library UI to query the shared model.
5. Consider cross-device synchronization only as a separate, optional architecture after the local-first workflow is stable.
