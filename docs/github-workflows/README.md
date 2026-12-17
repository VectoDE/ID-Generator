<!--
SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
SPDX-License-Identifier: BSD-3-Clause
-->

# GitHub workflows (owner action required)

The current GitHub App installation has no `workflows` permission (verified: creating `.github/workflows/ci.yml` returns `403 Resource not accessible by integration`), so these workflow files are delivered here instead of under `.github/workflows/`.

Owner: either grant the app the Workflows permission, or move each `*.yml` in this folder to `.github/workflows/` (same filenames) in the GitHub web UI. Until then CI/security/issue-guard automation is **not active**.
