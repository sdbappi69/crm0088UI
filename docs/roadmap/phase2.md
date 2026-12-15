# Phase 2 roadmap

Items planned after the Phase 1 go-live. Each item says which side has work: backend (crm0088API), frontend
(crm0088UI) or both.

## Self-service signup (SaaS)

Needs: backend and frontend.

Today a new firm is set up by hand. The sign-in page links to `/signup`, a placeholder that says self-signup is
coming soon and offers a "Contact us" mail link (`VITE_CONTACT_EMAIL`). Phase 2 replaces it with real signup:

- **Firm self-registration**: a public form for the firm name, the owner's name and email, the country and state,
  and the practice type.
- **Email verification**: a time-limited, single-use link. The firm stays inactive until the link is used.
- **First FIRM_OWNER**: the verified person becomes the firm's first user with the FIRM_OWNER role, and is signed in
  through the identity provider (Microsoft Entra External ID self-service sign-up user flow).
- **Tenant provisioning**: create the firm with the default roles and permissions, the default terminology preset
  (tax practice), folder templates, service types and the default branding. Provisioning is idempotent so a retry
  never creates a second firm.
- **Trial and plan limits**: a trial period, seats, storage and e-signature limits per plan, enforced on the backend
  and shown in Settings. A clear state for an expired trial (read-only, export still allowed).
- **Abuse protection**: rate limits per IP and per email on signup and verification, a captcha (a free, privacy
  friendly one), disposable email domain checks and an audit record of each attempt.
- **Terms acceptance record**: the accepted Terms of Service and Privacy Policy versions, with the time, the person
  and the IP, stored per firm and shown to platform administrators.

Frontend: the signup and verification pages (on the glass layer, like sign-in), trial banners, plan limits in
Settings, and the platform view of new firms. Backend: the signup and verification endpoints, provisioning, plan
enforcement, rate limits, captcha verification and the terms record.
