# Marea Privacy Policy

**Last updated:** December 22, 2026

This policy explains what personal data we process in Marea, why, who we share it with, how long we keep it and how to exercise your rights. It applies to the app available at [marea.flufyy.workers.dev](https://marea.flufyy.workers.dev).

## 1. Data controller

The controller is the owner of the Marea project ("Marea", "we", "us"), an independent project. For any privacy question you can contact us on the [official Discord](https://discord.gg/7XbMwPkvQ8) or by opening an inquiry in the [GitHub repository](https://github.com/flufyy-ao-909/marea-music/issues). If your request includes personal data, write to us on the official Discord and we will point you to a private channel if needed.

## 2. Data we process

**Account and sign-in**

- Email address, password (stored as a hash in Supabase Auth; Marea never sees it in plain text), user ID and sign-up date.
- If you sign in with Discord: the identifier, name, email and avatar that provider gives us.
- Date and version of the Terms and the Privacy Policy that you accept when creating your account or before using the app.
- If you verify your age to use social features: country, date of birth and date of verification. We do not ask for identity documents, selfies or biometric data.
- Session tokens stored in your browser's local storage.

**Profile**

- Display name, `@username`, status, bio, colors, avatar, cover and frames or tags. Your public profile (name, username, avatar, cover, bio, status, public playlists and social activity you choose to share) is visible to other people.

**Music and library**

- Likes, saved or hidden songs and items, playlists and their tracks, saved collections and artists, playback preferences and music taste. When social features are active, playlists marked as public or shared are visible to the people you select.
- Community uploads include the audio, cover and metadata you choose to publish.
- Listening history, queue and player settings are stored on your device and are not sent to our servers.

**Social features**

- Posts, feed likes, stories (visible for 24 hours), direct messages and their content, followers and people you follow, invites and missions, and Discord verification (your Discord ID and username when you choose to link it).

**Technical data**

- IP address, date and time, browser type, requested URL and similar data that Cloudflare logs when serving the app and the audio API, for security and to operate the Service.
- Track identifiers used to resolve audio and the AAC audio are kept in a shared Cloudflare cache (KV) for all users; that cache is not linked to your account.

**We do not process** health data, biometrics, precise geolocation or payment data. We do not show personalized advertising. If we ever request additional data, we will tell you beforehand.

## 3. Purposes and legal bases

- **Providing the Service** (account, library, playback, playlists and social features): performance of a contract (Art. 6(1)(b) GDPR).
- **Security, abuse prevention and moderation**: legitimate interests (Art. 6(1)(f) GDPR).
- **Complying with legal obligations** and responding to requests from authorities: legal obligation (Art. 6(1)(c) GDPR).
- **Communicating with you and notifying you of changes**: legitimate interests or performance of a contract.
- Where the law requires your consent (for example, for minors or optional communications), we will ask before processing the data; you can withdraw it at any time.

We do not use your data for advertising profiling and we do not sell it.

## 4. Cookies and local storage

We do not use advertising cookies, third-party analytics or social media pixels. We use browser local storage and strictly necessary technical cookies to keep your session (Supabase Auth), remember the language and interface preferences, local history and PWA state. Because they are technical only, no consent banner is shown. If analytics or marketing cookies are added in the future, prior consent will be requested.

## 5. Minors

Marea's music can be used at any age. Only social features are limited by the minimum age set by each country's law; see the [Age Policy](/age). If you are a parent or legal guardian, you can request access, rectification or deletion of the data of a minor in your care on the official Discord. We do not knowingly collect data from minors where the law requires parental consent without having it; if we detect such an account, we will restrict or delete it.

## 6. Who we share data with

We share only what is needed with providers that serve us:

- **Supabase**: authentication, database, image and audio storage, and realtime sync. It stores your account, profile, library and social activity.
- **Cloudflare**: app hosting (Workers), content delivery network, audio cache (KV), Browser Run for audio resolution and the resolution broker. It receives technical requests from your browser.
- **YouTube and Google**: when you search for or play music, the app queries their services (innertube, search and metadata); your browser may load resources from `ytimg.com` and `youtube.com`/`music.youtube.com`. Lyrics you translate are sent to Google's translation service.
- **Lyrics and catalog providers**: LRCLIB, LRCMux and lyrics.ovh (lyrics) and Deezer (search and discovery) receive technical queries from the app (for example, the track title or identifier). Spotify, SoundCloud and Apple Music/iTunes are used if you import or open a link from those platforms.
- **Discord**: if you sign in with Discord, join the community or use verification, Discord receives your Discord account data. The community server has its own rules and privacy policy.

Some of these providers are outside the European Economic Area (for example, in the United States). Transfers rely on the safeguards those providers publish, such as standard contractual clauses or applicable adequacy frameworks. You can ask us for information about them on the official Discord.

## 7. Retention

- **Account, profile and library**: while your account is active. If you request deletion, we will delete your data except what the law requires us to keep.
- **Stories**: shown for 24 hours and no longer visible afterwards; deleted in routine cleanups.
- **Posts, messages and playlists**: until you delete them or delete your account, without prejudice to temporary backups.
- **Community uploads**: until you remove them or they are deleted for moderation or account closure.
- **Audio cache**: kept while the audio is valid or until purged for non-use or expiry.
- **Technical logs**: for the period set by Cloudflare's and the providers' policies, for security and diagnostics.
- **Rights requests**: for as long as needed to handle them and document compliance.

## 8. Your rights

You can exercise your rights of access, rectification, erasure, objection, restriction of processing, portability and withdrawal of consent at any time, as well as the right not to be subject to automated decisions. Write to us on the [official Discord](https://discord.gg/7XbMwPkvQ8) with your `@username` or your account email; we may ask for reasonable identity verification. You can also lodge a complaint with the data protection authority in your country (in Spain, the [Spanish Data Protection Agency](https://www.aepd.es)).

If you want to delete your account, say so in the request. We will delete your account and associated data, including your posts, stories, messages and files, except for legal or security obligations.

## 9. Security

We apply reasonable technical and organizational measures: encryption in transit (HTTPS), per-user data isolation with Row Level Security in Supabase, buckets and secrets managed by our providers, and restricted administrative access. No system is infallible; if you find a security issue, tell us on the official Discord.

## 10. Links to other sites

The app contains links to third-party sites and services (for example, Discord, GitHub or YouTube). We are not responsible for their privacy practices; review their policies before using those services.

## 11. Changes to this policy

We may update this policy to reflect changes to the app or the law. The "Last updated" date shows the current version. If the change is substantial, we will announce it in the app or the changelog. If you keep using Marea after it takes effect, you accept the updated policy.

## 12. Contact

For any privacy question, write to the Marea team on the [official Discord](https://discord.gg/7XbMwPkvQ8) or visit the [project repository](https://github.com/flufyy-ao-909/marea-music).
