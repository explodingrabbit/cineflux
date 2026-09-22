# Privacy Policy

_Last updated: 22 September 2026_

This Privacy Policy explains what data Cineflux ("the Service") collects and how it's used. Cineflux is a personal portfolio project operated by Ben Cotton ("I", "me"), based in Melbourne, Australia.

## 1. What I collect

**Account data**
- Basic profile info from your Google account (name, email, profile picture), used to sign you in.
- Managed via AWS Cognito.

**Watchlist data**
- Films you add to your watchlist, stored against your account (AWS DynamoDB) so it syncs across sessions.

**Local browsing history**
- Recently viewed films are stored locally in your browser (localStorage), not sent to a server, and stay on your device.

**Usage / diagnostic data**
- Basic application logs (e.g. errors, API timing) via AWS CloudWatch, used only for debugging and cost monitoring. These aren't linked to your identity beyond what's technically necessary.

## 2. Third parties I use

- **AWS (Amazon Web Services)** — hosting, authentication (Cognito), database (DynamoDB), and logging (CloudWatch).
- **TMDB (The Movie Database)** — film metadata. Your searches and interactions may be sent to TMDB's API to retrieve film data.
- **OpenAI** — used to generate certain suggestion groups (e.g. film "Lineage" connections). Relevant film titles/context are sent to OpenAI's API to generate these; your personal account details are not sent to OpenAI.
- **Google** — Google Sign-In provides basic profile info to authenticate you.

I don't currently send any emails from the Service.

Each of these providers has its own privacy practices governing how they handle data they receive.

## 3. What I don't do

- I don't sell your data.
- I don't show ads or use your data for advertising.
- I don't share your data with third parties beyond the service providers listed above, which are necessary to run the Service.

## 4. Data retention

- Account and watchlist data is kept while your account is active.
- You can request deletion of your account and associated data at any time (see Contact below).

## 5. Your rights

Depending on where you live, you may have rights to access, correct, or delete your personal data. To exercise these, get in touch directly.

## 6. Children

Cineflux isn't directed at children, and I don't knowingly collect data from anyone under 16.

## 7. Changes to this policy

I may update this Privacy Policy from time to time. Material changes will be reflected here with an updated date.

## 8. Contact

Questions about this Privacy Policy, or requests to access/delete your data: me@bencotton.net
