# Campus ERP · Orbit preview

Based on 6236c49. Keep the existing Supabase project configuration. No migration or additional database writes are needed to install this upgrade. Use Node 22 or 24 and the existing npm scripts. Use a separate staging database for end-to-end write tests.

## Rendering

The welcome route pins one canvas using CSS. ScrollTrigger reads the measured section offsets on scroll and refresh. Lenis uses the GSAP ticker on fine pointers only. The scene uses procedural Three.js geometry, Drei RoundedBox and a transparent ThreeUI dot field. Signed-in pages use a small route-specific scene with native scrolling. Desktop login loads Vanta NET after the form has rendered. Reduced motion, data saver and offline mode skip the canvas at startup. Workbox precaches the application shell without optional 3D modules.

## Dependencies and attribution

- React 18 with Three.js 0.170, React Three Fiber 8 and Drei 9. MIT. Only the RoundedBox helper is imported from Drei.
- ThreeUI Community at 68802d5, dot-matrix shader. See THREEUI-LICENSE.txt. No premium packages or external 3D models.
- React Bits GradientText linear variant adapted to CSS. See REACT-BITS-LICENSE.md for MIT with Commons Clause. Use as part of this app.
- Lenis and Vanta NET are MIT. GSAP ScrollTrigger is used under the [GSAP Standard License](https://gsap.com/standard-license/).

## Operational changes

- Role and college membership must match the signed-in Supabase profile. The app does not grant access from a saved display profile alone. Each account gets its own React Query client and notification state.
- New attendance drafts include the teacher and ordered roster. Legacy drafts lack an owner and are not loaded automatically. Submit any pending legacy work before rollout.
- The AI assistant defaults to the local engine. Cloud provider settings are tab and account scoped. Existing VITE provider keys and unscoped local settings are ignored. Never put private keys into a Vite client bundle. Use a server function for institution-managed providers. Review institutional consent before sending academic context to any external provider.
- No changes to grading, rank or attendance business rules. Check the official CGPA definition and treatment of leave before relying on projections.
- The new worker has no runtime response cache. Let an installed PWA update and reopen it before testing account changes.

## Release checks

Check signed-in profiles, both login modes, new and existing student sections, teacher subject assignment, attendance corrections, leave, imports, notifications, AI and tenant boundaries on a staging database. Confirm install, upgrades, offline navigation and performance on representative mobile hardware. Do not promote this preview until those checks are complete.
