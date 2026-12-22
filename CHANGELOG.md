# Changelog

## [1.1.1](https://github.com/gorbdan-code/ai-for-developers-project-387/compare/v1.1.0...v1.1.1) (2026-12-22)


### Bug Fixes

* **ci:** keep the OSV scan report out of commits ([#30](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/30)) ([1b6dd8b](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/1b6dd8b4bbf0cfc0f048a0496f67c6e58f297e60))

## [1.1.0](https://github.com/gorbdan-code/ai-for-developers-project-387/compare/v1.0.0...v1.1.0) (2026-12-22)


### Features

* **ci:** allow running CI manually on a bot-pushed branch ([#25](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/25)) ([#27](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/27)) ([505b66a](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/505b66a508f8ee99a653638e7f81aa462c3bd303))
* **ci:** automatic triage of incoming issues ([#7](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/7)) ([#8](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/8)) ([5923a81](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/5923a81a8ccfbdde3531cf51f73e946125d48ad8))
* **ci:** install project skills on the agent runner and document the workflow ([#1](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/1)) ([9768384](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/9768384b4a46b8088bd441a9ac4677c536439e93))
* **ci:** limit agent runs per pull request ([#9](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/9)) ([3c25c52](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/3c25c527d59e7caed6b2ae724809229aacbf0ae4))
* **ci:** limit agent runs per pull request ([#9](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/9)) ([#10](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/10)) ([756da37](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/756da376610f27c5ae20a0252a161c66568730f7))
* **ci:** run CI on pull requests so bot-pushed branches get required checks ([#28](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/28)) ([#29](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/29)) ([0ecc246](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/0ecc2468784f1e3bb278ef94453f5fd4eae5998a))
* **frontend:** duration and interval on booking result screen ([#14](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/14), [#15](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/15), [#16](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/16)) ([#21](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/21)) ([9126ac6](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/9126ac65d42a35b23c29bfd8dc55a26d91f8f15c))
* **frontend:** green theme primary color ([#5](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/5)) ([#6](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/6)) ([edf33cc](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/edf33cc7ecbcc8f0a5144454ad8af6b5a1a18f32))


### Bug Fixes

* **ci:** decode a JSON-string answer before publishing triage and review comments ([#19](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/19)) ([#20](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/20)) ([f37c1c1](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/f37c1c1dc2ab6296e3c56f3b5c2feb23728384b1))
* **ci:** detect a cancelled job with a dedicated step ([#9](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/9)) ([b0ca53a](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/b0ca53a3455ccc49d962cdd23db2f3d19c4600fd))
* **ci:** drop the cancelled() context from the report step ([#9](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/9)) ([2d8d9ac](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/2d8d9acaaabe675abdcb67db63200cafcf54ff5e))
* **ci:** harden the run budget after the review findings ([#9](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/9)) ([7e5bbca](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/7e5bbcad1f40fe5eca7d631bf63e714093e8addd))
* **ci:** print the audit agent answer as raw text ([#22](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/22)) ([#26](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/26)) ([7f7cb5a](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/7f7cb5a3ee238a01a8e34bad62b87466237fa368))
* **ci:** publish the budget report without checkout and count re-run attempts ([#9](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/9)) ([d06d0a4](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/d06d0a48f9412ae43dace70a0dafa612b036fc36))
* **ci:** report a cancelled run at any step and narrow the timeout claim ([#9](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/9)) ([e0fc108](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/e0fc108183a0f7d035f2eaeef8d50fd24c6d17d7))
* exclude release-please generated files from formatting ([#23](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/23)) ([#24](https://github.com/gorbdan-code/ai-for-developers-project-387/issues/24)) ([34a5ae9](https://github.com/gorbdan-code/ai-for-developers-project-387/commit/34a5ae9607e8827536e7210dbbd5f86a199a1dc4))

## 1.0.0 (2026-12-17)

### Features

- add Render MCP server config ([#36](https://github.com/gorbdan-code/ai-for-developers-project-386/issues/36)) ([3be5936](https://github.com/gorbdan-code/ai-for-developers-project-386/commit/3be5936096c18cbf759bed6be041e4160d066eea))
- **backend:** serve built frontend from FRONTEND_DIST_DIR ([#35](https://github.com/gorbdan-code/ai-for-developers-project-386/issues/35)) ([6214a6d](https://github.com/gorbdan-code/ai-for-developers-project-386/commit/6214a6d319204a91ee973cf7de651f275e5c77ca))
- bootstrap release changelog ([#29](https://github.com/gorbdan-code/ai-for-developers-project-386/issues/29)) ([d70e18a](https://github.com/gorbdan-code/ai-for-developers-project-386/commit/d70e18a7c4e9f7a482bcac3e780b96d9dd44ad51))
- **docker:** production image, dev stage target and CI job ([#35](https://github.com/gorbdan-code/ai-for-developers-project-386/issues/35)) ([377f0a4](https://github.com/gorbdan-code/ai-for-developers-project-386/commit/377f0a4202eccb5733bc17150f120103ceac0904))

### Bug Fixes

- **mcp:** authenticate Render MCP server with an API key from the environment ([#36](https://github.com/gorbdan-code/ai-for-developers-project-386/issues/36)) ([7886229](https://github.com/gorbdan-code/ai-for-developers-project-386/commit/7886229ce059c2b078cc649f5d74c23f52540de5))
- **mcp:** read the Render API key from a file outside the repository ([#36](https://github.com/gorbdan-code/ai-for-developers-project-386/issues/36)) ([e605bc8](https://github.com/gorbdan-code/ai-for-developers-project-386/commit/e605bc8608f3a68e759f8f188f854321d6c29381))
