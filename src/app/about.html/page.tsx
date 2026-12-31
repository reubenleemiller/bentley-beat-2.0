import { LegalPage } from '@/components/legal-page';
import { envSiteSettings, getSiteSettings } from '@/lib/site-settings';

export default async function AboutPage() {
  const { name } = await getSiteSettings().catch(() => envSiteSettings());
  return <LegalPage>
    <h1>About {name}</h1>
    <p>{name} is a school staff communication workspace. Authorized staff use message boards to share updates, ask questions, reply to colleagues and attach resources.</p>
    <h2>Google Drive attachments</h2>
    <p>Staff can optionally select a Google Drive file to copy into a message or link to the original. The app uses selected file information to provide this feature. Read the <a href="/privacy-policy.html">privacy policy</a> for details about access, storage, sharing and deletion.</p>
    <h2>Getting started</h2>
    <p><a href="/login">Sign in</a> with your school account or contact your school administrator about access. Read the <a href="/terms-and-conditions.html">terms and conditions</a> for workspace use.</p>
  </LegalPage>;
}
