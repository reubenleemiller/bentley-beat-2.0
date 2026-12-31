import { LegalPage } from '@/components/legal-page';
import { envSiteSettings, getSiteSettings } from '@/lib/site-settings';

export default async function PrivacyPolicyPage() {
  const settings = await getSiteSettings().catch(() => envSiteSettings());
  const name = settings.name;
  return <LegalPage>
    <h1>Privacy policy</h1>
    <p>{name} is a school staff communication workspace. This policy explains how the workspace handles account information, staff content and information obtained when you choose a Google Drive file.</p>
    <h2>Information collected</h2>
    <p>We process your name, school email, account role, profile picture if provided, account preferences, subscriptions, bookmarks, posts, replies and attachments. We also process notification and delivery information to operate the workspace and send updates you request.</p>
    <h2>Google Drive data we access</h2>
    <p>When you choose Upload from Google Drive, Google asks you to authorize access. The app requests the Drive file permission for files you select or open with the app. The app reads the selected file's identifier, name, type, size, viewing link and download capability. When a supported file can be copied, the app also retrieves its contents or exports a Google document, spreadsheet or presentation as a PDF. The app does not use this integration to browse the contents of your entire Drive.</p>
    <h2>How Google data is used</h2>
    <p>We use this information to identify the file you selected, determine whether it can be attached, and insert a copy or a link into your message. Supported copies up to 15 MB are stored as workspace attachments. Larger or unsupported files are inserted as links to the original. The app uses the temporary Google access token in your browser to request selected files and does not save that token in the workspace database.</p>
    <h2>Sharing and service providers</h2>
    <p>When you publish a message, its attachments or links are available to staff who can access that message. A Drive link remains subject to the original file's Google sharing settings. The app does not change those settings. Workspace hosting and database providers process stored content to operate the service. Email and notification providers may process delivery information when those features are used.</p>
    <p>We do not sell Google user data or use it for advertising. We use and transfer information received from Google APIs in accordance with the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including its Limited Use requirements.</p>
    <h2>Protection and storage</h2>
    <p>Workspace accounts and board access control who can view workspace content. Copied attachments are stored with the workspace database and served through the app. Google authorization is handled by Google. If you enable an offline copy, workspace data may also be stored on your device. Use a school-approved device and avoid sharing confidential information with unintended audiences.</p>
    <h2>Retention and deletion</h2>
    <p>Copied files and links remain with the workspace message while it is retained. Deleted posts and boards can remain in a recovery window of up to 30 days before scheduled cleanup removes them. Cleanup also removes unreferenced uploads after a safety period. Your school may have additional recordkeeping requirements. Removing a workspace attachment does not delete the original Google Drive file.</p>
    <p>To request access, correction or deletion of workspace data, including copied Google files, contact your school administrator or designated privacy contact. You can manage the app's Google access from your Google Account's third-party connections. Revoking access does not remove copies already published in the workspace.</p>
    <h2>Policy changes and contact</h2>
    <p>Contact your school administrator or designated privacy contact with questions about this policy or your data. If the way we use Google data changes, the policy must be updated and users informed before the new use begins.</p>
  </LegalPage>;
}
