# Local asset deduplication implementation plan

**Goal:** Store identical bytes once on the self-hosted instance while retaining every existing asset ID, URL, ownership record, MIME type and card reference.

**Approved scope:** The user requested the fix after the read-only audit found 27 duplicate groups. Consolidate physical storage, without deleting referenced library entries or merging accounts. This is an implementation of that request; no additional approval or account changes are required.

**Architecture:** LocalDiskStorage installs completed writes through a persistent SHA-256 blob index and atomic hard links. A root-scoped mutation queue coordinates storage instances in this server process. Writes replace links rather than modifying shared bytes. The last object deletion/overwrite removes an otherwise unreferenced index link. S3 behavior is unchanged. Migrate existing images with the server stopped to exclude older code and separate-process writers.

**Constraints:** Preserve raw pixels and encoded bytes, IDs, object keys, metadata and permissions. Preserve unrelated dirty files. Do not inspect image content, invoke a model, or commit the shared checkout.

## Sequential tasks

- [x] Reproduce missing sharing with real filesystem tests for buffered/streamed/copied identical bytes, concurrent instances and restart. Cover separate MIME metadata, safe overwrites/deletions, failed streams and prefix deletion.
- [x] Add a focused content-file helper and integrate every local storage write/delete path. Keep internal blob files inaccessible as object keys and excluded from prefix traversal. Run storage and CDN/upload tests and the server build.
- [x] Add and exercise idempotent legacy-image enrollment preserving existing ETags and URLs. Audit storage/database state, stop the idle service, enroll existing images, verify exact hashes/metadata/ownership and restart the built server.
- [x] Exercise duplicate uploads through the live owner API, verify shared inodes and independent deletion, remove only test fixtures, and write an audit report with measured savings and any check limitations.

## Review focus

- Metadata differs between accounts even when bytes match.
- Concurrent writes cannot change a shared file in place or mismatch a key's metadata.
- Deleting a prefix cannot delete another account's data or the live blob index.
- Last-reference deletion frees indexed bytes; failed uploads leave no blobs.
- Maintenance is idempotent, preserves legacy metadata and does not race live writes.

## Verification

Use real temporary directories and the existing isolated server test runner. Compare SHA-256, inode identity, reads, ranges, ETags and per-key metadata. Check the server build and live HTTP health/uploads. Report pre-existing failures from broader checks without claiming the entire repository is green.

Completed: 87 focused checks passed; deployed, offline backfill and live API checks passed. Final audit found no redundant encoded image bytes. Test storage was also isolated after actual fixture leakage was detected, and only ten positively identified task-created fixtures were removed. Existing server typecheck failures are recorded in output/image-duplicates-2026-10-16/verification.txt.
