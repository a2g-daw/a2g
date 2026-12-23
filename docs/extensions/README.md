# Developing extensions for A2G

> **Status: in design. There is no extension API yet, and A2G cannot load extensions.**
> Nothing on this page can be used today unless it is listed under "What you can do today".
> The rest says what is planned. Names, shapes and even the plan may change.

## What an extension is to be

A2G builds the standards in and leaves the niches to extensions: personal workflows,
specialised editors, connections to other tools. An extension is to be able to

- add commands, with a place in the menus and a shortcut;
- add panels, editors and views, or replace the ones that come with A2G;
- read and edit the project through the same operations that the built-in interface uses,
  so that its edits can be undone like any other.

Two principles decide what the API will hold:

1. **A2G's own features use it too.** If something built in needs a capability, that
   capability becomes public.
2. **A feature that belongs in the core is not pushed out to an extension** because that
   would be easier. Extensions are not a way to fill gaps in A2G.

## What you can do today

These parts exist and work without an API:

| What | Where |
| --- | --- |
| Read, check and write projects from your own program | The `.a2g` format is plain JSON with a schema: [`packages/project-format`](../../packages/project-format) |
| Build A2G and change it | [CONTRIBUTING](../../CONTRIBUTING.md) |

A tool that edits a project file should check the result against the schema and keep to
the formatting rules in the format's README, so that the changes stay easy to compare.

## In design

| Part | State |
| --- | --- |
| `@a2g/extension-api`, the TypeScript API | In design. [The package](../../packages/extension-api) holds a description only |
| How an extension is packaged, installed and updated | Open |
| What an extension may do, and how the user allows it | Open |
| The MCP server and the command line, on the same operations | In design: [`tools/mcp-server`](../../tools/mcp-server), [`tools/cli`](../../tools/cli) |
| Versions of the API and what stays compatible | Open |

The API comes first. The first extension built on it is to be A2G's own agent chat, which
ships with the app.

## Chapters to come

Each is written when the part it is about works, and not before.

1. Your first extension
2. Commands, menus and shortcuts
3. Panels and editors
4. Reading and editing the project
5. Permissions
6. Testing and debugging
7. Packaging and publishing
8. API reference, generated from the types

## Taking part in the design

If there is something you would build, say what it needs: which part of the project it reads
or changes, and where it appears on the screen. Concrete cases shape the API more than
general wishes do. Specifications are discussed as described in
[CONTRIBUTING](../../CONTRIBUTING.md) and kept in [`openspec/`](../../openspec).
