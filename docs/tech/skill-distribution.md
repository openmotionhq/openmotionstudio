# Distribution of Studio workflows

Studio ships 15 commands, including video breakdown, recreation and motion extraction. The command registry and the raw Markdown imports in apps/desktop/src/main/agent/builtin-guides.ts are part of the application build. Release a new Studio version to update a command. Test the registry against the routing instructions in skills/oms/references/studio.md.

Story Shorts is available exclusively through the web playbook catalog as a .omp. Keep it out of the desktop and CLI built-in playbook directories. Publish the downloadable file and poster before updating the catalog checksum. The Discover list hides a catalog version already shipped locally.

The website retains the frozen legacy index and versioned downloads for older clients. New Studio builds never fetch that index. The separate CLI, npm and GitHub packages still support external coding agents. An npm release and an application release are independent.
