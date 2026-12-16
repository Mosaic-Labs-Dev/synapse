# @synapse/ui

Shared presentation for Vanilla, following [ADR-0064](../../docs/decisions/0064-share-everything-thin-platform-adapters.md).
Import components from `@synapse/ui` in a host adapter. Keep platform APIs, data loading and storage out of this package.

The first component, `statusSummary`, takes counts for map items, links, queued questions and tunables.
The development page and the MCP status tool display the same text.
The [widget](https://github.com/Mosaic-Labs-Dev/vanilla/issues/129), [desktop shell](https://github.com/Mosaic-Labs-Dev/vanilla/issues/125)
and [theme tokens](https://github.com/Mosaic-Labs-Dev/vanilla/issues/116) are separate work.

Run `npm ci` at the repository root to link the workspace. Run `npm run build -w @synapse/ui`
to compile the package and `npm test -- packages/ui/test` to test the component.
