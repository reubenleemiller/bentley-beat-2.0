import { LegalPage } from '@/components/legal-page';
import { envSiteSettings, getSiteSettings } from '@/lib/site-settings';

export default async function TermsPage() {
  const { name } = await getSiteSettings().catch(() => envSiteSettings());
  return <LegalPage>
    <h1>Terms and conditions</h1>
    <p>These terms describe use of {name}, a school staff communication workspace. Your school may have additional policies that apply to your use.</p>
    <h2>Accounts and access</h2>
    <p>The workspace is for authorized staff. Use your own account, keep sign in details confidential and tell your school administrator if you suspect someone else has used your account. Your school manages access to its boards and workspace.</p>
    <h2>Acceptable use</h2>
    <p>Use boards and replies for appropriate school communication. Respect other staff, follow school policies and share confidential information only with the intended audience. Do not use the workspace to harass others, disrupt service or access content you are not permitted to view.</p>
    <h2>Content and attachments</h2>
    <p>You remain responsible for the material you submit. Share only content you have permission to use. By posting, you allow the workspace to store and display the content to the intended staff audience so the communication features can work. Your school may retain records according to its policies.</p>
    <h2>Google Drive files</h2>
    <p>Drive selection is optional. When you choose a file, the app may copy it into workspace storage or insert a link to the original. Staff who can access the message may see the copy. Links remain subject to Google sharing settings. Check the audience before inserting a file. The workspace does not change the original file's sharing settings.</p>
    <h2>Administration and availability</h2>
    <p>School administrators may manage accounts, boards and content according to school policies and address misuse. The workspace may be unavailable during maintenance or connection problems. Follow school procedures for urgent communications and official records.</p>
    <h2>Privacy and questions</h2>
    <p>Read the <a href="/privacy-policy">privacy policy</a> for details about information collection, sharing, retention and deletion requests. Contact your school administrator with questions about these terms or your school's policies.</p>
  </LegalPage>;
}
