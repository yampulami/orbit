# Importing classes from Google Calendar

What is built: a "Google Calendar" button in the class schedule (Plans). It signs in with Google, reads the student's calendars in the browser, shows the weekly classes it found, and saves only the ones ticked. Nothing from Google is stored on our servers.

The button stays hidden until Orbit has a Google **client ID**. The client ID is public (it is not a password). Never create or paste a client secret; this does not use one.

## Steps (about 15 minutes)

1. Open <https://console.cloud.google.com>, sign in, and create a project named `Orbit`.
2. **Turn on the API:** APIs and Services, Library, search "Google Calendar API", Enable.
3. **Describe the app:** Google Auth Platform (also called "OAuth consent screen"), Get started.
   - App name `Orbit`, your email as the support and contact address.
   - Audience: **External**.
   - Under Branding add the home page `https://www.orbitcampus.org`, privacy policy `https://www.orbitcampus.org/privacy`, terms `https://www.orbitcampus.org/terms`, and the authorized domain `orbitcampus.org`.
4. **Permission:** Data Access, Add or remove scopes, add `https://www.googleapis.com/auth/calendar.readonly`, Save.
5. **Who can use it for now:** Audience, keep the app in **Testing**, and under Test users add your own Google address and each person who will try it (up to 100).
6. **Client ID:** Clients, Create client, type **Web application**, name `Orbit web`. Under "Authorized JavaScript origins" add:
   - `https://www.orbitcampus.org`
   - `https://orbitcampus.org`
   - `http://localhost:5175`

   Leave redirect URIs empty. Create, then copy the **Client ID** (it ends in `.apps.googleusercontent.com`).
7. **Give it to the website:** in Vercel, open the project, Settings, Environment Variables, add `VITE_GOOGLE_CLIENT_ID` with that value, then redeploy (Deployments, the latest one, Redeploy).
   For your own computer, add the same line to `web/.env.local`.

## While it is in Testing

- Only the people on the test user list can use it. Others see Google refuse.
- Google may show "Google hasn't verified this app". Test users choose Continue.

## Opening it to everyone

Reading calendars is a "sensitive" permission, so Google has to verify the app before the public can use it. You submit it from the same screen; they check the privacy policy, the domain and a short video of the import. It can take days to weeks. A school account (`@caldwell.edu`) may also be blocked by the school's IT settings until they allow the app, so try it with the school account early.
