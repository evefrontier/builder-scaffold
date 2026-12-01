# Contributing to Builder Scaffold

Thanks for your interest in contributing. This project is open source and we welcome contributions from the community.

## Ways to contribute

- **Help others** — Answer questions and share solutions in [Discord](https://discord.com/invite/evefrontier).
- **Report bugs or suggest features** — Open an issue (see below).
- **Code and docs** — Submit a pull request (see below).

## Opening an issue

[Open an issue](https://github.com/evefrontier/builder-scaffold/issues) to report a bug or suggest a feature.

- **Search first** — Check open and closed issues; add a comment to an existing one if it fits.
- **Bug reports** — Include steps to reproduce, expected vs actual behaviour, and your environment (Docker vs host, network).
- **Feature requests** — Describe the use case and why it would help builders. Clear use cases help us prioritise.

## Submitting a pull request

1. **Fork** the repo and create a branch from `main`.
2. **Discuss first** — For anything beyond typos or trivial fixes, open an issue or feature request so we can align before you invest time.
3. **Keep PRs focused** — Prefer several small PRs over one large one. Aim for a single logical change (e.g. one new extension example, or one QoL improvement). Smaller PRs are easier to review and merge.
4. **Run checks** — Run the linter and any tests (see repo docs or `package.json` scripts) before submitting.
5. **Write a clear description** — When opening the PR, describe what you changed, why you changed it, and how you tested it (including any relevant environment details).

## Code and documentation guidelines

**General** — Match the style and patterns of the code you're changing. Update the relevant README, tutorial and reference docs when you add or change behaviour. Run each example's checks before submitting: `pnpm typecheck`, `pnpm lint`, `pnpm all`, and `pnpm move:test` or `pnpm test` where the example has them.

**By folder:**

- **Examples** (`examples/`) — Each example has a `README.md` (the short version) and a `TUTORIAL.md` (the full walkthrough), and runs on the shared local network in `examples/`. Tutorials quote the code, so when you change quoted code, update the tutorial to match. Each example's `pnpm all` should check its own results, including what must be refused.
  - **Move code:** follow [Sui Move conventions](https://docs.sui.io/concepts/sui-move-concepts/conventions) and the [Move code quality checklist](https://move-book.com/guides/code-quality-checklist). For design context, see [evefrontier/world-contracts](https://github.com/evefrontier/world-contracts) and its ADRs.
- **Reference docs** (`docs/`) — Each page names the world-contracts snapshot it describes. Check names and signatures against that snapshot.
- **dApps** (`dapps/` and the examples' dApps) — React, TypeScript and Vite, with `@mysten/dapp-kit-react` for the wallet.
- **zkLogin** (`zklogin/`) — The zkLogin CLI is for OAuth-based signing. Keep the CLI flow and usage clear; document any new config (e.g. env vars, OAuth settings) in the zklogin readme.
- **Config** — Document new settings next to where they're read, such as `examples/world.env`, and in the relevant README.

## License and conduct

By contributing, you agree that your contributions will be licensed under the same terms as the project. We expect respectful, constructive behaviour; see the repository’s code of conduct if one is linked in the README or repo root.
