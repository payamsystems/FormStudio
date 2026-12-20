# ADR-0002: Accountless, Local-First Product Model

- **Status:** Accepted for the initial product architecture
- **Date:** 2026-12-21
- **Decision owners:** FormStudio product direction

## Context

FormStudio is intended to behave like a traditional productivity application (for example, a document editor), not an account-centric online service. Requiring registration, a username, a password, or a permanent network connection would add friction and make core workflows depend on infrastructure outside the user's control.

The product targets both desktop applications and a browser-based PWA. Their local storage capabilities and lifecycle differ, so the product must make data ownership, portability, and recovery explicit.

## Decision

The initial FormStudio product is **accountless and local-first by default**:

1. No mandatory user account, username, password, sign-up, or login flow.
2. No core feature may require authentication, a remote identity provider, or an always-on network connection.
3. User workspaces and their data are stored locally on the device:
   - Desktop: managed application data directory, with SQLite as the leading database candidate.
   - PWA: browser-managed storage, with IndexedDB as the leading database candidate.
4. A workspace is a local organizational boundary for templates, records, documents, contacts, assets, and preferences. It is not an online user account.
5. Workspace and entity identifiers are generated locally and remain stable without a server. They must be suitable for future optional synchronization.
6. Backup, restore, and portable export are first-class product capabilities, not afterthoughts.
7. Cloud synchronization, online sharing, team collaboration, and remote services may be added later only as optional capabilities. They must not turn account creation or connectivity into prerequisites for local use.
8. Any future remote service must define its own explicit identity and security boundary without retroactively making local workspaces dependent on an account.

## Platform behavior

### Desktop

The application opens directly into the last-used local workspace (or a first-run workspace creation flow). Local data is stored in an application-managed location and protected using operating-system facilities where appropriate.

### PWA

The application opens directly into its local browser workspace. The UI must clearly explain that browser data is scoped to the browser profile/device and can be lost through browser data clearing or profile removal. Provide visible backup/export and restore/import paths, and communicate storage availability/quota failures.

### Multiple workspaces and devices

Users may create multiple independent local workspaces, for example personal, business, or shop workspaces. Moving a workspace between devices is done through a documented backup/export and restore/import workflow in the initial product. Automatic multi-device synchronization is explicitly out of scope for the initial release.

## First-run and workspace entry experience

The first-run experience must preserve the accountless model and avoid a login-shaped onboarding flow.

- On first launch, show a concise welcome screen explaining that data is stored locally on the current device/browser profile.
- The primary action is **Create workspace and start**. A suggested editable name such as “My Workspace” may be prefilled, but workspace creation must not require an email address, username, password, or network connection.
- After creation, open the workspace directly into the product. Do not add a separate account-registration or profile-creation step.
- On later launches, reopen the last-used local workspace. If multiple workspaces exist, provide a simple workspace switcher and a way to create another workspace.
- Make **Open/restore an existing workspace** discoverable from the first-run experience, without making import a prerequisite for creating a new workspace.
- Explain PWA browser-profile/device scope and the risk of browser data clearing before users begin relying on the workspace. Keep backup/export and restore/import reachable from the workspace, not hidden in an account settings area.
- If workspace creation or storage initialization fails, show an actionable error and do not silently continue with an ephemeral or unsaved workspace.

Acceptance criteria for the first usable implementation:
1. A fresh install reaches workspace creation without any login, registration, credentials, or network request.
2. Creating a workspace persists it and opens the main application.
3. Restarting the app reopens the last-used workspace.
4. A user can create and switch between at least two local workspaces.
5. A user can reach restore/import from the welcome flow and backup/export from within a workspace.
6. PWA storage limitations and backup responsibility are explained in plain language.

## Security and privacy implications

- Accountless does not mean unprotected: local access relies on the operating-system/browser profile boundary, and optional workspace-level encryption may be evaluated separately.
- Do not invent an in-app password/login system merely to imitate server authentication.
- Sensitive local data, backup files, imported packages, and attachments still require threat modeling, validation, and secure handling.
- A future optional cloud-sync service will require a separate ADR covering authentication, authorization, encryption, conflict handling, retention, and account recovery.
- The product must not imply that local data is automatically backed up or recoverable after device/browser loss.

## Consequences

### Benefits

- Immediate use with minimal friction.
- Offline operation and reduced dependence on external services.
- Clear local ownership and simpler initial deployment.
- Lower operational burden for the initial release.

### Trade-offs

- No built-in cross-device synchronization or team collaboration initially.
- Users are responsible for keeping backups current.
- PWA data is more exposed to browser-profile lifecycle and quota constraints than desktop-managed storage.

## Implementation boundaries

This ADR establishes product and architecture requirements. It does **not** claim that workspace management, backup/restore, encryption, sync, or any application UI has been implemented. Those capabilities must be delivered and tested through their respective roadmap work.

## Related architecture

- [Architecture](../ARCHITECTURE.md)
- [Data model](../DATA_MODEL.md)
- [Security model](../SECURITY_MODEL.md)
