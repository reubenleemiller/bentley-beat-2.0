import { LegalPage } from '@/components/legal-page';
import { envSiteSettings, getSiteSettings } from '@/lib/site-settings';

export default async function PrivacyPolicyPage() {
  const settings = await getSiteSettings().catch(() => envSiteSettings());
  const name = settings.name;
  const contact = process.env.PRIVACY_CONTACT_EMAIL?.trim();
  return <LegalPage>
    <h1>Privacy policy</h1>
    <p>{name} is a school staff communication workspace for message boards, posts, replies and shared attachments. This policy explains what information the workspace processes and how to contact the school about it.</p>
    <h2>Account and workspace information</h2>
    <p>We process your name, school email, account role, profile picture if provided, account preferences, subscriptions, bookmarks, posts, replies and attachments. We use this information to operate accounts, display conversations, manage board access and deliver requested notifications. Notification and delivery records help the service send and track updates.</p>
    <h2>Google Drive information we access</h2>
    <p>Google Drive is optional. When you choose Upload from Google Drive, Google asks you to authorize the app's Drive file permission. The app requests access to files you select or open with it. For each selected file, it requests the file identifier, name, MIME type, size, viewing link and whether downloading is permitted. It may retrieve the selected file's contents or export a Google document, spreadsheet or presentation as a PDF.</p>
    <p>The app uses a temporary Google access token in your browser for these requests. The integration does not store that token in the workspace database. The app does not request a list of all files in your Drive through its own file retrieval code.</p>
    <h2>How Google information is used and stored</h2>
    <p>We use selected file information to show your selection and determine whether it can be attached. When you insert a supported file up to 15 MB, a copy is uploaded to workspace storage and its link is included in your message. Larger or unsupported files are inserted as links to the original. The workspace stores the attachment name, type, size and workspace file identifier, or the Drive link and display name in the message.</p>
    <h2>Who receives information</h2>
    <p>Staff who can access your message can see its content and attachments. A link to an original Drive file remains subject to its Google sharing settings. The app does not change those settings. Hosting and database providers process workspace data to operate the service. Email and notification providers may process delivery information to send updates.</p>
    <p>We do not sell Google user data, use it for advertising or use it to train general purpose AI models. We limit use and transfers to providing the features described here, with your direction, and to purposes required for security or by law. Human access to Google data is limited to your agreement for specific data, necessary security or legal purposes, or other uses permitted by Google's policy. See the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a> and its Limited Use requirements.</p>
    <h2>Protection and local copies</h2>
    <p>Workspace accounts and board access control access to workspace content. The app serves stored attachments through the workspace. If you enable an offline copy, workspace information may also be stored on your device. Use a school approved device and contact your school if you believe information has been shared with the wrong audience.</p>
    <h2>Retention and deletion</h2>
    <p>We retain published messages and their attachments while the workspace retains the message. Deleted posts and boards can remain in a recovery window of 30 days before scheduled cleanup removes them. Unreferenced uploads are eligible for cleanup after a 24 hour safety period. Delivery records may be retained longer for workspace operations and school recordkeeping.</p>
    <p>You can request access, correction or deletion of workspace data, including copied Google files, through the contact below. Deleting a workspace copy does not delete the original Drive file. You can revoke the app's access through your Google Account's third party connections. Revocation does not remove copies already published in the workspace.</p>
    <h2>Contact and changes</h2>
    <p>{contact ? <>For privacy questions or requests, email <a href={'mailto:' + contact}>{contact}</a>.</> : <>For privacy questions or requests, contact your school administrator or designated privacy officer.</>} The school can explain its recordkeeping requirements and the process for handling requests.</p>
    <p>We will update this page and notify users before using Google data for a new purpose. Where required, we will request consent before that new use begins.</p>
  </LegalPage>;
}
