# Automatic Facebook gallery updates

The gallery sync runs every six hours and can also be started from the
repository's **Actions → Sync Facebook gallery → Run workflow** page. Each run
keeps the 24 newest uploaded photos from the SYN Facebook Page at the beginning
of both language galleries. Older gallery photos remain below them.

## Enable the sync

1. Create or use a Meta app with access to the SYN Facebook Page.
2. Generate a **Page access token** with the `pages_read_engagement` and
   `pages_show_list` permissions. The person generating it must be able to
   perform the Page's `MODERATE` task. Meta may also require the app's Page
   Public Content Access feature.
3. In the GitHub repository, open **Settings → Secrets and variables → Actions**
   and add a repository secret named `FACEBOOK_PAGE_ACCESS_TOKEN`.
4. The Page ID defaults to `61552579737453` (the ID currently linked from the
   official SYN Facebook page). If Meta shows a different ID for the Page that
   owns the token, set the repository variable `FACEBOOK_PAGE_ID`.
5. Optionally add the repository variable `FACEBOOK_GRAPH_API_VERSION` to
   override the default Graph API version (`v27.0`).
6. Run **Actions → Sync Facebook gallery → Run workflow** once to verify access.

The token is sent only to Facebook's Graph API as an authorization header. It is
not written to the site, committed to the repository, or printed by the sync.
The workflow commits new photos to `main`; GitHub Pages publishes the resulting
site update. Repository rules that prohibit GitHub Actions from pushing to
`main` must allow this workflow to update the branch.

If the secret is not configured, scheduled runs log a warning and leave the
gallery unchanged.
